# 그림용 합성 장면 하나 (256 × 256 tile, 셀 7개, 붙은 셀 2쌍)를 만들고 Cellpose의 실제 flow 정답을 계산해 assets/scene.js로 쓴다
# Build one synthetic scene for the figures (a 256 × 256 tile, 7 cells, 2 touching pairs), compute Cellpose's real flow targets
# and write assets/scene.js
#
# - 영상은 phase contrast처럼 보이게 만든 것 (어두운 셀 몸통, 밝은 halo, 흐릿한 붙은 경계). 실제 실험 data가 아니다.
#   The image only looks like phase contrast (dark cell body, bright halo, faint touching border). It is not experimental data.
# - flow는 설치된 cellpose 4.2.1.1의 dynamics.masks_to_flows_gpu (CPU)로 계산한 실제 학습 정답이다.
#   The flows are the real training targets from cellpose 4.2.1.1 dynamics.masks_to_flows_gpu (on the CPU).
# - "MARS-Net 확률" P는 정답 mask에서 만든 그림용 확률 지도다 (model을 돌린 것이 아님).
#   The "MARS-Net probability" P is an illustrative map made from the GT masks (no model was run).
#
# 실행 / run: python3 -B tools/make_scene.py
import base64, json
from pathlib import Path

import numpy as np
import torch
from scipy import ndimage as ndi
from cellpose import dynamics

ROOT = Path(__file__).resolve().parent.parent
H = W = 256
rng = np.random.default_rng(20261218)

# 셀: 중심 (y, x), 반지름, 모양 흔들림 (Fourier 계수 3개) / cells: centre (y, x), radius, shape wobble (3 Fourier terms)
CELLS = [
    (74, 66, 33), (64, 114, 29),          # 붙은 쌍 1 / touching pair 1
    (176, 150, 30), (200, 194, 27),       # 붙은 쌍 2 / touching pair 2
    (168, 56, 26), (44, 206, 25), (118, 204, 20),
]


def radius_fn(r0, k):
    a = np.array([rng.uniform(0.10, 0.18), rng.uniform(0.03, 0.07), rng.uniform(0.01, 0.03)])
    ph = rng.uniform(0, 2 * np.pi, 3)
    return lambda th: r0 * (1 + a[0] * np.cos(2 * th + ph[0]) + a[1] * np.cos(3 * th + ph[1]) + a[2] * np.cos(5 * th + ph[2]))


yy, xx = np.mgrid[0:H, 0:W].astype(float)
dnorm = np.full((len(CELLS), H, W), np.inf)
for i, (cy, cx, r0) in enumerate(CELLS):
    rf = radius_fn(r0, i)
    th = np.arctan2(yy - cy, xx - cx)
    dnorm[i] = np.hypot(yy - cy, xx - cx) / rf(th)
# 겹치는 곳은 정규화 거리가 작은 셀이 갖는다 → 붙은 두 셀 사이에 휘어진 경계
# Where blobs overlap, the cell with the smaller normalised distance wins → a curved border between touching cells
owner = dnorm.argmin(0)
lab = np.where(dnorm.min(0) < 1, owner + 1, 0).astype(np.uint8)
# 셀마다 가장 큰 조각만 / keep only the largest piece of each cell
for i in range(1, len(CELLS) + 1):
    cc, n = ndi.label(lab == i)
    if n > 1:
        sizes = ndi.sum(np.ones_like(cc), cc, range(1, n + 1))
        lab[(cc > 0) & (cc != 1 + int(np.argmax(sizes)))] = 0

fg = lab > 0
din = ndi.distance_transform_edt(fg)          # 셀 안: 경계까지 거리 / inside: distance to the edge
dout = ndi.distance_transform_edt(~fg)        # 셀 밖: 셀까지 거리 / outside: distance to a cell
# 붙은 경계: 4-이웃이 다른 셀 / touching border: a 4-neighbour belongs to another cell
touch = np.zeros_like(fg)
for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
    nb = np.roll(lab, (dy, dx), (0, 1))
    touch |= (lab > 0) & (nb > 0) & (nb != lab)


def smooth_noise(sigma, amp):
    return ndi.gaussian_filter(rng.standard_normal((H, W)), sigma) * amp / ndi.gaussian_filter(rng.standard_normal((H, W)), sigma).std()


img = 0.56 + smooth_noise(12, 0.012)
img += np.where(~fg, 0.36 * np.exp(-dout / 2.2), 0)                       # 밝은 halo / bright halo
body = 0.26 + 0.13 * np.tanh(din / 9.0) + smooth_noise(2.5, 0.035)         # 어두운 몸통 + shade-off / dark body + shade-off
img = np.where(fg, body, img)
# 핵 (조금 밝은 타원) / nucleus (slightly lighter ellipse)
for i, (cy, cx, r0) in enumerate(CELLS):
    ny, nx = cy + rng.uniform(-4, 4), cx + rng.uniform(-4, 4)
    nuc = (((yy - ny) / (0.42 * r0)) ** 2 + ((xx - nx) / (0.36 * r0)) ** 2 < 1) & (lab == i + 1)
    img = np.where(nuc, img + 0.07, img)
img = np.where(ndi.binary_dilation(touch, iterations=1) & fg, img + 0.05, img)   # 흐릿한 붙은 경계 / faint touching border
img = ndi.gaussian_filter(img, 0.9) + rng.normal(0, 0.018, (H, W))
img8 = np.clip(img * 255, 0, 255).astype(np.uint8)

# 그림용 "MARS-Net 확률": 전경 경계에서 날카롭게 0 → 1, 붙은 경계는 전경 안이라 높게 남는다
# Illustrative "MARS-Net probability": sharp 0 → 1 at the foreground edge; touching borders stay high (inside the foreground)
sd = din - dout
P = 1 / (1 + np.exp(-sd / 1.1))
P = np.where(ndi.binary_dilation(touch, iterations=1), np.minimum(P, 0.78), P)  # 붙은 경계는 조금 낮지만 0.5 위 / slightly lower but above 0.5
P8 = np.clip(np.round(P * 255), 0, 255).astype(np.uint8)

# Cellpose의 실제 flow 정답과 중심 / Cellpose's real flow targets and centres
mu, slices = dynamics.masks_to_flows_gpu(lab.astype(np.int32), device=torch.device("cpu"))
centers, ext = dynamics.get_centers(lab, slices)
niter = int(2 * ext.max())
flow8 = np.clip(np.round(mu * 127), -127, 127).astype(np.int8)

# 공식 Cellpose-SAM weight (cpsam)를 이 합성 영상에 실제로 돌린 출력 (MPS, TTA 없음). 우리 data · 우리 weight 아님.
# The official Cellpose-SAM weights (cpsam) run on this synthetic image (MPS, no TTA). Not our data, not our weights.
from cellpose import models
cp = models.CellposeModel(gpu=True, device=torch.device("mps"), pretrained_model="cpsam")
cp_masks, cp_flows, _ = cp.eval(img8, normalize=True, flow_threshold=0.4, cellprob_threshold=0.0)
cp_dP = cp_flows[1] / 5.0                      # network flow ÷ 5 (Cellpose가 걸을 때 쓰는 크기) / the size Cellpose walks with
cp_prob = 1 / (1 + np.exp(-cp_flows[2]))       # cellprob logit → 확률 / probability
print("cpsam cells", int(cp_masks.max()), "dP/5 |max|", float(np.abs(cp_dP).max()))
cp_dP8 = np.clip(np.round(cp_dP * 100), -127, 127).astype(np.int8)   # ×100로 저장 / stored ×100
cp_prob8 = np.clip(np.round(cp_prob * 255), 0, 255).astype(np.uint8)

b64 = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
scene = {
    "H": H, "W": W, "n": len(CELLS), "niter": niter,
    "centers": centers.tolist(), "touching_pairs": [[1, 2], [3, 4]],
    "img": b64(img8), "lab": b64(lab), "P": b64(P8), "flow": b64(flow8),  # flow: (2, H, W) int8 = unit vector × 127, dy then dx
    "cp_mask": b64(cp_masks.astype(np.uint8)), "cp_dP": b64(cp_dP8), "cp_prob": b64(cp_prob8), "cp_n": int(cp_masks.max()),  # 공식 cpsam 출력 / official cpsam output
    "note": "synthetic scene; flows from cellpose 4.2.1.1 dynamics.masks_to_flows_gpu; P is illustrative",
}
out = ROOT / "assets" / "scene.js"
out.write_text("/* tools/make_scene.py가 만든 합성 장면 / synthetic scene written by tools/make_scene.py */\nwindow.SCENE = " + json.dumps(scene) + ";\n")
print(out, out.stat().st_size, "bytes; cells", [int((lab == i).sum()) for i in range(1, len(CELLS) + 1)], "touch px", int(touch.sum()), "niter", niter)

# 확인용 그림 / preview image
from PIL import Image
prev = np.concatenate([img8, (P8), ((lab * 35) % 255).astype(np.uint8)], 1)
Image.fromarray(prev).resize((prev.shape[1] * 2, prev.shape[0] * 2), Image.NEAREST).save(ROOT / "tools" / "scene_preview.png")
