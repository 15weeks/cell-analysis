/* Contour tracking 1 · 문제 그림 / figures for the problem page
   movie: 모양이 바뀌는 셀 + 경계 점 이동 + 공간–시간 속도 지도, vs: 점 하나 (cell tracking) vs 점 40개, hard: 어려운 이유 세 가지
   movie: deforming cell + boundary-point motion + space–time velocity map, vs: one point (cell tracking) vs 40 points, hard: three difficulties */
"use strict";
(() => {
  const { t } = CS, C = CTR, T = C.T;
  const M = 120, STEP = 3;   // 지도 줄 수, 그림에 보일 점 = 3줄마다 하나 (40개) / map rows; drawn dots = every 3rd row (40)

  // 물질 점 s의 frame 0..f 길 / path of material point s over frames 0..f
  function trail(ctx, V, s, f) { ctx.beginPath(); for (let k = 0; k <= f; k++) { const [x, y] = C.pos(s, k); if (k) ctx.lineTo(V.X(x), V.Y(y)); else ctx.moveTo(V.X(x), V.Y(y)); } ctx.stroke(); }
  // 줄 j의 0..f 누적 normal 이동 / cumulative normal motion of row j up to frame f
  function netNormal(vn, j, f) { let a = 0; for (let k = 0; k < f; k++) a += vn[k * M + j]; return a; }
  function dot(ctx, x, y, r, fill, ring) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = fill; ctx.fill(); if (ring) { ctx.lineWidth = 1.5; ctx.strokeStyle = ring; ctx.stroke(); } }
  function startMark(ctx, V, f, P) { const [x, y] = C.pos(0, f); ctx.fillStyle = C.rgba(P.ink); ctx.fillRect(V.X(x) - 4.5, V.Y(y) - 4.5, 9, 9); CS.label(ctx, t("시작", "start"), V.X(x) + 8, V.Y(y) - 6, { size: 12 }); }

  /* ---------- movie ---------- */
  CS.reg("movie", (el) => {
    const VT = C.velTrue(M);
    const g = CS.el("div", "grid2"); el.appendChild(g);
    const a = CS.el("div"), b = CS.el("div"); g.appendChild(a); g.appendChild(b);
    const sa = CS.stage(a, { aspect: 0.92, max: 520 }), sb = CS.stage(b, { aspect: 0.92, max: 520 });
    let f = T - 1, mode = "trail", row = null, rect = null;
    sa.draw = (ctx, w, h) => {
      const P = C.pal(), V = C.fit(w, h, C.BOX, 10);
      if (mode === "next" && f < T - 1) { C.pathPoly(ctx, C.poly(f + 1), V); ctx.setLineDash([5, 4]); ctx.strokeStyle = C.rgba(P.muted); ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash([]); }
      C.pathPoly(ctx, C.poly(f), V); ctx.fillStyle = C.rgba(P.accw, 0.8); ctx.fill(); ctx.strokeStyle = C.rgba(P.acc); ctx.lineWidth = 2.5; ctx.stroke();
      for (let j = 0; j < M; j += STEP) {
        const s = j / M, [x, y] = C.pos(s, f);
        if (mode === "trail") {
          const col = C.divRGB(netNormal(VT.vn, j, f) / 14, P, P.muted);
          ctx.strokeStyle = C.rgba(col); ctx.lineWidth = 2.2; trail(ctx, V, s, f);
          dot(ctx, V.X(x), V.Y(y), 3.6, C.rgba(col), C.rgba(P.card));
        } else {
          const col = f < T - 1 ? C.divRGB(VT.vn[f * M + j] / 3.5, P, P.muted) : P.muted;
          if (f < T - 1) { const [x1, y1] = C.pos(s, f + 1); ctx.strokeStyle = C.rgba(col); ctx.lineWidth = 2.2; if (Math.hypot(x1 - x, y1 - y) * V.s > 3) CS.arrow(ctx, V.X(x), V.Y(y), V.X(x1), V.Y(y1), 5); }
          dot(ctx, V.X(x), V.Y(y), 3.2, C.rgba(col), C.rgba(P.card));
        }
      }
      startMark(ctx, V, f, P);
      if (row != null) { const [x, y] = C.pos(row / M, f); ctx.strokeStyle = C.rgba(P.ink); ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(V.X(x), V.Y(y), 9, 0, 7); ctx.stroke(); }
      CS.label(ctx, `frame ${f}`, 10, 20, { size: 14, weight: 700 });
    };
    sb.draw = (ctx, w, h) => { rect = C.drawMap(ctx, w, h, VT.vn, M, { col: Math.min(f, T - 2), row }); };
    // 지도 누르기 → 그 frame, 그 점 / tap the map → that frame and point
    sb.canvas.addEventListener("pointerdown", (ev) => {
      if (!rect) return; const [x, y] = sb.pos(ev);
      if (x < rect.x || x > rect.x + rect.w || y < rect.y || y > rect.y + rect.h) return;
      lp.stop(); f = CS.clamp(Math.floor((x - rect.x) / rect.w * (T - 1)), 0, T - 2); row = CS.clamp(Math.round(((y - rect.y) / rect.h * M - 0.5) / STEP) * STEP, 0, M - STEP); sl.set(f); upd();
    });
    // 셀 그림 누르기 → 가장 가까운 점 / tap the cell → nearest dot
    sa.canvas.addEventListener("pointerdown", (ev) => {
      const V = C.fit(sa.w, sa.h, C.BOX, 10), [px, py] = V.inv(...sa.pos(ev)); let bj = 0, bd = Infinity;
      for (let j = 0; j < M; j += STEP) { const [x, y] = C.pos(j / M, f), d = (x - px) ** 2 + (y - py) ** 2; if (d < bd) { bd = d; bj = j; } }
      row = bd < 400 ? bj : null; upd();
    });
    const r1 = CS.row(el);
    const sl = CS.slider(r1, { label: "frame", min: 0, max: T - 1, value: f }, (v) => { lp.stop(); f = v; upd(); });
    const r2 = CS.row(el);
    let acc = 0;
    const lp = CS.loop(el, (dt) => { acc += dt; if (acc > 0.3) { acc = 0; f++; sl.set(f); upd(); } return f < T - 1; });
    CS.button(r2, t("▶ 재생", "▶ Play"), () => { if (f >= T - 1) f = 0; acc = 0; lp.start(); });
    CS.buttons(r2, [["trail", t("frame 0부터의 길", "Path from frame 0")], ["next", t("다음 frame으로 (화살표)", "To the next frame (arrows)")]], (k) => { mode = k; upd(); }, mode);
    const ro = CS.readout(el); ro.style.display = "block"; ro.style.marginTop = "6px";
    function upd() {
      let txt = `frame ${f} / ${T - 1}`;
      if (row != null) {
        const net = netNormal(VT.vn, row, f), [x0, y0] = C.pos(row / M, 0), [x1, y1] = C.pos(row / M, f), d = Math.hypot(x1 - x0, y1 - y0);
        txt += t(` · 고른 점: frame 0부터 ${d.toFixed(1)} px 이동, 그중 바깥쪽 normal component 합 ${net >= 0 ? "+" : ""}${net.toFixed(1)} px`, ` · chosen point: moved ${d.toFixed(1)} px since frame 0, summed outward-normal part ${net >= 0 ? "+" : ""}${net.toFixed(1)} px`);
      } else txt += t(" · 지도나 셀 위의 점을 눌러 보세요", " · tap the map or a dot on the cell");
      ro.textContent = txt; sa.redraw(); sb.redraw();
    }
    upd();
  });

  /* ---------- vs: 점 하나 vs 점 40개 / one point vs 40 points ---------- */
  CS.reg("vs", (el) => {
    const VT = C.velTrue(M);
    const cen = Array.from({ length: T }, (_, k) => C.centroid(C.poly(k)));
    const st = CS.stage(el, { aspect: (w) => (w < 560 ? 1.75 : 0.5), max: 900 });
    let f = T - 1;
    st.draw = (ctx, w, h) => {
      const P = C.pal(), wide = w >= 560, pw = wide ? w / 2 : w, ph = wide ? h : h / 2;
      [0, 1].forEach((p) => {
        const ox = wide ? p * pw : 0, oy = wide ? 0 : p * ph, V0 = C.fit(pw, ph - 28, C.BOX, 8), V = { s: V0.s, X: (x) => ox + V0.X(x), Y: (y) => oy + 28 + V0.Y(y) };
        CS.label(ctx, p === 0 ? t("Cell tracking: 셀마다 점 1개", "Cell tracking: 1 point per cell") : t("Contour tracking: 경계에 점 40개", "Contour tracking: 40 points on the edge"), ox + pw / 2, oy + 18, { size: 14, weight: 700, align: "center" });
        C.pathPoly(ctx, C.poly(0), V); ctx.setLineDash([4, 4]); ctx.strokeStyle = C.rgba(P.muted); ctx.lineWidth = 1.2; ctx.stroke(); ctx.setLineDash([]);
        C.pathPoly(ctx, C.poly(f), V); ctx.fillStyle = C.rgba(P.accw, 0.7); ctx.fill(); ctx.strokeStyle = C.rgba(P.acc, p === 0 ? 0.45 : 1); ctx.lineWidth = 2; ctx.stroke();
        if (p === 0) {
          ctx.strokeStyle = C.rgba(P.ink); ctx.lineWidth = 2.5; ctx.beginPath(); cen.slice(0, f + 1).forEach(([x, y], k) => (k ? ctx.lineTo(V.X(x), V.Y(y)) : ctx.moveTo(V.X(x), V.Y(y)))); ctx.stroke();
          const [x, y] = cen[f]; dot(ctx, V.X(x), V.Y(y), 7, C.rgba(P.ink), C.rgba(P.card));
        } else {
          for (let j = 0; j < M; j += STEP) {
            const s = j / M, col = C.divRGB(netNormal(VT.vn, j, f) / 14, P, P.muted), [x, y] = C.pos(s, f);
            ctx.strokeStyle = C.rgba(col); ctx.lineWidth = 2; trail(ctx, V, s, f); dot(ctx, V.X(x), V.Y(y), 3.4, C.rgba(col), C.rgba(P.card));
          }
        }
      });
      if (wide) { ctx.strokeStyle = C.rgba(P.line); ctx.beginPath(); ctx.moveTo(pw, 8); ctx.lineTo(pw, h - 8); ctx.stroke(); }
    };
    const r = CS.row(el);
    const sl = CS.slider(r, { label: "frame", min: 0, max: T - 1, value: f }, (v) => { lp.stop(); f = v; upd(); });
    const r2 = CS.row(el);
    let acc = 0;
    const lp = CS.loop(el, (dt) => { acc += dt; if (acc > 0.3) { acc = 0; f++; sl.set(f); upd(); } return f < T - 1; });
    CS.button(r2, t("▶ 재생", "▶ Play"), () => { if (f >= T - 1) f = 0; acc = 0; lp.start(); });
    const ro = CS.readout(r2);
    function upd() {
      const c = Math.hypot(cen[f][0] - cen[0][0], cen[f][1] - cen[0][1]);
      let mx = 0, sl19 = 0; const sS = C.sFeat("slide");
      for (let j = 0; j < M; j += STEP) { const [x0, y0] = C.pos(j / M, 0), [x1, y1] = C.pos(j / M, f); mx = Math.max(mx, Math.hypot(x1 - x0, y1 - y0)); }
      { const [x0, y0] = C.pos(sS, 0), [x1, y1] = C.pos(sS, f); sl19 = Math.hypot(x1 - x0, y1 - y0); }
      ro.textContent = t(`frame 0 → ${f}: 중심 ${c.toFixed(1)} px 이동 · 경계 점 최대 ${mx.toFixed(1)} px · 위쪽 slide 점 ${sl19.toFixed(1)} px (모양은 그대로)`,
        `frame 0 → ${f}: centroid moved ${c.toFixed(1)} px · edge points up to ${mx.toFixed(1)} px · top slide point ${sl19.toFixed(1)} px (shape unchanged)`);
      st.redraw();
    }
    upd();
  });

  /* ---------- hard: 어려운 이유 세 가지 / three difficulties ---------- */
  CS.reg("hard", (el) => {
    let tab = "tex", f = 8;
    const PS = 11, HALF = 5;
    // 정규화 상관 (zero-mean, unit-norm patch) / normalised correlation
    function patch(A, cx, cy) { const v = []; for (let dy = -HALF; dy <= HALF; dy++) for (let dx = -HALF; dx <= HALF; dx++) v.push(A[(cy + dy) * C.W + cx + dx]); const m = v.reduce((a, b) => a + b, 0) / v.length; const z = v.map((q) => q - m); const n = Math.hypot(...z) || 1; return z.map((q) => q / n); }
    const ncc = (a, b) => a.reduce((s, q, i) => s + q * b[i], 0);
    // 위쪽 경계 위 세 곳 (경계 바로 위의 pixel) / three spots on the top edge
    const spots = (k) => [-1.67, -1.57, -1.47].map((phi) => { const [x, y] = C.pt(phi, k); return [Math.round(x), Math.round(y)]; });
    // 물질 구간 길이 (36구간) / material band lengths (36 bands)
    const NB = 36;
    function bands(k) { const out = []; for (let b = 0; b < NB; b++) { let L = 0, [px, py] = C.pos(b / NB, k); for (let q = 1; q <= 12; q++) { const [x, y] = C.pos((b + q / 12) / NB, k); L += Math.hypot(x - px, y - py); px = x; py = y; } out.push(L); } return out; }
    const B0 = bands(0);
    const st = CS.stage(el, { aspect: (w) => (tab === "tex" ? (w < 560 ? 1.32 : 0.55) : (w < 560 ? 0.95 : 0.62)), max: 860 });
    st.draw = (ctx, w, h) => {
      const P = C.pal();
      if (tab === "tex") {
        const A = C.image(f), wide = w >= 560, iw = wide ? w * 0.56 : w, ih = wide ? h : h * 0.58;
        const box = [66, 30, 134, 64], V = C.fit(iw, ih, box, 4);
        const bmp = CS.grayBitmap(A, C.W, C.H);
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, iw, ih); ctx.clip(); CS.blit(ctx, bmp, V.X(0), V.Y(0), V.s * C.W, V.s * C.H, false); ctx.restore();
        const sp = spots(f), names = ["A", "B", "C"], pv = sp.map(([x, y]) => patch(A, x, y));
        const PC = ["#ffd54a", "#4ade80", "#f472b6"];
        sp.forEach(([x, y], i) => { ctx.strokeStyle = PC[i]; ctx.lineWidth = 2; ctx.strokeRect(V.X(x - HALF), V.Y(y - HALF), PS * V.s, PS * V.s);
          CS.label(ctx, names[i], V.X(x), i === 1 ? V.Y(y + HALF + 1) + 15 : V.Y(y - HALF) - 6, { align: "center", size: 14, weight: 700, color: "#fff", haloColor: "#000" }); });
        // 확대한 patch 세 개 / three enlarged patches
        const ox = wide ? iw + 16 : 0, oy = wide ? 0 : ih + 10, aw = wide ? w - iw - 16 : w, ah = wide ? h : h - ih - 10;
        const cs = Math.min((aw - 24) / 3, ah - 56), gap = (aw - 3 * cs) / 4;
        sp.forEach(([x, y], i) => {
          const px = ox + gap + i * (cs + gap), py = oy + 22;
          const pb = CS.bitmap(PS, PS, (q) => { const v = A[(y - HALF + ((q / PS) | 0)) * C.W + x - HALF + (q % PS)]; return [v, v, v]; });
          CS.blit(ctx, pb, px, py, cs, cs, false); ctx.strokeStyle = PC[i]; ctx.lineWidth = 3; ctx.strokeRect(px, py, cs, cs);
          CS.label(ctx, names[i], px + cs / 2, py - 6, { align: "center", size: 14, weight: 700 });
        });
        const ty = oy + 22 + cs + 22;
        CS.label(ctx, `similarity A–B ${ncc(pv[0], pv[1]).toFixed(2)} · B–C ${ncc(pv[1], pv[2]).toFixed(2)} · A–C ${ncc(pv[0], pv[2]).toFixed(2)}`, ox + aw / 2, ty, { align: "center", size: 13.5, weight: 700 });
        CS.label(ctx, t("경계를 따라 5 px씩 떨어진 세 점이 거의 같아 보인다", "Three edge points 5 px apart look almost the same"), ox + aw / 2, ty + 20, { align: "center", size: 13, weight: 500, color: C.rgba(P.sub) });
        return;
      }
      if (tab === "stretch") {
        const V = C.fit(w * (w < 560 ? 1 : 0.62), h, C.BOX, 10), Bk = bands(f);
        C.pathPoly(ctx, C.poly(0), V); ctx.setLineDash([4, 4]); ctx.strokeStyle = C.rgba(P.muted); ctx.lineWidth = 1.2; ctx.stroke(); ctx.setLineDash([]);
        for (let b = 0; b < NB; b++) {
          ctx.beginPath(); for (let q = 0; q <= 12; q++) { const [x, y] = C.pos((b + q / 12) / NB, f); if (q) ctx.lineTo(V.X(x), V.Y(y)); else ctx.moveTo(V.X(x), V.Y(y)); }
          const r = Bk[b] / B0[b]; ctx.strokeStyle = C.rgba(b % 2 ? P.acc : P.ink, b % 2 ? 1 : 0.55); ctx.lineWidth = 7; ctx.stroke();
          if (w >= 560 || b % 2 === 0) { const [x, y] = C.pos((b + 0.5) / NB, f), [nx, ny] = C.normalAt(C.theta((b + 0.5) / NB, f), f);
            if (Math.abs(r - 1) > 0.12) CS.label(ctx, "×" + r.toFixed(1), V.X(x + nx * 13), V.Y(y + ny * 13) + 4, { align: "center", size: 11.5, weight: 700, color: C.rgba(r > 1 ? P.pro : P.ret) }); }
        }
        if (w >= 560) {
          const ox = w * 0.64, Bk2 = Bk.map((L, b) => L / B0[b]); const mx = Math.max(...Bk2), mn = Math.min(...Bk2);
          CS.label(ctx, t("frame 0 대비 구간 길이", "Band length vs frame 0"), ox, 30, { size: 14, weight: 700 });
          CS.label(ctx, t(`가장 늘어난 구간 ×${mx.toFixed(2)}`, `most stretched ×${mx.toFixed(2)}`), ox, 58, { size: 13.5, color: C.rgba(P.pro) });
          CS.label(ctx, t(`가장 줄어든 구간 ×${mn.toFixed(2)}`, `most shrunk ×${mn.toFixed(2)}`), ox, 80, { size: 13.5, color: C.rgba(P.ret) });
          CS.label(ctx, t("같은 물질 구간이 frame마다", "The same stretch of material"), ox, 112, { size: 13, weight: 500, color: C.rgba(P.sub) });
          CS.label(ctx, t("길이가 바뀐다 → 국소 feature도", "changes length every frame →"), ox, 130, { size: 13, weight: 500, color: C.rgba(P.sub) });
          CS.label(ctx, t("늘었다 줄었다 한다", "local features stretch and shrink"), ox, 148, { size: 13, weight: 500, color: C.rgba(P.sub) });
        }
        CS.label(ctx, `frame ${f}`, 10, 20, { size: 14, weight: 700 });
        return;
      }
      // tab === "amb": 위쪽 구간 / the top stretch
      const box = [58, 30, 150, 74], V = C.fit(w, h, box, 12), sS = C.sFeat("slide");
      C.pathPoly(ctx, C.poly(0), V); ctx.strokeStyle = C.rgba(P.muted); ctx.lineWidth = 7; ctx.stroke();
      C.pathPoly(ctx, C.poly(f), V); ctx.strokeStyle = C.rgba(P.acc); ctx.lineWidth = 2.5; ctx.stroke();
      for (let q = -4; q <= 4; q++) {
        const s = sS + q * 0.018, [x0, y0] = C.pos(s, 0), [x1, y1] = C.pos(s, f);
        dot(ctx, V.X(x0), V.Y(y0), 6, "rgba(0,0,0,0)", C.rgba(P.ink));
        ctx.strokeStyle = C.rgba(P.acc); ctx.lineWidth = 2.5; if (Math.hypot(x1 - x0, y1 - y0) > 0.6) CS.arrow(ctx, V.X(x0), V.Y(y0) - 12, V.X(x1), V.Y(y1) - 12, 7);
        dot(ctx, V.X(x1), V.Y(y1), 5, C.rgba(P.acc), C.rgba(P.card));
      }
      const yL = h - 14;
      CS.label(ctx, t("굵은 회색 = frame 0의 경계 · 보라 = frame " + f + "의 경계 (위쪽은 겹친다)", "thick grey = edge at frame 0 · purple = edge at frame " + f + " (they overlap at the top)"), w / 2, yL - 20, { align: "center", size: 12.5, weight: 600, color: C.rgba(P.sub) });
      CS.label(ctx, t("○ frame 0의 물질 점 → ● 지금 위치 (toy 정답)", "○ material points at frame 0 → ● where they are now (toy truth)"), w / 2, yL, { align: "center", size: 12.5, weight: 600, color: C.rgba(P.sub) });
    };
    const r = CS.row(el);
    CS.buttons(r, [["tex", t("① 약한 texture", "① Weak texture")], ["stretch", t("② 늘고 줄기", "② Stretch and shrink")], ["amb", t("③ 같은 점은 어디?", "③ Which point is 'the same'?")]], (k) => { tab = k; upd(); }, tab);
    const r2 = CS.row(el);
    const sl = CS.slider(r2, { label: "frame", min: 0, max: T - 1, value: f }, (v) => { lp.stop(); f = v; upd(); });
    let acc = 0;
    const lp = CS.loop(el, (dt) => { acc += dt; if (acc > 0.3) { acc = 0; f++; sl.set(f); upd(); } return f < T - 1; });
    CS.button(r2, t("▶ 재생", "▶ Play"), () => { if (f >= T - 1) f = 0; acc = 0; lp.start(); });
    const ro = CS.readout(el); ro.style.display = "block"; ro.style.marginTop = "6px";
    function upd() {
      if (tab === "amb") {
        const sS = C.sFeat("slide"), [x0, y0] = C.pos(sS, 0), [x1, y1] = C.pos(sS, f), j = Math.round(sS * M);
        let outl = 0; const me = C.mech(M); for (let k = 0; k < f; k++) outl += me.vn[k * M + j];
        ro.textContent = t(`frame 0 → ${f}: 이 자리 경계는 normal 방향으로 ${Math.abs(outl).toFixed(2)} px 움직였다 (모양 그대로). 물질 점은 옆으로 ${Math.hypot(x1 - x0, y1 - y0).toFixed(1)} px 갔다. 경계 모양만 보고는 둘을 가를 수 없다.`,
          `frame 0 → ${f}: the edge here moved ${Math.abs(outl).toFixed(2)} px along the normal (same shape). The material points moved ${Math.hypot(x1 - x0, y1 - y0).toFixed(1)} px sideways. The outline alone cannot tell the two apart.`);
      } else if (tab === "stretch") {
        const Bk = bands(f).map((L, b) => L / B0[b]);
        ro.textContent = t(`frame ${f}: 구간 길이 비율 ×${Math.min(...Bk).toFixed(2)} ~ ×${Math.max(...Bk).toFixed(2)} (frame 0 = ×1). 점선 = frame 0의 경계.`, `frame ${f}: band length ratio ×${Math.min(...Bk).toFixed(2)} to ×${Math.max(...Bk).toFixed(2)} (frame 0 = ×1). Dashed = edge at frame 0.`);
      } else ro.textContent = t(`frame ${f}의 합성 영상 (위쪽 경계 확대)`, `synthetic image of frame ${f} (top edge, zoomed)`);
      st.redraw();
    }
    upd();
  });
})();
