/* Segmentation 1 · 문제 그림 / problem figures
   views: 영상 · semantic · instance · 경계 + 확대경, profile: 한 줄의 밝기, shift: 경계를 1 px씩 밀기
   views: image · semantic · instance · edges + magnifier, profile: brightness along a line, shift: moving the edge 1 px at a time */
"use strict";
(() => {
  const { t, css } = CS;
  let B = null;
  function bm() {
    if (B) return B;
    const S = CS.scene(), { W, H, lab, img } = S, e = CS.edges(lab, W, H);
    B = { img: CS.grayBitmap(img, W, H),
      sem: CS.bitmap(W, H, (i) => lab[i] ? [245, 245, 245] : [25, 25, 30]),
      inst: CS.bitmap(W, H, (i) => lab[i] ? CS.cellRGB(lab[i]) : [25, 25, 30]),
      edge: CS.bitmap(W, H, (i) => e[i] ? [255, 60, 60, 255] : null) };
    return B;
  }

  /* ---------- views + 확대경 / magnifier ---------- */
  CS.reg("views", (el) => {
    const S = CS.scene(), b = bm();
    let mode = "img", lens = [70, 92];
    const st = CS.stage(el, { aspect: 1, max: 620 });
    const layer = () => mode === "sem" ? b.sem : mode === "inst" ? b.inst : b.img;
    st.draw = (ctx, w) => {
      const s = w / S.W;
      CS.blit(ctx, layer(), 0, 0, w, w, mode === "img" || mode === "edge");
      if (mode === "edge") CS.blit(ctx, b.edge, 0, 0, w, w);
      // 확대경: 36 × 36 px를 4배로 / magnifier: 36 × 36 px at 4×
      const R = 18, L = Math.min(w * 0.42, 36 * 4 * (w / 620) * 1.6), [ly, lx] = lens;
      const sy = CS.clamp(ly - R, 0, S.H - 2 * R), sx = CS.clamp(lx - R, 0, S.W - 2 * R);
      ctx.strokeStyle = "#facc15"; ctx.lineWidth = 2; ctx.strokeRect(sx * s, sy * s, 2 * R * s, 2 * R * s);
      const ox = lx * s > w / 2 ? 10 : w - L - 10, oy = 10;
      ctx.fillStyle = "#000"; ctx.fillRect(ox - 3, oy - 3, L + 6, L + 6);
      ctx.imageSmoothingEnabled = false; ctx.drawImage(layer(), sx, sy, 2 * R, 2 * R, ox, oy, L, L);
      if (mode === "edge") ctx.drawImage(b.edge, sx, sy, 2 * R, 2 * R, ox, oy, L, L);
      ctx.imageSmoothingEnabled = true;
      ctx.strokeStyle = "#facc15"; ctx.strokeRect(ox, oy, L, L);
      CS.label(ctx, "4×", ox + 8, oy + 20, { size: 13, color: "#facc15", haloColor: "#000" });
    };
    const move = (ev) => { const [x, y] = st.pos(ev), s = st.w / S.W; lens = [y / s, x / s]; st.redraw(); };
    st.canvas.addEventListener("pointerdown", (ev) => { move(ev); st.canvas.setPointerCapture(ev.pointerId); });
    st.canvas.addEventListener("pointermove", (ev) => { if (ev.buttons) move(ev); });
    const r = CS.row(el);
    CS.buttons(r, [["img", t("영상", "Image")], ["sem", t("semantic (셀 / 배경)", "Semantic (cell / bg)")], ["inst", t("instance (셀마다 번호)", "Instance (per cell)")], ["edge", t("경계", "Edges")]], (k) => { mode = k; st.redraw(); });
    st.redraw();
  });

  /* ---------- profile ---------- */
  CS.reg("profile", (el) => {
    const S = CS.scene(), b = bm();
    let row = 70;
    const g = CS.el("div"); el.appendChild(g);
    const top = CS.stage(g, { aspect: 0.5, max: 760 }), plot = CS.stage(g, { aspect: (w) => (w < 500 ? 0.6 : 0.36), max: 760 });
    top.draw = (ctx, w, h) => {
      // tile의 가운데 띠 (세로 128 px)를 그린다 / draw a 128-px-tall band of the tile
      const s = w / S.W, y0 = CS.clamp(row - 64, 0, S.H - 128);
      ctx.imageSmoothingEnabled = true; ctx.drawImage(b.img, 0, y0, S.W, 128, 0, 0, w, 128 * s);
      ctx.drawImage(b.edge, 0, y0, S.W, 128, 0, 0, w, 128 * s);
      ctx.strokeStyle = "#facc15"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, (row - y0 + .5) * s); ctx.lineTo(w, (row - y0 + .5) * s); ctx.stroke();
    };
    plot.draw = (ctx, w, h) => {
      const padL = 40, padB = 26, pw = w - padL - 10, ph = h - padB - 14, x2p = (x) => padL + (x + .5) / S.W * pw, v2p = (v) => 14 + ph * (1 - v / 255);
      ctx.strokeStyle = css("--line"); ctx.lineWidth = 1; ctx.strokeRect(padL, 14, pw, ph);
      // 정답 경계 / GT edges along the row
      for (let x = 1; x < S.W; x++) { const a = S.lab[row * S.W + x - 1], c = S.lab[row * S.W + x];
        if (a !== c) { const touch = a && c; ctx.strokeStyle = touch ? "#e11d48" : css("--seg"); ctx.lineWidth = touch ? 2.5 : 1.5; ctx.setLineDash(touch ? [] : [5, 4]);
          ctx.beginPath(); ctx.moveTo(x2p(x - .5), 14); ctx.lineTo(x2p(x - .5), 14 + ph); ctx.stroke(); ctx.setLineDash([]); } }
      ctx.strokeStyle = css("--ink"); ctx.lineWidth = 2; ctx.beginPath();
      for (let x = 0; x < S.W; x++) { const v = S.img[row * S.W + x]; x ? ctx.lineTo(x2p(x), v2p(v)) : ctx.moveTo(x2p(x), v2p(v)); }
      ctx.stroke();
      CS.label(ctx, t("밝기", "brightness"), 4, 12, { size: 11.5, weight: 500, color: css("--muted") });
      CS.label(ctx, "x (px)", w - 10, h - 6, { size: 11.5, weight: 500, align: "right", color: css("--muted") });
      // 표시: halo · 몸통 / annotate halo and body
      let hx = -1, hv = 0; for (let x = 0; x < S.W; x++) { const v = S.img[row * S.W + x]; if (!S.lab[row * S.W + x] && v > hv) { hv = v; hx = x; } }
      if (hx >= 0) CS.label(ctx, "halo", x2p(hx), v2p(hv) - 6, { size: 12, align: "center", color: css("--warn") });
    };
    const lg = CS.el("div", "legend", `<span><i style="background:var(--seg)"></i>${t("바깥 경계 (셀 / 배경)", "outer edge (cell / background)")}</span><span><i style="background:#e11d48"></i>${t("붙은 경계 (셀 / 셀)", "touching border (cell / cell)")}</span>`);
    el.appendChild(lg);
    CS.slider(CS.row(el), { label: t("줄 위치 y", "row y"), min: 20, max: 236, value: row }, (v) => { row = v; top.redraw(); plot.redraw(); });
    top.redraw(); plot.redraw();
  });

  /* ---------- shift ---------- */
  CS.reg("shift", (el) => {
    const S = CS.scene(), b = bm(), { W, H, lab } = S;
    let cell = 5, k = 1;
    // 셀 하나를 1 px씩 키우거나 줄인다 (8-이웃 한 겹씩) / grow or shrink one cell one 8-neighbour layer at a time
    function grown(id, steps) {
      let m = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) m[i] = lab[i] === id ? 1 : 0;
      const grow = steps > 0, n = Math.abs(steps);
      for (let s = 0; s < n; s++) { const m2 = Uint8Array.from(m);
        for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x;
          let any = 0, all = 1; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (Math.abs(dy) + Math.abs(dx) === 2 && s % 2 === 0) continue; const v = m[i + dy * W + dx]; any |= v; all &= v; }
          m2[i] = grow ? any : all; }
        m = m2; }
      return m;
    }
    const area = (m) => m.reduce((a, v) => a + v, 0);
    const st = CS.stage(el, { aspect: 1, max: 620 });
    st.draw = (ctx, w) => {
      const s = w / W, m0 = grown(cell, 0), m1 = grown(cell, k);
      CS.blit(ctx, b.img, 0, 0, w, w, true);
      const e0 = CS.edges(m0, W, H), e1 = CS.edges(m1, W, H);
      CS.blit(ctx, CS.bitmap(W, H, (i) => (m1[i] !== m0[i]) ? (k > 0 ? [250, 204, 21, 200] : [225, 29, 72, 200]) : null), 0, 0, w, w);
      CS.blit(ctx, CS.bitmap(W, H, (i) => e0[i] ? [255, 255, 255, 255] : null), 0, 0, w, w);
      const a0 = area(m0), a1 = area(m1), pct = (a1 - a0) / a0 * 100;
      ro.textContent = t(`면적 ${a0} → ${a1} px (${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%)`, `area ${a0} → ${a1} px (${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%)`);
    };
    st.canvas.addEventListener("pointerdown", (ev) => { const [x, y] = st.pos(ev), s = st.w / W, id = lab[Math.floor(y / s) * W + Math.floor(x / s)]; if (id) { cell = id; st.redraw(); } });
    const r = CS.row(el);
    CS.slider(r, { label: t("경계 이동", "edge shift"), min: -3, max: 3, value: k, fmt: (v) => (v > 0 ? "+" : "") + v + " px" }, (v) => { k = v; st.redraw(); });
    const ro = CS.readout(CS.row(el));
    el.appendChild(CS.el("div", "legend", `<span><i style="background:#facc15"></i>${t("늘어난 면적", "added area")}</span><span><i style="background:#e11d48"></i>${t("줄어든 면적", "removed area")}</span><span>${t("셀을 누르면 그 셀로 바뀜", "tap a cell to switch")}</span>`));
    st.redraw();
  });
})();
