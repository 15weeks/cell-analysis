/* Segmentation 2 · MARS-Net 그림 / figures
   arch: U자 구조 (누르면 크기), rf: 단계별 보는 범위, thr: threshold와 덩어리, f1: 논문 F1 막대
   arch: the U shape (tap for sizes), rf: receptive field per stage, thr: threshold and blobs, f1: paper F1 bars */
"use strict";
(() => {
  const { t, css } = CS;
  // 단계: [이름, channel, 크기, 보는 범위 px, 쪽] / stages: [name, channels, size, receptive field px, side]
  const ST = [
    ["input", 3, 256, 1, "in", t("흑백 영상을 3번 복사 (VGG19는 RGB용)", "grey image copied 3 times (VGG19 expects RGB)")],
    ["block1", 64, 256, 5, "enc", t("3 × 3 conv 64개, 2번", "3 × 3 conv × 64, twice")],
    ["block2", 128, 128, 14, "enc", t("2 × 2 max pooling → conv 128개, 2번", "2 × 2 max pooling → conv × 128, twice")],
    ["block3", 256, 64, 48, "enc", t("pooling → conv 256개, 4번", "pooling → conv × 256, 4 times")],
    ["block4", 512, 32, 116, "enc", t("pooling → conv 512개, 4번", "pooling → conv × 512, 4 times")],
    ["block5", 512, 16, 252, "enc", t("pooling → conv 512개, 4번 (가장 깊은 곳)", "pooling → conv × 512, 4 times (deepest)")],
    ["up6", 512, 32, null, "dec", t("2배 → block4를 이어 붙임 (512 + 512) → conv 512개, 2번", "×2 → concatenate block4 (512 + 512) → conv × 512, twice")],
    ["up7", 256, 64, null, "dec", t("2배 → block3을 이어 붙임 → conv 256개, 2번", "×2 → concatenate block3 → conv × 256, twice")],
    ["up8", 128, 128, null, "dec", t("2배 → block2를 이어 붙임 → conv 128개, 2번", "×2 → concatenate block2 → conv × 128, twice")],
    ["up9", 64, 256, null, "dec", t("2배 → block1을 이어 붙임 → conv 64개, 2번", "×2 → concatenate block1 → conv × 64, twice")],
    ["output", 1, 256, null, "out", t("1 × 1 conv + sigmoid → 확률 0–1", "1 × 1 conv + sigmoid → probability 0–1")],
  ];

  CS.reg("arch", (el) => {
    let sel = 5;
    const st = CS.stage(el, { aspect: (w) => (w < 600 ? 0.75 : 0.42), max: 980 });
    const boxes = [];
    st.draw = (ctx, w, h) => {
      boxes.length = 0;
      const n = ST.length, gap = w / n, base = h * 0.62, maxH = h * 0.5;
      ST.forEach(([name, ch, size, rf, side], i) => {
        const bh = Math.max(14, maxH * size / 256), bw = Math.max(10, Math.min(gap * 0.7, 8 + Math.log2(ch) * 4.2));
        const x = i * gap + (gap - bw) / 2, y = base - bh;
        const col = side === "enc" ? css("--seg") : side === "dec" ? "#e6602f" : css("--muted");
        ctx.fillStyle = i === sel ? col : css("--card"); ctx.strokeStyle = col; ctx.lineWidth = i === sel ? 3 : 1.6;
        ctx.fillRect(x, y, bw, bh); ctx.strokeRect(x, y, bw, bh);
        CS.label(ctx, name, x + bw / 2, base + 16, { align: "center", size: w < 600 ? 10 : 12, weight: i === sel ? 700 : 500 });
        CS.label(ctx, String(ch), x + bw / 2, base + 31, { align: "center", size: w < 600 ? 9.5 : 11, weight: 500, color: css("--muted") });
        boxes.push([x - 4, 0, bw + 8, h, i]);
      });
      // skip 선 / skip lines
      [[1, 9], [2, 8], [3, 7], [4, 6]].forEach(([a, b2], k) => { const xa = a * gap + gap / 2, xb = b2 * gap + gap / 2, y = h * 0.62 - maxH * ST[a][2] / 256 - 10 - k * 3;
        ctx.strokeStyle = css("--muted"); ctx.setLineDash([5, 4]); ctx.lineWidth = 1.3; CS.arrow(ctx, xa, y, xb, y, 6); ctx.setLineDash([]); });
      CS.label(ctx, t("skip: 이어 붙임", "skip: concatenate"), w / 2, 18, { align: "center", size: 12, weight: 500, color: css("--muted") });
      const [name, ch, size, rf, , note] = ST[sel];
      const y0 = h * 0.62 + 50;
      CS.label(ctx, `${name}: ${ch} × ${size} × ${size}` + (rf ? t(` · 보는 범위 ${rf} px`, ` · sees ${rf} px`) : ""), 10, y0, { size: 14.5 });
      CS.label(ctx, note, 10, y0 + 22, { size: 13, weight: 500, color: css("--sub") });
    };
    st.canvas.addEventListener("pointerdown", (ev) => { const [x] = st.pos(ev); const b = boxes.find(([bx, , bw]) => x >= bx && x <= bx + bw); if (b) { sel = b[4]; st.redraw(); } });
    el.appendChild(CS.el("div", "legend", `<span><i style="background:var(--seg)"></i>encoder (VGG19)</span><span><i style="background:#e6602f"></i>decoder (U-Net)</span><span>${t("아래 숫자 = channel 수", "number below = channels")}</span>`));
    st.redraw();
  });

  CS.reg("rf", (el) => {
    const S = CS.scene(), img = CS.grayBitmap(S.img, S.W, S.H);
    const enc = ST.filter((s) => s[3]);
    let k = enc.length - 1, pt = [128, 128];
    const st = CS.stage(el, { aspect: 1, max: 620 });
    st.draw = (ctx, w) => {
      const s = w / S.W, [name, ch, size, rf] = enc[k], cell = S.W / size;
      CS.blit(ctx, img, 0, 0, w, w, true);
      // 이 단계의 pixel 하나가 대표하는 칸 / the input block one pixel of this stage stands for
      const by = Math.floor(pt[0] / cell) * cell, bx = Math.floor(pt[1] / cell) * cell;
      ctx.fillStyle = "rgba(47,111,219,.25)"; ctx.strokeStyle = css("--seg"); ctx.lineWidth = 2;
      const r = Math.min(rf, 256), cy = by + cell / 2, cx = bx + cell / 2;
      ctx.fillRect((cx - r / 2) * s, (cy - r / 2) * s, r * s, r * s); ctx.strokeRect((cx - r / 2) * s, (cy - r / 2) * s, r * s, r * s);
      ctx.fillStyle = "rgba(225,29,72,.6)"; ctx.fillRect(bx * s, by * s, Math.max(2, cell * s), Math.max(2, cell * s));
      CS.label(ctx, t(`${name}: 한 pixel = 입력 ${cell} × ${cell} px, 보는 범위 ${rf} px`, `${name}: one pixel = ${cell} × ${cell} input px, sees ${rf} px`), 10, 24, { size: 14 });
    };
    st.canvas.addEventListener("pointerdown", (ev) => { const [x, y] = st.pos(ev), s = st.w / S.W; pt = [y / s, x / s]; st.redraw(); });
    CS.slider(CS.row(el), { label: t("단계", "stage"), min: 0, max: enc.length - 1, value: k, fmt: (v) => enc[v][0] }, (v) => { k = v; st.redraw(); });
    el.appendChild(CS.el("div", "legend", `<span><i style="background:rgba(225,29,72,.6)"></i>${t("pixel 하나가 대표하는 칸", "block one pixel stands for")}</span><span><i style="background:rgba(47,111,219,.4)"></i>${t("그 pixel이 보는 범위", "range that pixel sees")}</span><span>${t("영상을 눌러 위치 바꾸기", "tap the image to move")}</span>`));
    st.redraw();
  });

  CS.reg("thr", (el) => {
    const S = CS.scene(), { W, H, P, lab } = S;
    const img = CS.grayBitmap(S.img, W, H);
    let thr = 0.5, view = "blobs";
    const st = CS.stage(el, { aspect: 1, max: 620 });
    const gtArea = lab.reduce((a, v) => a + (v ? 1 : 0), 0);
    st.draw = (ctx, w) => {
      const T = Math.round(thr * 255), m = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) m[i] = P[i] >= T ? 1 : 0;
      const c = CS.components(m, W, H);
      // 덩어리가 정답 셀 몇 개를 덮나 → 합쳐진 덩어리 표시 / how many GT cells each blob covers → mark merged blobs
      const cover = Array.from({ length: c.n + 1 }, () => new Set());
      for (let i = 0; i < W * H; i++) if (c.lab[i] && lab[i]) cover[c.lab[i]].add(lab[i]);
      if (view === "prob") CS.blit(ctx, CS.bitmap(W, H, (i) => [P[i], P[i], P[i]]), 0, 0, w, w);
      else { CS.blit(ctx, img, 0, 0, w, w, true);
        CS.blit(ctx, CS.bitmap(W, H, (i) => c.lab[i] ? (cover[c.lab[i]].size > 1 ? [225, 29, 72, 170] : [...[[22, 160, 120], [150, 80, 200], [40, 170, 200], [222, 170, 20], [47, 120, 222], [120, 150, 40]][c.lab[i] % 6], 150]) : null), 0, 0, w, w); }
      const merged = cover.filter((s) => s.size > 1).length, area = m.reduce((a, v) => a + v, 0);
      ro.textContent = t(`덩어리 ${c.n}개 (정답 셀 ${S.n}개) · 합쳐진 덩어리 ${merged}개 · 전체 면적 ${(area / gtArea * 100).toFixed(0)}% of 정답`,
        `${c.n} blobs (GT ${S.n} cells) · ${merged} merged · total area ${(area / gtArea * 100).toFixed(0)}% of GT`);
    };
    const r = CS.row(el);
    CS.slider(r, { label: "threshold", min: 0.05, max: 0.95, step: 0.05, value: thr, fmt: (v) => v.toFixed(2) }, (v) => { thr = v; st.redraw(); });
    const r2 = CS.row(el);
    CS.buttons(r2, [["blobs", t("덩어리", "Blobs")], ["prob", t("확률 지도", "Probability map")]], (k) => { view = k; st.redraw(); });
    const ro = CS.readout(CS.row(el));
    el.appendChild(CS.el("div", "legend", `<span><i style="background:#e11d48"></i>${t("셀 둘 이상이 합쳐진 덩어리", "blob covering 2+ cells")}</span>`));
    st.redraw();
  });

  CS.reg("f1", (el) => {
    const D = [
      [t("VGG19D-U-Net, movie당 1 frame 학습", "VGG19D-U-Net, 1 frame per movie"), 0.929, css("--seg")],
      [t("ImageNet U-Net, 34 frame 학습", "ImageNet U-Net, 34 frames"), 0.922, css("--muted")],
      [t("VGG19D-U-Net, 10 frame 학습", "VGG19D-U-Net, 10 frames"), 0.937, css("--seg")],
      [t("VGG16D-U-Net, 10 frame 학습", "VGG16D-U-Net, 10 frames"), 0.934, css("--muted")],
    ];
    const st = CS.stage(el, { aspect: (w) => 250 / w, max: 980 });
    st.draw = (ctx, w, h) => {
      // 점 그림 (막대는 0에서 시작해야 하므로 점으로) / a dot plot (bars would need to start at 0)
      const lo = 0.915, hi = 0.94, lw = Math.min(260, w * 0.45), x0 = lw + 10, ww = w - x0 - 30, rh = (h - 40) / D.length, X = (v) => x0 + ww * (v - lo) / (hi - lo);
      ctx.strokeStyle = css("--line"); ctx.lineWidth = 1;
      for (let v = lo; v <= hi + 1e-9; v += 0.005) { ctx.beginPath(); ctx.moveTo(X(v), 4); ctx.lineTo(X(v), h - 30); ctx.stroke();
        CS.label(ctx, v.toFixed(3), X(v), h - 12, { align: "center", size: 11, weight: 500, color: css("--muted"), halo: false }); }
      D.forEach(([name, v, col], i) => { const y = 6 + (i + 0.5) * rh;
        CS.label(ctx, name, lw, y + 5, { size: w < 600 ? 11.5 : 13, align: "right" });
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X(v), y, 8, 0, 7); ctx.fill();
        CS.label(ctx, v.toFixed(3), X(v) + 12, y + 5, { size: 13, weight: 700 }); });
      CS.label(ctx, "F1", x0 - 8, h - 12, { align: "right", size: 11.5, color: css("--muted"), halo: false });
    };
    st.redraw();
  });
})();
