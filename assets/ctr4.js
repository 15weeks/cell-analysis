/* Contour tracking 4 · Point tracking (TAP) 그림 / figures
   timeline: RAFT → PIPs → TAP-Vid → TAPIR → CoTracker3, corr: 무늬 영상에서 query 하나의 correlation 지도,
   cellcorr: 같은 계산을 셀 경계 점에, tapvid: threshold 다섯 개 + DAVIS AJ 막대
   timeline: RAFT → PIPs → TAP-Vid → TAPIR → CoTracker3, corr: one query's correlation map on a textured image,
   cellcorr: the same on a cell-edge point, tapvid: the five thresholds + DAVIS AJ bars */
"use strict";
(() => {
  const { t } = CS, C = CTR;
  function dot(ctx, x, y, r, fill, ring, lw = 1.5) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (ring) { ctx.lineWidth = lw; ctx.strokeStyle = ring; ctx.stroke(); } }
  function diamond(ctx, x, y, r, fill, ring) { ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); if (ring) { ctx.strokeStyle = ring; ctx.lineWidth = 1.5; ctx.stroke(); } }
  // 정규화 상관 지도: A의 (qx, qy) patch를 B의 모든 pixel patch와 / normalised-correlation map of A's patch at (qx, qy) against every patch of B
  function nccMap(A, B, W, H, qx, qy, half) {
    const n = (2 * half + 1) ** 2, q = new Float64Array(n); let m = 0, k = 0;
    for (let dy = -half; dy <= half; dy++) for (let dx = -half; dx <= half; dx++) { q[k] = A[(qy + dy) * W + qx + dx]; m += q[k++]; }
    m /= n; let s = 0; for (let i = 0; i < n; i++) { q[i] -= m; s += q[i] * q[i]; } s = Math.sqrt(s) || 1; for (let i = 0; i < n; i++) q[i] /= s;
    const out = new Float32Array(W * H).fill(-1);
    for (let y = half; y < H - half; y++) for (let x = half; x < W - half; x++) {
      let mb = 0; for (let dy = -half; dy <= half; dy++) for (let dx = -half; dx <= half; dx++) mb += B[(y + dy) * W + x + dx];
      mb /= n; let dot2 = 0, sb = 0; k = 0;
      for (let dy = -half; dy <= half; dy++) for (let dx = -half; dx <= half; dx++) { const v = B[(y + dy) * W + x + dx] - mb; dot2 += v * q[k++]; sb += v * v; }
      out[y * W + x] = dot2 / (Math.sqrt(sb) || 1);
    }
    return out;
  }
  // 최고점과, 최고점에서 r px 밖의 두 번째 / best value, and the best value more than r px away from it
  function peaks(M, W, H, r = 3) {
    let bi = 0; for (let i = 0; i < W * H; i++) if (M[i] > M[bi]) bi = i;
    const bx = bi % W, by = (bi / W) | 0; let sec = -1;
    for (let i = 0; i < W * H; i++) { const x = i % W, y = (i / W) | 0; if (Math.abs(x - bx) > r || Math.abs(y - by) > r) sec = Math.max(sec, M[i]); }
    let n8 = 0; for (let i = 0; i < W * H; i++) if (M[i] > 0.8) n8++;
    return { bx, by, best: M[bi], sec, n8 };
  }
  // 0.5보다 큰 상관만 색칠 (주황 → 노랑) / colour only correlations above 0.5 (orange → yellow)
  const heatRGB = (v, P) => (v <= 0.5 ? null : [...C.mix(P.pro, [255, 230, 80], ((v - 0.5) / 0.5) ** 1.5), Math.round(255 * Math.min(1, (v - 0.5) / 0.35))]);

  /* ---------- timeline ---------- */
  const ITEMS = [
    { name: "RAFT", yr: "ECCV 2020", g: "raft",
      ko: ["pixel마다 feature → 모든 pixel 쌍의 4D correlation volume (여러 scale) → recurrent unit이 flow를 여러 번 고친다.", "KITTI F1-all 5.10% (이전 최고 6.10%), Sintel final end-point error 2.855 px (이전 4.098 px).", "두 frame 사이의 flow다. 긴 tracking은 flow를 이어 붙여야 하고 오차가 쌓인다."],
      en: ["Per-pixel features → a 4D correlation volume of all pixel pairs (several scales) → a recurrent unit refines the flow several times.", "KITTI F1-all 5.10% (previous best 6.10%), Sintel final end-point error 2.855 px (previous 4.098 px).", "It is flow between two frames. Long tracking must chain flows, and errors pile up."] },
    { name: "PIPs", yr: "ECCV 2022", g: "pips",
      ko: ["2-frame flow 대신 여러 미래 frame에 걸친 trajectory를 한 번에 추정한다 ('particle video'를 다시 만듦).", "Dense cost map, 반복 optimization, 학습된 appearance update. 합성 data (FlyingThings++, 인공 가림을 더한 긴 trajectory)로만 학습.", "8 frame 창 안에서 찾는다. TAP-Vid 평가에서 DAVIS에는 강했지만, 8 frame 넘게 놓치면 크게 실패한다."],
      en: ["Estimates a trajectory over several future frames at once instead of 2-frame flow (a rebuilt 'particle video').", "Dense cost maps, iterative optimisation, a learned appearance update. Trained only on synthetic data (FlyingThings++, long trajectories with artificial occlusions).", "Searches within an 8-frame window. In the TAP-Vid evaluation it was strong on DAVIS but fails badly once a track is lost for more than 8 frames."] },
    { name: "TAP-Vid", yr: "NeurIPS 2022 D&B", g: "tapvid",
      ko: ["'영상 속 아무 물리적 점을 오래 추적하기'를 TAP (tracking any point)로 정의하고 benchmark를 만들었다.", "사람이 annotation한 실제 영상 + 정답이 완벽한 합성 영상. Optical flow로 쉬운 움직임을 보정하는 반자동 annotation.", "척도 OA, <δavg, AJ. 합성으로만 학습한 baseline TAP-Net이 이전 방법을 모두 넘었다."],
      en: ["Defines 'track any physical point in a video for a long time' as TAP (tracking any point) and builds a benchmark.", "Real videos with human annotation + synthetic videos with perfect truth. Semi-automatic annotation that uses optical flow for the easy motion.", "Metrics OA, <δavg, AJ. The baseline TAP-Net, trained only on synthetic data, beat all earlier methods."] },
    { name: "TAPIR", yr: "ICCV 2023", g: "tapir",
      ko: ["① 다른 모든 frame에서 query의 후보 위치를 따로따로 찾는다. ② 국소 correlation으로 trajectory와 query feature를 함께 정리한다.", "TAP-Vid DAVIS에서 AJ를 절대값 약 20% 올렸다. 최신 GPU에서 실시간보다 빠르다.", "합성 (Kubric) 학습. CoTracker3 논문 표에서 DAVIS AJ 56.2."],
      en: ["① Find the query's candidate position in every other frame independently. ② Refine the trajectory and the query feature together with local correlation.", "Raised AJ on TAP-Vid DAVIS by about 20% in absolute terms; faster than real time on a modern GPU.", "Trained on synthetic (Kubric) data. DAVIS AJ 56.2 in the CoTracker3 paper's table."] },
    { name: "CoTracker3", yr: "ICCV 2025 (arXiv 2024)", g: "cot",
      ko: ["CoTracker (ECCV 2024): 점들을 따로가 아니라 함께 추적하는 transformer. GPU 1대에서 점 70k개.", "CoTracker3: model을 단순하게 하고, 기성 tracker (teacher)로 실제 영상에 pseudo-label을 만들어 학습. 1,000배 적은 data로 더 좋은 결과.", "DAVIS AJ: online 63.8, offline 64.4. Cross-track attention은 가린 점 tracking을 개선 (Dynamic Replica δavg^occ 35.9 → 41.0)."],
      en: ["CoTracker (ECCV 2024): a transformer that tracks points together, not one by one; 70k points on one GPU.", "CoTracker3: a simpler model trained with pseudo-labels that off-the-shelf trackers (teachers) make on real video; better results with 1,000× less data.", "DAVIS AJ: online 63.8, offline 64.4. Cross-track attention improves tracking of occluded points (Dynamic Replica δavg^occ 35.9 → 41.0)."] },
  ];
  function glyph(ctx, g, x, y, w, h, P) {
    const ac = C.rgba(P.acc), mu = C.rgba(P.muted), ink = C.rgba(P.ink);
    ctx.save(); ctx.lineWidth = 1.6;
    if (g === "raft") {
      const fw = w * 0.36, fh = h * 0.62;
      [0, 1].forEach((k) => { ctx.strokeStyle = mu; ctx.strokeRect(x + k * (w - fw), y, fw, fh); });
      dot(ctx, x + fw * 0.4, y + fh * 0.45, 3.5, ac);
      const cs = fw / 5; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const v = Math.exp(-((i - 2.6) ** 2 + (j - 1.8) ** 2) / 1.6); ctx.fillStyle = C.rgba(P.pro, 0.1 + 0.8 * v); ctx.fillRect(x + w - fw + i * cs + 1, y + j * cs * (fh / fw) + 1, cs - 2, cs * (fh / fw) - 2); }
      ctx.strokeStyle = ac; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(x + fw * 0.4, y + fh * 0.45); ctx.lineTo(x + w - fw + 2.6 * cs, y + 1.8 * cs * (fh / fw)); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = ink; ctx.beginPath(); ctx.arc(x + w / 2, y + h * 0.84, h * 0.12, 0.3, 5.6); ctx.stroke(); CS.arrow(ctx, x + w / 2 + h * 0.12 * Math.cos(5.4), y + h * 0.84 + h * 0.12 * Math.sin(5.4), x + w / 2 + h * 0.12 * Math.cos(5.6), y + h * 0.84 + h * 0.12 * Math.sin(5.6), 4);
    } else if (g === "pips") {
      const n = 8, fw = w / n;
      for (let k = 0; k < n; k++) { ctx.strokeStyle = mu; ctx.strokeRect(x + k * fw + 1, y + 2, fw - 2, h - 4); }
      ctx.fillStyle = C.rgba(P.muted, 0.55); ctx.fillRect(x + 4 * fw + 1, y + 2, 2 * fw - 2, h - 4);
      ctx.strokeStyle = ac; ctx.lineWidth = 2.2; ctx.beginPath();
      for (let k = 0; k <= 40; k++) { const u = k / 40, px = x + fw / 2 + u * (w - fw), py = y + h / 2 + Math.sin(u * 5) * h * 0.25; if (u > 0.47 && u < 0.73) ctx.setLineDash([3, 3]); if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
      ctx.stroke(); ctx.setLineDash([]);
    } else if (g === "tapvid") {
      const cx = x + w / 2, cy = y + h / 2; [1, 2, 4, 8, 16].forEach((r, i) => { ctx.strokeStyle = C.rgba(P.sub, 0.35 + 0.12 * i); ctx.beginPath(); ctx.arc(cx, cy, 2 + i * h * 0.1, 0, 7); ctx.stroke(); });
      diamond(ctx, cx, cy, 4, ink); dot(ctx, cx + h * 0.17, cy - h * 0.1, 3.5, ac);
    } else if (g === "tapir") {
      const n = 6, fw = w / n, rnd = C.mulberry32(5);
      const ys = Array.from({ length: n }, (_, k) => y + h / 2 + Math.sin(k * 0.9) * h * 0.22);
      for (let k = 0; k < n; k++) { ctx.strokeStyle = mu; ctx.strokeRect(x + k * fw + 1, y + 2, fw - 2, h - 4); dot(ctx, x + k * fw + fw / 2, ys[k] + (rnd() - 0.5) * h * 0.3, 2.6, C.rgba(P.pro)); }
      ctx.strokeStyle = ac; ctx.lineWidth = 2.2; ctx.beginPath(); ys.forEach((yy, k) => (k ? ctx.lineTo(x + k * fw + fw / 2, yy) : ctx.moveTo(x + fw / 2, yy))); ctx.stroke();
    } else {
      const rows = 4; const yy = (r, u) => y + h * (0.15 + 0.7 * r / (rows - 1)) + Math.sin(u * 6 + r * 0.3) * h * 0.07;
      for (let k = 1; k < 8; k++) { const u = k / 8; ctx.strokeStyle = C.rgba(P.muted, 0.6); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + u * w, yy(0, u)); ctx.lineTo(x + u * w, yy(rows - 1, u)); ctx.stroke(); }
      for (let r = 0; r < rows; r++) { ctx.strokeStyle = ac; ctx.lineWidth = 2.2; ctx.beginPath(); for (let k = 0; k <= 30; k++) { const u = k / 30; if (k) ctx.lineTo(x + u * w, yy(r, u)); else ctx.moveTo(x, yy(r, u)); } ctx.stroke(); }
    }
    ctx.restore();
  }
  CS.reg("timeline", (el) => {
    let sel = 0, hits = [];
    const st = CS.stage(el, { aspect: (w) => (w >= 640 ? 0.3 : 470 / w), max: 980 });
    const card = CS.el("div", "card tl-card"); el.appendChild(card);
    st.draw = (ctx, w, h) => {
      const P = C.pal(); hits = [];
      if (w >= 640) {
        const ay = h * 0.78, gw = Math.min(140, w / 5 - 24), gh = gw * 0.6;
        ctx.strokeStyle = C.rgba(P.line); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(20, ay); ctx.lineTo(w - 20, ay); ctx.stroke();
        ITEMS.forEach((it, i) => {
          const cx = w * (i + 0.5) / ITEMS.length, on = i === sel;
          if (on) { ctx.fillStyle = C.rgba(P.accw); ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(cx - gw / 2 - 10, 6, gw + 20, h - 12, 12); else ctx.rect(cx - gw / 2 - 10, 6, gw + 20, h - 12); ctx.fill(); }
          glyph(ctx, it.g, cx - gw / 2, 16, gw, gh, P);
          CS.label(ctx, it.name, cx, 16 + gh + 24, { size: 15, weight: 700, align: "center", color: C.rgba(on ? P.acc : P.ink) });
          dot(ctx, cx, ay, on ? 9 : 7, C.rgba(on ? P.acc : P.card), C.rgba(P.acc), 2.5);
          CS.label(ctx, it.yr, cx, ay + 26, { size: 12, weight: 600, align: "center", color: C.rgba(P.sub) });
          hits.push([cx - gw / 2 - 10, 0, gw + 20, h]);
        });
      } else {
        const rh = h / ITEMS.length, lx = 26, gw = Math.min(120, w * 0.34), gh = Math.min(rh - 22, gw * 0.62);
        ctx.strokeStyle = C.rgba(P.line); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(lx, rh / 2); ctx.lineTo(lx, h - rh / 2); ctx.stroke();
        ITEMS.forEach((it, i) => {
          const cy = rh * (i + 0.5), on = i === sel;
          if (on) { ctx.fillStyle = C.rgba(P.accw); ctx.fillRect(0, cy - rh / 2 + 3, w, rh - 6); }
          dot(ctx, lx, cy, on ? 9 : 7, C.rgba(on ? P.acc : P.card), C.rgba(P.acc), 2.5);
          CS.label(ctx, it.name, lx + 20, cy - 2, { size: 15, weight: 700, color: C.rgba(on ? P.acc : P.ink) });
          CS.label(ctx, it.yr, lx + 20, cy + 17, { size: 12, weight: 600, color: C.rgba(P.sub) });
          glyph(ctx, it.g, w - gw - 10, cy - gh / 2, gw, gh, P);
          hits.push([0, cy - rh / 2, w, rh]);
        });
      }
    };
    st.canvas.addEventListener("pointerdown", (ev) => { const [x, y] = st.pos(ev); hits.forEach(([hx, hy, hw, hh], i) => { if (x >= hx && x <= hx + hw && y >= hy && y <= hy + hh) { sel = i; upd(); } }); });
    const r = CS.row(el);
    CS.button(r, t("◀ 이전", "◀ Previous"), () => { sel = (sel + ITEMS.length - 1) % ITEMS.length; upd(); }, true);
    CS.button(r, t("다음 ▶", "Next ▶"), () => { sel = (sel + 1) % ITEMS.length; upd(); });
    el.appendChild(card);
    function upd() {
      const it = ITEMS[sel], esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
      card.innerHTML = `<span class="yr">${it.yr}</span><h3>${it.name}</h3><ul>${(CS.ko ? it.ko : it.en).map((s) => `<li>${esc(s)}</li>`).join("")}</ul>`;
      st.redraw();
    }
    upd();
  });

  /* ---------- corr: 무늬 영상 / textured image ---------- */
  CS.reg("corr", (el) => {
    const W = 96, H = 96, SH = [6, -4], HALF = 3, rnd = C.mulberry32(404);
    // 흐리게 한 white noise 무늬 (σ = 1 px): 어느 patch나 생김새가 다르다 / blurred white-noise texture (σ = 1 px): every patch looks different
    const PW = W + 24, PH = H + 24, F = new Float64Array(PW * PH).map(() => C.gaussRnd(rnd)), ker = [-3, -2, -1, 0, 1, 2, 3].map((d) => Math.exp(-d * d / 2));
    const G1 = new Float64Array(PW * PH), G2 = new Float64Array(PW * PH), cl = (v, n) => Math.min(n - 1, Math.max(0, v));
    for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) { let v = 0; ker.forEach((kv, i) => { v += kv * F[y * PW + cl(x + i - 3, PW)]; }); G1[y * PW + x] = v; }
    for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) { let v = 0; ker.forEach((kv, i) => { v += kv * G1[cl(y + i - 3, PH) * PW + x]; }); G2[y * PW + x] = v; }
    let sd = 0; for (const v of G2) sd += v * v; sd = Math.sqrt(sd / G2.length);
    const base = (x, y) => 128 + 40 * G2[(y + 12) * PW + x + 12] / sd;
    const A = new Float32Array(W * H), B = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { A[y * W + x] = base(x, y) + 4 * C.gaussRnd(rnd); B[y * W + x] = base(x - SH[0], y - SH[1]) + 4 * C.gaussRnd(rnd); }
    const img = (D) => CS.bitmap(W, H, (i) => { const v = Math.max(0, Math.min(255, D[i])); return [v, v, v]; });
    const bA = img(A), bB = img(B);
    let qx = 40, qy = 52, M = null, pk = null, scan = H, heat = null, lay = null;
    function compute() { M = nccMap(A, B, W, H, qx, qy, HALF); pk = peaks(M, W, H); }
    function heatBmp(P) { heat = CS.bitmap(W, H, (i) => (((i / W) | 0) < scan ? heatRGB(M[i], P) : null)); }
    const st = CS.stage(el, { aspect: (w) => (w < 560 ? 2.05 : 0.5), max: 900 });
    st.draw = (ctx, w, h) => {
      const P = C.pal(), wide = w >= 560, s = wide ? Math.min((w - 30) / 2, h - 30) : Math.min(w, (h - 60) / 2), ax = wide ? (w - 2 * s - 30) / 2 : (w - s) / 2, ay = 22, bx = wide ? ax + s + 30 : ax, by = wide ? ay : ay + s + 34, k = s / W;
      lay = { ax, ay, s };
      heatBmp(P);
      CS.label(ctx, t("frame 1 (query)", "frame 1 (query)"), ax, ay - 7, { size: 13, weight: 700 });
      CS.label(ctx, t("frame 2: 닮은 정도", "frame 2: similarity"), bx, by - 7, { size: 13, weight: 700 });
      CS.blit(ctx, bA, ax, ay, s, s); CS.blit(ctx, bB, bx, by, s, s);
      ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(bx, by, s, s); CS.blit(ctx, heat, bx, by, s, s);
      ctx.strokeStyle = "#ffd54a"; ctx.lineWidth = 2; ctx.strokeRect(ax + (qx - HALF) * k, ay + (qy - HALF) * k, (2 * HALF + 1) * k, (2 * HALF + 1) * k);
      dot(ctx, ax + (qx + 0.5) * k, ay + (qy + 0.5) * k, 3, "#ffd54a");
      if (scan < H) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.strokeRect(bx, by + scan * k, s, k * 1.2); }
      // 같은 자리 표시 / same position in frame 2
      ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.setLineDash([3, 3]); ctx.strokeRect(bx + (qx - HALF) * k, by + (qy - HALF) * k, (2 * HALF + 1) * k, (2 * HALF + 1) * k); ctx.setLineDash([]);
      if (scan >= H) {
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.5; CS.arrow(ctx, bx + (qx + 0.5) * k, by + (qy + 0.5) * k, bx + (pk.bx + 0.5) * k, by + (pk.by + 0.5) * k, 8);
        dot(ctx, bx + (pk.bx + 0.5) * k, by + (pk.by + 0.5) * k, 9, null, "#fff", 2.5);
      }
    };
    st.canvas.addEventListener("pointerdown", (ev) => {
      if (!lay) return; const [x, y] = st.pos(ev), k = lay.s / W, px = Math.round((x - lay.ax) / k - 0.5), py = Math.round((y - lay.ay) / k - 0.5);
      if (px < HALF + 2 || py < HALF + 2 || px > W - HALF - 3 || py > H - HALF - 3) return;
      qx = px; qy = py; compute(); scan = H; upd();
    });
    const r = CS.row(el);
    const lp = CS.loop(el, (dt) => { scan = Math.min(H, scan + Math.max(1, Math.round(dt * 45))); upd(); return scan < H; });
    CS.button(r, t("▶ 비교 채우기", "▶ Fill the comparison"), () => { scan = 0; lp.start(); });
    const ro = CS.readout(r);
    function upd() {
      ro.textContent = scan < H ? t(`줄 ${scan} / ${H}`, `row ${scan} / ${H}`) : t(`가장 닮은 곳: 이동 (${pk.bx - qx >= 0 ? "+" : ""}${pk.bx - qx}, ${pk.by - qy >= 0 ? "+" : ""}${pk.by - qy}) px, 상관 ${pk.best.toFixed(2)} · 3 px 밖 두 번째 ${pk.sec.toFixed(2)} · 0.8 넘는 pixel ${pk.n8}개`,
        `best match: shift (${pk.bx - qx >= 0 ? "+" : ""}${pk.bx - qx}, ${pk.by - qy >= 0 ? "+" : ""}${pk.by - qy}) px, correlation ${pk.best.toFixed(2)} · runner-up beyond 3 px ${pk.sec.toFixed(2)} · pixels above 0.8: ${pk.n8}`);
      st.redraw();
    }
    compute(); upd();
  });

  /* ---------- cellcorr: 셀 경계 점 / a cell-edge point ---------- */
  CS.reg("cellcorr", (el) => {
    const W = C.W, H = C.H, HALF = 4;
    let f = 6, which = "pro", M = null, pk = null, q = null, lay = null;
    const qPhi = { pro: C.FEAT.pro, slide: C.FEAT.slide, ret: C.FEAT.ret };
    function compute() {
      const A = C.image(f), B = C.image(f + 1), s = C.sOf(qPhi[which], f), [x, y] = C.pos(s, f), [x1, y1] = C.pos(s, f + 1);
      q = { x: Math.round(x), y: Math.round(y), tx: x1 - x, ty: y1 - y };
      M = nccMap(A, B, W, H, q.x, q.y, HALF); pk = peaks(M, W, H);
    }
    const box = [40, 30, 190, 172];
    const st = CS.stage(el, { aspect: (w) => (w < 560 ? 2.0 : 0.5), max: 900 });
    st.draw = (ctx, w, h) => {
      const P = C.pal(), wide = w >= 560, pw = wide ? (w - 20) / 2 : w, ph = wide ? h - 24 : (h - 54) / 2;
      const V1 = C.fit(pw, ph, box, 2), o2x = wide ? pw + 20 : 0, o2y = wide ? 24 : ph + 54;
      const V2 = { s: V1.s, X: (x) => o2x + V1.X(x), Y: (y) => o2y + V1.Y(y) }, Va = { s: V1.s, X: V1.X, Y: (y) => 24 + V1.Y(y) };
      lay = { Va };
      CS.label(ctx, `frame ${f} (query)`, Va.X(box[0]), 16, { size: 13, weight: 700 });
      CS.label(ctx, t(`frame ${f + 1}: 닮은 정도`, `frame ${f + 1}: similarity`), V2.X(box[0]), o2y - 8, { size: 13, weight: 700 });
      const draw = (V, D, top) => { ctx.save(); ctx.beginPath(); ctx.rect(V.X(box[0]), V.Y(box[1]), (box[2] - box[0]) * V.s, (box[3] - box[1]) * V.s); ctx.clip(); CS.blit(ctx, CS.grayBitmap(D, W, H), V.X(0), V.Y(0), W * V.s, H * V.s, true); if (top) top(); ctx.restore(); };
      draw(Va, C.image(f), () => {
        ctx.strokeStyle = "#ffd54a"; ctx.lineWidth = 2; ctx.strokeRect(Va.X(q.x - HALF), Va.Y(q.y - HALF), (2 * HALF + 1) * Va.s, (2 * HALF + 1) * Va.s);
      });
      draw(V2, C.image(f + 1), () => {
        ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(V2.X(0), V2.Y(0), W * V2.s, H * V2.s);
        CS.blit(ctx, CS.bitmap(W, H, (i) => heatRGB(M[i], P)), V2.X(0), V2.Y(0), W * V2.s, H * V2.s, true);
        dot(ctx, V2.X(pk.bx + 0.5), V2.Y(pk.by + 0.5), 8, null, "#fff", 2.5);
        diamond(ctx, V2.X(q.x + q.tx + 0.5), V2.Y(q.y + q.ty + 0.5), 6, "#c084fc", "#000");
        ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.setLineDash([3, 3]); ctx.lineWidth = 1.5; ctx.strokeRect(V2.X(q.x - HALF), V2.Y(q.y - HALF), (2 * HALF + 1) * V2.s, (2 * HALF + 1) * V2.s); ctx.setLineDash([]);
      });
    };
    st.canvas.addEventListener("pointerdown", (ev) => {
      if (!lay) return; const [x, y] = st.pos(ev), V = lay.Va, px = Math.round((x - V.X(0)) / V.s), py = Math.round((y - V.Y(0)) / V.s);
      if (px < box[0] || px > box[2] || py < box[1] || py > box[3]) return;
      const A = C.image(f), B = C.image(f + 1), phi = C.phiOf(px, py), s = C.sOf(phi, f), [x0, y0] = C.pos(s, f), [x1, y1] = C.pos(s, f + 1);
      const onEdge = Math.hypot(px - x0, py - y0) < 3;
      q = { x: px, y: py, tx: onEdge ? x1 - x0 : 0, ty: onEdge ? y1 - y0 : 0 }; M = nccMap(A, B, W, H, px, py, HALF); pk = peaks(M, W, H); which = null; bs.set(null); upd();
    });
    const r = CS.row(el);
    const bs = CS.buttons(r, [["pro", t("경계: protrusion", "Edge: protrusion")], ["slide", t("경계: 위쪽 slide", "Edge: top slide")], ["ret", t("경계: retraction", "Edge: retraction")]], (k) => { which = k; compute(); upd(); }, which);
    const r2 = CS.row(el);
    CS.slider(r2, { label: "frame t", min: 0, max: C.T - 2, value: f }, (v) => { f = v; if (which) compute(); else { which = "pro"; bs.set("pro"); compute(); } upd(); });
    const ro = CS.readout(el); ro.style.display = "block"; ro.style.marginTop = "6px";
    el.appendChild(CS.el("div", "legend", `<span><i style="background:#ffd54a"></i>query patch</span><span><i style="background:transparent;border:2px solid #888;border-radius:50%"></i>${t("가장 닮은 곳", "best match")}</span><span><i style="background:#c084fc"></i>${t("◆ toy 정답 (진짜 간 곳)", "◆ toy truth (where it really went)")}</span><span><i style="background:#ffe650"></i>${t("닮은 정도 높음", "high similarity")}</span>`));
    function upd() {
      const dx = pk.bx - q.x, dy = pk.by - q.y;
      ro.textContent = t(`0.8 넘는 pixel ${pk.n8}개 · 가장 닮은 곳 ${pk.best.toFixed(2)}, 3 px 밖 두 번째 ${pk.sec.toFixed(2)} · 찾은 이동 (${dx}, ${dy}) px vs toy 정답 (${q.tx.toFixed(1)}, ${q.ty.toFixed(1)}) px`,
        `pixels above 0.8: ${pk.n8} · best ${pk.best.toFixed(2)}, runner-up beyond 3 px ${pk.sec.toFixed(2)} · found shift (${dx}, ${dy}) px vs toy truth (${q.tx.toFixed(1)}, ${q.ty.toFixed(1)}) px`);
      st.redraw();
    }
    compute(); upd();
  });

  /* ---------- tapvid: threshold + AJ ---------- */
  CS.reg("tapvid", (el) => {
    const TH = [1, 2, 4, 8, 16], BARS = [["TAPIR", 56.2], ["CoTracker v1", 61.8], ["CoTracker3 online", 63.8], ["CoTracker3 offline", 64.4]];
    let pr = [5.5, -3], drag = false, lay = null;
    const st = CS.stage(el, { aspect: (w) => (w < 560 ? 1.65 : 0.5), max: 900 });
    st.draw = (ctx, w, h) => {
      const P = C.pal(), wide = w >= 560, cw = wide ? w * 0.46 : w, ch = wide ? h : h * 0.58, R = Math.min(cw, ch - 30) / 2 - 8, cx = cw / 2, cy = (ch - 30) / 2 + 4, k = R / 18;
      lay = { cx, cy, k };
      const inside = TH.map((r) => Math.hypot(...pr) < r);
      TH.forEach((r, i) => { ctx.strokeStyle = C.rgba(inside[i] ? P.ok : P.muted, inside[i] ? 0.9 : 0.6); ctx.lineWidth = inside[i] ? 2.2 : 1.3; ctx.beginPath(); ctx.arc(cx, cy, r * k, 0, 7); ctx.stroke();
        if (r >= 4) CS.label(ctx, r + " px", cx + r * k * 0.71 + 3, cy - r * k * 0.71 - 3, { size: 11.5, weight: 600, color: C.rgba(P.sub) }); });
      diamond(ctx, cx, cy, 6, C.rgba(P.ink), C.rgba(P.card));
      ctx.strokeStyle = C.rgba(P.acc, 0.6); ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + pr[0] * k, cy + pr[1] * k); ctx.stroke(); ctx.setLineDash([]);
      dot(ctx, cx + pr[0] * k, cy + pr[1] * k, 9, C.rgba(P.acc), C.rgba(P.card), 2.5);
      const n = inside.filter(Boolean).length;
      CS.label(ctx, TH.map((r, i) => `${r}${inside[i] ? "✓" : "✗"}`).join("  ") + `  → ${n}/5 = ${(n / 5).toFixed(1)}`, cx, ch - 8, { size: 13.5, weight: 700, align: "center" });
      // AJ 막대 / AJ bars
      const bx0 = wide ? cw + 20 : 10, by0 = wide ? 30 : ch + 30, bw = wide ? w - cw - 30 : w - 20, lw = Math.min(130, bw * 0.42), x0 = bx0 + lw + 8, x1 = bx0 + bw - 40, bh = 24;
      CS.label(ctx, "TAP-Vid DAVIS · AJ", bx0, by0 - 10, { size: 13.5, weight: 700 });
      const v2x = (v) => x0 + (x1 - x0) * (v - 50) / 20;
      for (let v = 50; v <= 70; v += 5) { ctx.strokeStyle = C.rgba(P.line); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(v2x(v), by0); ctx.lineTo(v2x(v), by0 + BARS.length * (bh + 12)); ctx.stroke(); CS.label(ctx, String(v), v2x(v), by0 + BARS.length * (bh + 12) + 14, { size: 11, weight: 500, align: "center", color: C.rgba(P.muted), halo: false }); }
      BARS.forEach(([name, v], i) => {
        const y = by0 + i * (bh + 12) + 4, last = i >= 2;
        ctx.save(); ctx.font = `600 12.5px ${CS.css("--sans")}`; ctx.fillStyle = C.rgba(P.ink); ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(name, bx0 + lw, y + bh / 2); ctx.restore();
        ctx.fillStyle = C.rgba(last ? P.acc : P.sub); ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x0, y, v2x(v) - x0, bh, [0, 4, 4, 0]); else ctx.rect(x0, y, v2x(v) - x0, bh); ctx.fill();
        CS.label(ctx, v.toFixed(1), v2x(v) + 4, y + bh / 2 + 4.5, { size: 12.5, weight: 700, halo: false });
      });
      CS.label(ctx, t("축은 50에서 시작", "axis starts at 50"), bx0 + bw - 40, by0 + BARS.length * (bh + 12) + 30, { size: 11, weight: 500, align: "right", color: C.rgba(P.muted), halo: false });
    };
    const setP = (ev) => { const [x, y] = st.pos(ev); pr = [CS.clamp((x - lay.cx) / lay.k, -20, 20), CS.clamp((y - lay.cy) / lay.k, -20, 20)]; st.redraw(); };
    st.canvas.addEventListener("pointerdown", (ev) => { if (!lay) return; const [x, y] = st.pos(ev); if (Math.hypot(x - lay.cx, y - lay.cy) < 20 * lay.k) { drag = true; st.canvas.setPointerCapture(ev.pointerId); setP(ev); } });
    st.canvas.addEventListener("pointermove", (ev) => { if (drag) setP(ev); });
    st.canvas.addEventListener("pointerup", () => { drag = false; });
    st.canvas.style.touchAction = "none";
    const r = CS.row(el);
    CS.button(r, t("가까이 (0.5 px)", "Close (0.5 px)"), () => { pr = [0.4, -0.3]; st.redraw(); }, true);
    CS.button(r, t("3 px 떨어짐", "3 px off"), () => { pr = [2.4, -1.8]; st.redraw(); }, true);
    CS.button(r, t("12 px 떨어짐", "12 px off"), () => { pr = [9.6, -7.2]; st.redraw(); }, true);
    st.redraw();
  });
})();
