/* Segmentation 3 · Cellpose 그림 / figures
   views: 같은 tile 네 가지 보기, toy: 작은 셀의 열 퍼짐 (숫자), heat: tile 전체 열 퍼짐, maps: 정답 지도 3장,
   walk: flow 따라 걷기, qc: flow error 품질 검사
   views: one tile four ways, toy: heat in a tiny cell (numbers), heat: heat over the tile, maps: 3 target maps,
   walk: following the flow, qc: flow-error quality check */
"use strict";
(() => {
  const { t, css } = CS;
  // viridis 비슷한 색 (0..1) / viridis-like colour map
  const VIR = [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]];
  const vir = (v) => { v = CS.clamp(v, 0, 1) * (VIR.length - 1); const i = Math.min(VIR.length - 2, Math.floor(v)), f = v - i; return VIR[i].map((a, k) => a + (VIR[i + 1][k] - a) * f); };

  // 공통: 장면 비트맵 / shared scene bitmaps
  let B = null;
  function bm() {
    if (B) return B;
    const S = CS.scene(), { W, H, lab, img, fy, fx } = S;
    const edge = CS.edges(lab, W, H);
    B = {
      img: CS.grayBitmap(img, W, H),
      cells: CS.bitmap(W, H, (i) => lab[i] ? [...CS.cellRGB(lab[i]), 150] : null),
      edges: CS.bitmap(W, H, (i) => edge[i] ? [255, 255, 255, 230] : null),
      flow: CS.bitmap(W, H, (i) => lab[i] ? CS.flowRGB(fy[i], fx[i]) : [0, 0, 0]),
      edge,
    };
    return B;
  }
  // 화살표 격자 / arrow grid
  function arrows(ctx, S, fy, fx, s, ox, oy, every = 8, color = "#fff") {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 1.4;
    for (let y = every / 2; y < S.H; y += every) for (let x = every / 2; x < S.W; x += every) {
      const i = y * S.W + x; if (!S.lab[i]) continue;
      const L = every * 0.42 * s;
      const cx = ox + (x + 0.5) * s, cy = oy + (y + 0.5) * s;
      CS.arrow(ctx, cx - fx[i] * L, cy - fy[i] * L, cx + fx[i] * L, cy + fy[i] * L, Math.max(3, s * 1.6));
    }
    ctx.restore();
  }
  // 색 바퀴 / colour wheel legend
  function wheel(ctx, cx, cy, r) {
    for (let a = 0; a < 360; a += 3) {
      const th = a * Math.PI / 180, [R, G, Bc] = CS.flowRGB(Math.sin(th), Math.cos(th));
      ctx.fillStyle = `rgb(${R | 0},${G | 0},${Bc | 0})`; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, th - 0.06, th + 0.06); ctx.fill();
    }
    ctx.fillStyle = "#000"; ctx.beginPath(); ctx.arc(cx, cy, r * 0.35, 0, 7); ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; CS.arrow(ctx, cx, cy, cx + r * 0.95, cy, 5);
  }

  /* ---------- views ---------- */
  CS.reg("views", (el) => {
    const S = CS.scene(), b = bm();
    const st = CS.stage(el, { aspect: 1, max: 620 });
    let mode = "img";
    st.draw = (ctx, w) => {
      const s = w / S.W;
      CS.blit(ctx, b.img, 0, 0, w, w, true);
      if (mode === "cells") { CS.blit(ctx, b.cells, 0, 0, w, w); CS.blit(ctx, b.edges, 0, 0, w, w); }
      if (mode === "arrows") { ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(0, 0, w, w); CS.blit(ctx, b.edges, 0, 0, w, w); arrows(ctx, S, S.fy, S.fx, s, 0, 0, w > 450 ? 8 : 10); }
      if (mode === "flow") { CS.blit(ctx, b.flow, 0, 0, w, w); wheel(ctx, w - 46, 46, 34); CS.label(ctx, t("색 = 방향", "colour = direction"), w - 46, 98, { align: "center", size: 12, color: "#fff", haloColor: "#000" }); }
    };
    const r = CS.row(el);
    CS.buttons(r, [["img", t("영상", "Image")], ["cells", t("정답 셀", "GT cells")], ["arrows", t("flow 화살표", "Flow arrows")], ["flow", t("flow 색", "Flow colours")]], (k) => { mode = k; st.redraw(); });
    st.redraw();
  });

  /* ---------- toy: 작은 셀 / tiny cell ---------- */
  CS.reg("toy", (el) => {
    // 11 × 9 격자의 작은 셀 (1 = 셀) / a tiny cell on an 11 × 9 grid
    const M = ["...........", "...xxxx....", "..xxxxxxx..", ".xxxxxxxxx.", ".xxxxxxxxx.", ".xxxxxxxx..", "..xxxxxx...", "...xxx.....", "..........."];
    const H = M.length, W = M[0].length, lab = new Uint8Array(W * H);
    M.forEach((r, y) => [...r].forEach((c, x) => { if (c === "x") lab[y * W + x] = 1; }));
    // 중심 = 좌표 평균 (Cellpose 4 center_of_mass) / centre = mean coordinates
    let sy = 0, sx = 0, n = 0; for (let i = 0; i < W * H; i++) if (lab[i]) { sy += (i / W) | 0; sx += i % W; n++; }
    let cy = Math.round(sy / n), cx = Math.round(sx / n);
    if (!lab[cy * W + cx]) { let bd = 1e9; for (let i = 0; i < W * H; i++) if (lab[i]) { const d = ((i / W | 0) - sy / n) ** 2 + (i % W - sx / n) ** 2; if (d < bd) { bd = d; cy = i / W | 0; cx = i % W; } } }
    let it = 0, T = new Float64Array(W * H), showArrows = false;
    const st = CS.stage(el, { aspect: H / W, max: 640 });
    // 이어서 반복하려고 직접 구현 (CS.diffuse와 같은 규칙) / continue iterating (same rule as CS.diffuse)
    function iterate(k) {
      for (let j = 0; j < k; j++) {
        T[cy * W + cx] += 1;
        const T2 = new Float64Array(W * H);
        for (let i = 0; i < W * H; i++) { if (!lab[i]) continue; let s = 0;
          for (const o of [0, -W, W, -1, 1, -W - 1, -W + 1, W - 1, W + 1]) { const q = i + o; if (lab[q]) s += T[q]; } T2[i] = s / 9; }
        T = T2; it++;
      }
    }
    st.draw = (ctx, w, h) => {
      const s = w / W; let mx = 0; for (const v of T) mx = Math.max(mx, v);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (!lab[i]) { ctx.fillStyle = css("--wash"); ctx.fillRect(x * s + 1, y * s + 1, s - 2, s - 2); continue; }
        const [r, g, bb] = vir(mx ? Math.log1p(T[i]) / Math.log1p(mx) : 0);
        ctx.fillStyle = `rgb(${r | 0},${g | 0},${bb | 0})`; ctx.fillRect(x * s + 1, y * s + 1, s - 2, s - 2);
        if (!showArrows) {
          const v = T[i], txt = v === 0 ? "0" : v >= 10 ? v.toFixed(1) : v >= 1 ? v.toFixed(2) : v.toFixed(3);
          CS.label(ctx, txt, x * s + s / 2, y * s + s / 2 + 4, { align: "center", size: Math.max(9, Math.min(13, s * 0.24)), weight: 500, color: r + g + bb > 380 ? "#111" : "#fff", halo: false });
        }
      }
      if (showArrows) {
        const f = CS.gradFlow(T, lab, W, H);
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
        for (let i = 0; i < W * H; i++) if (lab[i] && (i !== cy * W + cx)) { const x = i % W, y = i / W | 0; const L = s * 0.36;
          CS.arrow(ctx, (x + .5) * s - f.fx[i] * L, (y + .5) * s - f.fy[i] * L, (x + .5) * s + f.fx[i] * L, (y + .5) * s + f.fy[i] * L, 6); }
      }
      ctx.fillStyle = "#e11d48"; ctx.beginPath(); ctx.arc((cx + .5) * s, (cy + .5) * s + (showArrows ? 0 : -s * 0.28), Math.max(4, s * 0.1), 0, 7); ctx.fill();
    };
    const r = CS.row(el);
    CS.button(r, t("반복 1번", "1 iteration"), () => { iterate(1); showArrows = false; upd(); });
    CS.button(r, t("10번 더", "10 more"), () => { iterate(10); showArrows = false; upd(); }, true);
    CS.button(r, t("화살표 보기", "Show arrows"), () => { if (it === 0) iterate(30); showArrows = !showArrows; upd(); }, true);
    CS.button(r, t("처음부터", "Reset"), () => { T = new Float64Array(W * H); it = 0; showArrows = false; upd(); }, true);
    const ro = CS.readout(r);
    const upd = () => { ro.textContent = t(`반복 ${it}번`, `iteration ${it}`); st.redraw(); };
    iterate(12); upd();
  });

  /* ---------- heat: tile 전체 / whole tile ---------- */
  CS.reg("heat", (el) => {
    const S = CS.scene(), { W, H, lab } = S;
    const N = W * H, pix = []; for (let i = 0; i < N; i++) if (lab[i]) pix.push(i);
    const off = [0, -W, W, -1, 1, -W - 1, -W + 1, W - 1, W + 1];
    const cs = S.centers.map(([y, x]) => y * W + x);
    let T = new Float64Array(N), it = 0, showArrows = false;
    const step = () => { for (const c of cs) T[c] += 1; const T2 = new Float64Array(N);
      for (const p of pix) { let s = 0; for (const o of off) { const q = p + o; if (lab[q] === lab[p]) s += T[q]; } T2[p] = s / 9; } T = T2; it++; };
    const b = bm();
    // 셀마다 log(1+T)를 그 셀 최대값으로 나눠 색칠 / colour log(1+T) divided by each cell's max
    let bmpHeat = null;
    const render = () => { const mx = new Float64Array(S.n + 1); for (const p of pix) mx[lab[p]] = Math.max(mx[lab[p]], Math.log1p(T[p]));
      bmpHeat = CS.bitmap(W, H, (i) => lab[i] ? vir(mx[lab[i]] ? Math.log1p(T[i]) / mx[lab[i]] : 0) : null); };
    render();
    const st = CS.stage(el, { aspect: 1, max: 620 });
    st.draw = (ctx, w) => {
      const s = w / W;
      CS.blit(ctx, b.img, 0, 0, w, w, true); ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(0, 0, w, w);
      CS.blit(ctx, bmpHeat, 0, 0, w, w); CS.blit(ctx, b.edges, 0, 0, w, w);
      if (showArrows && it > 0) { const f = CS.gradFlow(T, lab, W, H); arrows(ctx, S, f.fy, f.fx, s, 0, 0, w > 450 ? 8 : 10); }
      ctx.fillStyle = "#e11d48"; S.centers.forEach(([y, x]) => { ctx.beginPath(); ctx.arc((x + .5) * s, (y + .5) * s, 4, 0, 7); ctx.fill(); });
    };
    const r = CS.row(el);
    const sl = CS.slider(r, { label: t("반복", "iteration"), min: 0, max: S.niter, value: 0, fmt: (v) => v }, (v) => goTo(v));
    const r2 = CS.row(el);
    const lp = CS.loop(el, () => { for (let k = 0; k < 3 && it < S.niter; k++) step(); render(); sl.set(it); st.redraw(); return it < S.niter; });
    const playB = CS.button(r2, t("▶ 퍼뜨리기", "▶ Spread"), () => { if (it >= S.niter) { T = new Float64Array(N); it = 0; } lp.start(); });
    CS.button(r2, t("화살표 켜기/끄기", "Arrows on/off"), () => { showArrows = !showArrows; st.redraw(); }, true);
    function goTo(v) { lp.stop(); if (v < it) { T = new Float64Array(N); it = 0; } while (it < v) step(); render(); st.redraw(); }
    goTo(S.niter); sl.set(S.niter);
  });

  /* ---------- maps: 정답 지도 3장 / three target maps ---------- */
  CS.reg("maps", (el) => {
    const S = CS.scene(), { W, H, lab, fy, fx } = S;
    const g = CS.el("div", "grid3"); el.appendChild(g);
    const div = (v) => v >= 0 ? [255, 255 - v * 200, 255 - v * 200] : [255 + v * 200, 255 + v * 200, 255];   // 빨강 + / 파랑 − / red + / blue −
    const items = [
      ["flow Y", t("빨강 = 아래로, 파랑 = 위로", "red = down, blue = up"), CS.bitmap(W, H, (i) => div(lab[i] ? fy[i] : 0))],
      ["flow X", t("빨강 = 오른쪽, 파랑 = 왼쪽", "red = right, blue = left"), CS.bitmap(W, H, (i) => div(lab[i] ? fx[i] : 0))],
      ["cellprob", t("흰색 = 셀, 검정 = 배경", "white = cell, black = background"), CS.bitmap(W, H, (i) => lab[i] ? [245, 245, 245] : [20, 20, 20])],
    ];
    items.forEach(([name, note, bmp]) => {
      const box = CS.el("div"); g.appendChild(box);
      const st = CS.stage(box, { aspect: 1, max: 330 });
      st.draw = (ctx, w) => { CS.blit(ctx, bmp, 0, 0, w, w); };
      box.appendChild(CS.el("p", "cap", `<b>${name}</b> · ${note}`));
      st.redraw();
    });
  });

  /* ---------- walk: flow 따라 걷기 / follow the flow ---------- */
  CS.reg("walk", (el) => {
    const S = CS.scene(), { W, H, lab, fy, fx } = S, b = bm();
    const STEPS = 200;
    // 모든 셀 pixel을 끝까지 걸려서 묶음을 정한다 / walk every cell pixel to the end to find the groups
    const ay = [], ax = [], sub = [];
    for (let i = 0; i < W * H; i++) if (lab[i]) { const y = i / W | 0, x = i % W; ay.push(y); ax.push(x); if (y % 2 === 0 && x % 2 === 0) sub.push(ay.length - 1); }
    const ey = Float32Array.from(ay), ex = Float32Array.from(ax);
    CS.walk(ey, ex, fy, fx, W, H, STEPS);
    const grp = CS.groupEnds(ey, ex, W, H);
    // 그릴 점 (4개 중 1개)의 경로 저장 / store the paths of the drawn dots (1 in 4)
    const n = sub.length, PY = new Float32Array(n * (STEPS + 1)), PX = new Float32Array(n * (STEPS + 1));
    const py = Float32Array.from(sub.map((k) => ay[k])), px = Float32Array.from(sub.map((k) => ax[k]));
    for (let s = 0; s <= STEPS; s++) { for (let k = 0; k < n; k++) { PY[s * n + k] = py[k]; PX[s * n + k] = px[k]; } if (s < STEPS) CS.walk(py, px, fy, fx, W, H, 1); }
    const masks = CS.bitmap(W, H, (() => { const m = new Int16Array(W * H); ay.forEach((y, k) => { m[y * W + ax[k]] = grp.id[k]; }); return (i) => m[i] ? [...CS.cellRGB(m[i]), 170] : null; })());
    let s = 0, showEnd = false;
    const st = CS.stage(el, { aspect: 1, max: 620 });
    st.draw = (ctx, w) => {
      const sc = w / W;
      CS.blit(ctx, b.img, 0, 0, w, w, true); ctx.fillStyle = "rgba(0,0,0,.45)"; ctx.fillRect(0, 0, w, w);
      if (showEnd) { CS.blit(ctx, masks, 0, 0, w, w); CS.blit(ctx, b.edges, 0, 0, w, w); }
      const r = Math.max(1.2, sc * 0.9);
      for (let k = 0; k < n; k++) { const [R, G, Bc] = CS.cellRGB(grp.id[sub[k]] || 1); ctx.fillStyle = `rgb(${R},${G},${Bc})`;
        ctx.fillRect((PX[s * n + k] + .5) * sc - r / 2, (PY[s * n + k] + .5) * sc - r / 2, r, r); }
      if (s === STEPS) grp.peaks.forEach(([y, x]) => { ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc((x + .5) * sc, (y + .5) * sc, 7, 0, 7); ctx.stroke(); });
    };
    const r1 = CS.row(el);
    const sl = CS.slider(r1, { label: t("걸음", "step"), min: 0, max: STEPS, value: 0 }, (v) => { lp.stop(); s = v; upd(); });
    const r2 = CS.row(el);
    const lp = CS.loop(el, (dt) => { s = Math.min(STEPS, s + Math.max(1, Math.round(dt * 70))); sl.set(s); upd(); return s < STEPS; });
    CS.button(r2, t("▶ 걷기", "▶ Walk"), () => { if (s >= STEPS) s = 0; lp.start(); });
    CS.button(r2, t("찾은 셀 칠하기", "Paint found cells"), () => { showEnd = !showEnd; upd(); }, true);
    const ro = CS.readout(r2);
    function upd() { ro.textContent = s === STEPS ? t(`찾은 셀 ${grp.peaks.length}개 (정답 ${S.n}개)`, `${grp.peaks.length} cells found (GT ${S.n})`) : t(`걸음 ${s}`, `step ${s}`); st.redraw(); }
    upd();
  });

  /* ---------- qc: flow error ---------- */
  CS.reg("qc", (el) => {
    const S = CS.scene(), { W, H, lab, fy, fx } = S, b = bm();
    const [a1, a2] = S.pairs[0];
    // 경우 A: 정답대로 나눈 셀, 경우 B: 붙은 쌍을 하나로 합친 셀 / case A: cells split as in the GT; case B: the touching pair merged
    function errFor(merge) {
      const L = Uint8Array.from(lab);
      if (merge) for (let i = 0; i < W * H; i++) if (L[i] === a2) L[i] = a1;
      // 셀마다 중심 = 좌표 평균 (셀 밖이면 가장 가까운 셀 pixel) / centre per cell = mean coordinates (nearest cell pixel if outside)
      const ids = [...new Set(L)].filter((v) => v), cen = [];
      ids.forEach((id) => { let sy = 0, sx = 0, n = 0; for (let i = 0; i < W * H; i++) if (L[i] === id) { sy += i / W | 0; sx += i % W; n++; }
        let cy = Math.round(sy / n), cx = Math.round(sx / n);
        if (L[cy * W + cx] !== id) { let bd = 1e9; for (let i = 0; i < W * H; i++) if (L[i] === id) { const d = ((i / W | 0) - sy / n) ** 2 + (i % W - sx / n) ** 2; if (d < bd) { bd = d; cy = i / W | 0; cx = i % W; } } }
        cen.push([cy, cx]); });
      // 반복 수 = 2 × 가장 큰 셀의 (높이 + 폭 + 2) / iterations = 2 × (height + width + 2) of the largest cell
      let ext = 0; ids.forEach((id) => { let y0 = 1e9, y1 = -1, x0 = 1e9, x1 = -1; for (let i = 0; i < W * H; i++) if (L[i] === id) { const y = i / W | 0, x = i % W; y0 = Math.min(y0, y); y1 = Math.max(y1, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); } ext = Math.max(ext, (y1 - y0 + 1) + (x1 - x0 + 1) + 2); });
      const { T } = CS.diffuse(L, W, H, cen, 2 * ext);
      const f = CS.gradFlow(T, L, W, H);
      const e = new Float32Array(W * H), sum = {}, cnt = {};
      for (let i = 0; i < W * H; i++) if (L[i]) { e[i] = (f.fy[i] - fy[i]) ** 2 + (f.fx[i] - fx[i]) ** 2; sum[L[i]] = (sum[L[i]] || 0) + e[i]; cnt[L[i]] = (cnt[L[i]] || 0) + 1; }
      const per = {}; ids.forEach((id) => { per[id] = sum[id] / cnt[id]; });
      return { L, e, f, per, cen };
    }
    const cases = { split: errFor(false), merged: errFor(true) };
    let mode = "merged";
    const st = CS.stage(el, { aspect: 1, max: 620 });
    st.draw = (ctx, w) => {
      const c = cases[mode], sc = w / W;
      CS.blit(ctx, b.img, 0, 0, w, w, true); ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(0, 0, w, w);
      const heat = CS.bitmap(W, H, (i) => c.L[i] ? (c.e[i] < 0.02 ? [40, 170, 110, 120] : [235, 60, 40, Math.min(255, 60 + c.e[i] * 120)]) : null);
      CS.blit(ctx, heat, 0, 0, w, w);
      const ed = CS.bitmap(W, H, ((E) => (i) => E[i] ? [255, 255, 255, 220] : null)(CS.edges(c.L, W, H))); CS.blit(ctx, ed, 0, 0, w, w);
      arrows(ctx, { ...S, lab: c.L }, c.f.fy, c.f.fx, sc, 0, 0, w > 450 ? 8 : 10, "rgba(255,255,255,.9)");
      // 셀마다 숫자 / a number per cell
      Object.entries(c.per).forEach(([id, v]) => { const k = [...new Set(c.L)].filter((q) => q).indexOf(+id); const [cy, cx] = c.cen[k];
        const bad = v > 0.4; CS.label(ctx, (bad ? "✗ " : "✓ ") + v.toFixed(2), (cx + .5) * sc, (cy + .5) * sc - 10, { align: "center", size: 15, weight: 700, color: bad ? "#fecaca" : "#bbf7d0", haloColor: "#000" }); });
    };
    const r = CS.row(el);
    CS.buttons(r, [["split", t("맞게 나눈 셀", "Correctly split cells")], ["merged", t("붙은 두 셀을 하나로 합침", "Touching pair merged into one")]], (k) => { mode = k; upd(); }, mode);
    const ro = CS.readout(r);
    function upd() { const v = cases.merged.per[a1]; ro.textContent = mode === "merged" ? t(`합친 셀 error ${v.toFixed(2)} > 0.4 → 버림`, `merged cell error ${v.toFixed(2)} > 0.4 → dropped`) : t("모든 셀 error ≈ 0 → 남김", "every cell error ≈ 0 → kept"); st.redraw(); }
    upd();
    const lg = CS.el("div", "legend", `<span><i style="background:#28aa6e"></i>${t("다시 계산한 flow = network flow", "recomputed flow = network flow")}</span><span><i style="background:#eb3c28"></i>${t("다름 (진할수록 많이)", "differs (darker = more)")}</span>`);
    el.appendChild(lg);
  });
})();
