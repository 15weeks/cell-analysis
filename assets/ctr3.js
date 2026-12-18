/* Contour tracking 3 · DL contour tracking (Jang 2023) 그림 / figures
   pipe: 점 → cross attention → offset → snap, cycle: 갔다가 돌아오기 (toy offset), angle: toy 정답 이동과 normal 사이 각도,
   saca: SA 거리 vs CA 거리, bars: 논문 Table 1, 3, 4 숫자
   pipe: points → cross attention → offset → snap, cycle: there and back (toy offsets), angle: toy-truth motion vs the normal,
   saca: SA distance vs CA distance, bars: numbers from the paper's Tables 1, 3, 4 */
"use strict";
(() => {
  const { t } = CS, C = CTR, T = C.T, N = 160;
  function dot(ctx, x, y, r, fill, ring, lw = 1.5) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (ring) { ctx.lineWidth = lw; ctx.strokeStyle = ring; ctx.stroke(); } }
  function diamond(ctx, x, y, r, fill, ring) { ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); if (ring) { ctx.strokeStyle = ring; ctx.lineWidth = 1.5; ctx.stroke(); } }
  const dashed = (ctx, P, V, col, lw = 1.6) => { C.pathPoly(ctx, P, V); ctx.setLineDash([5, 4]); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke(); ctx.setLineDash([]); };
  const pt = (Q, i) => [Q[2 * i], Q[2 * i + 1]];
  // 경계 위 점 p의 toy 정답 이동 (frame a → b) / toy-truth motion of an outline point p from frame a to b
  const truthMove = (x, y, a, b) => { const s = C.sOf(C.phiOf(x, y), a), [x1, y1] = C.pos(s, b); return [x1 - x, y1 - y]; };
  const pts = {}; const pts160 = (k) => pts[k] || (pts[k] = C.resample(C.poly(k), N));

  /* ---------- pipe: 4단계 / four steps ---------- */
  CS.reg("pipe", (el) => {
    const f = 0, NT = 24, A = C.resample(C.poly(f), NT), B = C.resample(C.poly(f + 1), NT), B160 = pts160(f + 1);
    const rnd = C.mulberry32(77), jit = Array.from({ length: NT * NT }, () => rnd());
    let q = 0, step = 4, layout = null;
    // attention 무게 (그림용): toy 정답 짝에 가까운 token일수록 크게 / attention weights (illustration): larger near the toy-truth partner
    function weights(i) {
      const [x, y] = pt(A, i), [dx, dy] = truthMove(x, y, f, f + 1), tx = x + dx, ty = y + dy;
      const w = Array.from({ length: NT }, (_, j) => { const [bx, by] = pt(B, j), d = Math.hypot(bx - tx, by - ty); return Math.exp(-(d * d) / (2 * 15 * 15)) + 0.06 * jit[i * NT + j]; });
      const s = w.reduce((a, b) => a + b, 0); return w.map((v) => v / s);
    }
    // toy offset (정답 + 작은 noise) / toy offset (truth + small noise)
    const off = Array.from({ length: NT }, (_, i) => { const [x, y] = pt(A, i), [dx, dy] = truthMove(x, y, f, f + 1); return [dx + 0.6 * C.gaussRnd(rnd), dy + 0.6 * C.gaussRnd(rnd)]; });
    const st = CS.stage(el, { aspect: (w) => (w < 560 ? 1.25 : 0.62), max: 900 });
    st.draw = (ctx, w, h) => {
      const P = C.pal(), topH = Math.min(170, h * 0.4), gx = (j) => 20 + (w - 40) * j / (NT - 1), y1 = 34, y2 = topH - 18;
      // token 줄 / token rows
      CS.label(ctx, t(`경계 t (frame ${f})의 점`, `points of outline t (frame ${f})`), 14, 16, { size: 12.5, weight: 700, color: C.rgba(P.acc) });
      CS.label(ctx, t(`경계 t+1 (frame ${f + 1})의 점`, `points of outline t+1 (frame ${f + 1})`), 14, topH + 2, { size: 12.5, weight: 700, color: C.rgba(P.sub) });
      const w8 = weights(q), wm = Math.max(...w8);
      if (step >= 2) w8.forEach((v, j) => { ctx.strokeStyle = C.rgba(P.acc, 0.12 + 0.88 * v / wm); ctx.lineWidth = 0.6 + 6 * v / wm; ctx.beginPath(); ctx.moveTo(gx(q), y1 + 6); ctx.lineTo(gx(j), y2 - 6); ctx.stroke(); });
      for (let j = 0; j < NT; j++) {
        dot(ctx, gx(j), y1, j === q ? 7.5 : 5, C.rgba(P.acc, j === q ? 1 : 0.55), j === q ? C.rgba(P.ink) : null, 2);
        dot(ctx, gx(j), y2, step >= 2 ? 3 + 6 * w8[j] / wm : 5, C.rgba(P.muted), null);
      }
      if (step >= 2) CS.label(ctx, "cross attention", w - 14, (y1 + y2) / 2 + 4, { size: 12.5, weight: 700, align: "right", color: C.rgba(P.acc) });
      // 영상 좌표 / image coordinates
      const [px, py] = pt(A, q), R = 15, ar = w >= 560 ? 2.2 : 1.2, oy = topH + 12, V0 = C.fit(w, h - oy, [px - R * ar, py - R, px + R * ar, py + R], 6), V = { s: V0.s, X: V0.X, Y: (y) => oy + V0.Y(y) };
      ctx.save(); ctx.beginPath(); ctx.rect(0, oy, w, h - oy); ctx.clip();
      ctx.fillStyle = C.rgba(P.mid, 0.5); ctx.fillRect(0, oy, w, h - oy);
      dashed(ctx, C.poly(f + 1), V, C.rgba(P.sub), 2);
      C.pathPoly(ctx, C.poly(f), V); ctx.strokeStyle = C.rgba(P.acc); ctx.lineWidth = 3; ctx.stroke();
      for (let j = 0; j < NT; j++) { const [bx, by] = pt(B, j); dot(ctx, V.X(bx), V.Y(by), step >= 2 ? 3 + 5 * w8[j] / wm : 4, C.rgba(P.muted, 0.85), null); const [ax, ay] = pt(A, j); dot(ctx, V.X(ax), V.Y(ay), j === q ? 7 : 4, C.rgba(P.acc), C.rgba(P.card)); }
      if (step >= 3) {
        const [ox, oy2] = off[q], ex = px + ox, ey = py + oy2;
        ctx.strokeStyle = C.rgba(P.pro); ctx.lineWidth = 3; CS.arrow(ctx, V.X(px), V.Y(py), V.X(ex), V.Y(ey), 10); diamond(ctx, V.X(ex), V.Y(ey), 7, C.rgba(P.pro), C.rgba(P.card));
        CS.label(ctx, "offset", (V.X(px) + V.X(ex)) / 2, Math.max(V.Y(py), V.Y(ey)) + 24, { size: 13, weight: 700, align: "center", color: C.rgba(P.pro) });
        if (step >= 4) {
          const k = C.nearestIdx(B160, ex, ey), [sx, sy] = pt(B160, k);
          ctx.strokeStyle = C.rgba(P.ok); ctx.lineWidth = 2; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(V.X(ex), V.Y(ey)); ctx.lineTo(V.X(sx), V.Y(sy)); ctx.stroke(); ctx.setLineDash([]);
          dot(ctx, V.X(sx), V.Y(sy), 7, C.rgba(P.ok), C.rgba(P.card), 2);
          CS.label(ctx, t("가장 가까운 점", "nearest point"), V.X(sx) + 14, V.Y(sy) - 12, { size: 12.5, weight: 700, color: C.rgba(P.ok) });
        }
      }
      ctx.restore();
      ctx.strokeStyle = C.rgba(P.line); ctx.strokeRect(0.5, oy + 0.5, w - 1, h - oy - 1);
      layout = { gx, y1, oy, V };
    };
    st.canvas.addEventListener("pointerdown", (ev) => {
      if (!layout) return; const [x, y] = st.pos(ev);
      if (y < layout.y1 + 16) { let bj = 0, bd = Infinity; for (let j = 0; j < NT; j++) { const d = Math.abs(layout.gx(j) - x); if (d < bd) { bd = d; bj = j; } } q = bj; upd(); }
    });
    q = off.reduce((bi, o, i) => (Math.hypot(...o) > Math.hypot(...off[bi]) ? i : bi), 0);
    const r = CS.row(el);
    const bs = CS.buttons(r, [[1, t("① 점", "① Points")], [2, t("② cross attention", "② Cross attention")], [3, "③ offset"], [4, t("④ 가장 가까운 점", "④ Nearest point")]], (k) => { lp.stop(); step = k; upd(); }, step);
    const r2 = CS.row(el);
    let acc = 0;
    const lp = CS.loop(el, (dt) => { acc += dt; if (acc > 1.1) { acc = 0; step++; bs.set(step); upd(); } return step < 4; });
    CS.button(r2, t("▶ 단계대로", "▶ Step by step"), () => { step = 1; bs.set(1); acc = 0; upd(); lp.start(); });
    CS.button(r2, t("다른 점 고르기", "Pick another point"), () => { q = (q + 5) % NT; upd(); }, true);
    const ro = CS.readout(r2);
    function upd() { ro.textContent = t(`점 ${q + 1} / ${NT} · 위 줄의 점을 눌러도 된다`, `point ${q + 1} / ${NT} · or tap a dot in the top row`); st.redraw(); }
    upd();
  });

  /* ---------- cycle: 갔다가 돌아오기 / there and back ---------- */
  CS.reg("cycle", (el) => {
    const NQ = 80, rnd = C.mulberry32(31), nz = Array.from({ length: NQ * 4 }, () => C.gaussRnd(rnd));
    let f = 2, sig = 0.8, mode = "noise", res = null;
    const K = 4;
    function compute() {
      const A = pts160(f), B = pts160(f + 1), out = [];
      for (let qi = 0; qi < NQ; qi++) {
        const i = Math.round(qi * N / NQ) % N, [x, y] = pt(A, i), [dx, dy] = truthMove(x, y, f, f + 1);
        const tx = x + dx, ty = y + dy;
        let fx = x + dx, fy = y + dy;
        if (mode === "noise") { fx += sig * nz[4 * qi]; fy += sig * nz[4 * qi + 1]; }
        let j = C.nearestIdx(B, fx, fy); if (mode === "shift") j = (j + K) % N;
        const [qx, qy] = pt(B, j), [bx, by] = truthMove(qx, qy, f + 1, f);
        let gx = qx + bx, gy = qy + by; if (mode === "noise") { gx += sig * nz[4 * qi + 2]; gy += sig * nz[4 * qi + 3]; }
        let k = C.nearestIdx(A, gx, gy); if (mode === "shift") k = (k - K + N) % N;
        const [rx, ry] = pt(A, k);
        out.push({ x, y, fx, fy, qx, qy, gx, gy, rx, ry, cyc: Math.hypot(rx - x, ry - y), err: Math.hypot(qx - tx, qy - ty) });
      }
      res = out;
    }
    const st = CS.stage(el, { aspect: (w) => (w < 560 ? 1.5 : 0.6), max: 900 });
    st.draw = (ctx, w, h) => {
      const P = C.pal(), wide = w >= 560, vw = wide ? w * 0.58 : w, vh = wide ? h : h * 0.7, V = C.fit(vw, vh, [126, 58, 186, 142], 8);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, vw, vh); ctx.clip();
      dashed(ctx, C.poly(f + 1), V, C.rgba(P.sub), 1.8);
      C.pathPoly(ctx, C.poly(f), V); ctx.strokeStyle = C.rgba(P.acc, 0.6); ctx.lineWidth = 2.5; ctx.stroke();
      res.forEach((d) => {
        ctx.strokeStyle = C.rgba(P.acc); ctx.lineWidth = 2; if (Math.hypot(d.qx - d.x, d.qy - d.y) * V.s > 4) CS.arrow(ctx, V.X(d.x), V.Y(d.y), V.X(d.qx), V.Y(d.qy), 6);
        ctx.strokeStyle = C.rgba(P.sub); ctx.lineWidth = 1.6; if (Math.hypot(d.rx - d.qx, d.ry - d.qy) * V.s > 4) CS.arrow(ctx, V.X(d.qx), V.Y(d.qy), V.X(d.rx), V.Y(d.ry), 6);
        if (d.cyc > 0.3) { ctx.strokeStyle = C.rgba(P.bad); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(V.X(d.x), V.Y(d.y)); ctx.lineTo(V.X(d.rx), V.Y(d.ry)); ctx.stroke(); }
        dot(ctx, V.X(d.x), V.Y(d.y), 3.6, C.rgba(P.acc), C.rgba(P.card));
      });
      ctx.restore();
      CS.label(ctx, `frame ${f} → ${f + 1} → ${f}`, 10, 20, { size: 14, weight: 700 });
      CS.label(ctx, t("protrusion 쪽 확대", "zoomed on the protrusion"), 10, 38, { size: 12.5, weight: 500, color: C.rgba(P.sub) });
      // 평균 두 개를 막대로 / the two means as bars
      const m = (k) => res.reduce((a, d) => a + d[k], 0) / res.length, px0 = wide ? vw + 16 : 12, pw = (wide ? w - vw - 16 : w - 24), py0 = wide ? h * 0.3 : vh + 18, mx = 10;
      [[t("평균 cycle error", "mean cycle error"), m("cyc"), P.bad], [t("toy 정답과의 평균 오차", "mean error vs toy truth"), m("err"), P.sub]].forEach(([name, v, col], i) => {
        const y = py0 + i * 62, bw = Math.max(2, (pw - 60) * Math.min(v, mx) / mx);
        CS.label(ctx, name, px0, y, { size: 13.5, weight: 700 });
        ctx.fillStyle = C.rgba(P.mid); ctx.fillRect(px0, y + 8, pw - 60, 22); CS.label(ctx, mx + " px", px0 + pw - 60, y + 44, { size: 11, weight: 500, align: "right", color: C.rgba(P.muted), halo: false });
        ctx.fillStyle = C.rgba(col); ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(px0, y + 8, bw, 22, [0, 4, 4, 0]); else ctx.rect(px0, y + 8, bw, 22); ctx.fill();
        CS.label(ctx, v.toFixed(2) + " px", px0 + bw + 6, y + 24, { size: 13.5, weight: 700, halo: false });
      });
    };
    el.appendChild(CS.el("div", "legend", `<span><i style="background:var(--ctr)"></i>forward t → t+1</span><span><i style="background:var(--sub)"></i>backward t+1 → t</span><span><i style="background:var(--bad)"></i>cycle error</span><span><i style="background:transparent;border:2px dashed var(--sub)"></i>${t("경계 t+1", "outline t+1")}</span>`));
    const r = CS.row(el);
    CS.buttons(r, [["noise", t("toy 정답 + noise", "Toy truth + noise")], ["shift", t("같이 옆으로 4칸 밀기", "Shift 4 points sideways both ways")]], (k) => { mode = k; compute(); upd(); }, mode);
    const r2 = CS.row(el);
    const sn = CS.slider(r2, { label: "noise σ", min: 0, max: 3, step: 0.1, value: sig, fmt: (v) => v.toFixed(1) + " px" }, (v) => { sig = v; compute(); upd(); });
    CS.slider(r2, { label: "frame t", min: 0, max: T - 2, value: f }, (v) => { f = v; compute(); upd(); });
    const ro = CS.readout(el); ro.style.display = "block"; ro.style.marginTop = "6px";
    function upd() {
      sn.input.disabled = mode !== "noise";
      const m = (k) => res.reduce((a, d) => a + d[k], 0) / res.length;
      ro.textContent = t(`평균 cycle error ${m("cyc").toFixed(2)} px · toy 정답과의 평균 오차 ${m("err").toFixed(2)} px (점 ${res.length}개)`, `mean cycle error ${m("cyc").toFixed(2)} px · mean error vs toy truth ${m("err").toFixed(2)} px (${res.length} points)`);
      st.redraw();
    }
    compute(); upd();
  });

  /* ---------- angle: toy 정답 이동 vs normal / toy-truth motion vs the normal ---------- */
  CS.reg("angle", (el) => {
    const M = 120, STEP = 3, VT = C.velTrue(M);
    let f = 6, sel = Math.round(C.sFeat("slide") * M / STEP) * STEP, Vm = null;
    const ang = (j) => { const vn = VT.vn[f * M + j], vt = VT.vt[f * M + j], m = Math.hypot(vn, vt); return m < 0.2 ? null : Math.atan2(Math.abs(vt), Math.abs(vn)) * 180 / Math.PI; };
    const st = CS.stage(el, { aspect: (w) => (w < 560 ? 1.6 : 0.56), max: 900 });
    st.draw = (ctx, w, h) => {
      const P = C.pal(), wide = w >= 560, mw = wide ? w * 0.55 : w, mh = wide ? h : h * 0.56, V = Vm = C.fit(mw, mh, C.BOX, 8);
      C.pathPoly(ctx, C.poly(f), V); ctx.fillStyle = C.rgba(P.accw, 0.6); ctx.fill(); ctx.strokeStyle = C.rgba(P.muted); ctx.lineWidth = 2; ctx.stroke();
      for (let j = 0; j < M; j += STEP) {
        const [x, y] = C.pos(j / M, f), a = ang(j);
        if (a == null) dot(ctx, V.X(x), V.Y(y), 4, C.rgba(P.card), C.rgba(P.muted)); else dot(ctx, V.X(x), V.Y(y), 5, C.rgba(C.mix(P.mid, P.acc, 0.15 + 0.85 * a / 90)), C.rgba(P.card));
      }
      { const [x, y] = C.pos(sel / M, f); dot(ctx, V.X(x), V.Y(y), 10, null, C.rgba(P.ink), 2.2); }
      // 색 막대 / colour bar
      const bw = Math.min(180, mw - 40), bx = (mw - bw) / 2, by = mh - 22;
      for (let k = 0; k < bw; k++) { ctx.fillStyle = C.rgba(C.mix(P.mid, P.acc, 0.15 + 0.85 * k / bw)); ctx.fillRect(bx + k, by, 1.2, 8); }
      CS.label(ctx, "0°", bx - 4, by + 8, { size: 11.5, align: "right", color: C.rgba(P.sub), halo: false });
      CS.label(ctx, "90°", bx + bw + 4, by + 8, { size: 11.5, color: C.rgba(P.sub), halo: false });
      CS.label(ctx, `frame ${f} → ${f + 1}`, 10, 20, { size: 14, weight: 700 });
      // 각도 그림 / angle picture
      const zx = wide ? mw + 10 : 0, zy = wide ? 0 : mh + 6, zw = wide ? w - mw - 10 : w, zh = wide ? h : h - mh - 6;
      ctx.fillStyle = C.rgba(P.mid, 0.5); ctx.fillRect(zx, zy, zw, zh);
      const th = C.theta(sel / M, f), [nx, ny] = C.normalAt(th, f), [tx, ty] = [-ny, nx], vn = VT.vn[f * M + sel], vt = VT.vt[f * M + sel], m = Math.hypot(vn, vt);
      const cx = zx + zw / 2, cy = zy + zh / 2 + 6, L = Math.min(zw, zh) * 0.36;
      // 경계 방향 (tangent) / edge direction (tangent)
      ctx.strokeStyle = C.rgba(P.muted); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx - tx * L * 1.2, cy - ty * L * 1.2); ctx.lineTo(cx + tx * L * 1.2, cy + ty * L * 1.2); ctx.stroke();
      ctx.strokeStyle = C.rgba(P.sub); ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(cx - nx * L * 1.1, cy - ny * L * 1.1); ctx.lineTo(cx + nx * L * 1.1, cy + ny * L * 1.1); ctx.stroke(); ctx.setLineDash([]);
      CS.label(ctx, "normal", CS.clamp(cx + nx * L * 1.1, zx + 30, zx + zw - 30), cy + ny * L * 1.1 + (ny > 0 ? 16 : -6), { size: 12.5, weight: 700, align: "center", color: C.rgba(P.sub) });
      CS.label(ctx, t("경계", "edge"), CS.clamp(cx + tx * L * 1.2, zx + 24, zx + zw - 24), cy + ty * L * 1.2 + 16, { size: 12.5, weight: 700, align: "center", color: C.rgba(P.muted) });
      if (m >= 0.2) {
        const dx = (vn * nx + vt * tx) / m, dy = (vn * ny + vt * ty) / m, a = Math.atan2(Math.abs(vt), Math.abs(vn)) * 180 / Math.PI;
        const sgn = vn >= 0 ? 1 : -1, a0 = Math.atan2(sgn * ny, sgn * nx), a1 = Math.atan2(dy, dx);
        let da = a1 - a0; da -= 2 * Math.PI * Math.round(da / (2 * Math.PI));
        ctx.strokeStyle = C.rgba(P.acc); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, L * 0.45, a0, a0 + da, da < 0); ctx.stroke();
        ctx.strokeStyle = C.rgba(P.pro); ctx.lineWidth = 3.5; CS.arrow(ctx, cx, cy, cx + dx * L, cy + dy * L, 11);
        CS.label(ctx, t("진짜 이동", "true motion"), CS.clamp(cx + dx * L, zx + 46, zx + zw - 46), cy + dy * L + (dy > 0 ? 22 : -12), { size: 12.5, weight: 700, align: "center", color: C.rgba(P.pro) });
        CS.label(ctx, `θ = ${a.toFixed(0)}°`, zx + zw / 2, zy + 24, { size: 16, weight: 700, align: "center", color: C.rgba(P.acc) });
        CS.label(ctx, t(`normal component ${vn.toFixed(2)} · 경계 방향 component ${vt.toFixed(2)} px`, `normal part ${vn.toFixed(2)} · along-edge part ${vt.toFixed(2)} px`), zx + zw / 2, zy + zh - 12, { size: 12.5, weight: 600, align: "center", color: C.rgba(P.sub) });
      } else CS.label(ctx, t("이 점은 거의 안 움직인다", "this point barely moves"), zx + zw / 2, zy + 24, { size: 14, weight: 700, align: "center", color: C.rgba(P.sub) });
      dot(ctx, cx, cy, 5, C.rgba(P.ink), null);
    };
    st.canvas.addEventListener("pointerdown", (ev) => {
      if (!Vm) return; const [px, py] = Vm.inv(...st.pos(ev)); let bj = -1, bd = 250;
      for (let j = 0; j < M; j += STEP) { const [x, y] = C.pos(j / M, f), d = (x - px) ** 2 + (y - py) ** 2; if (d < bd) { bd = d; bj = j; } }
      if (bj >= 0) { sel = bj; st.redraw(); }
    });
    const r = CS.row(el);
    CS.button(r, t("protrusion 점", "Protrusion point"), () => { sel = Math.round(C.sFeat("pro") * M / STEP) * STEP; st.redraw(); }, true);
    CS.button(r, t("slide 점", "Slide point"), () => { sel = Math.round(C.sFeat("slide") * M / STEP) * STEP; st.redraw(); }, true);
    CS.button(r, t("retraction 점", "Retraction point"), () => { sel = Math.round(C.sFeat("ret") * M / STEP) * STEP; if (f < 4) { f = 8; sl.set(f); } st.redraw(); }, true);
    const r2 = CS.row(el);
    const sl = CS.slider(r2, { label: "frame t", min: 0, max: T - 2, value: f }, (v) => { f = v; st.redraw(); });
    st.redraw();
  });

  /* ---------- saca: 두 가지 거리 / two distances ---------- */
  CS.reg("saca", (el) => {
    const f = T - 1, NP = 400, Q = C.resample(C.poly(f), NP), Lc = C.cumLen(Q), tot = Lc[NP];
    // 정답 점 = protrusion 위쪽 밑동, 예측 기본값 = 아래쪽 밑동 / true point at the upper base of the protrusion, default prediction at the lower base
    const idxAt = (phi) => { let bi = 0, bd = Infinity; for (let i = 0; i < NP; i++) { const d = Math.abs(C.wrapPi(C.phiOf(Q[2 * i], Q[2 * i + 1]) - phi)); if (d < bd) { bd = d; bi = i; } } return bi; };
    const g = idxAt(C.FEAT.pro - 0.42), g2 = idxAt(C.FEAT.pro + 0.42);
    let off = g2 - g;
    const st = CS.stage(el, { aspect: (w) => (w < 560 ? 1.05 : 0.62), max: 900 });
    st.draw = (ctx, w, h) => {
      const P = C.pal(), V = C.fit(w, h - 48, [118, 54, 188, 146], 10);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h - 48); ctx.clip();
      C.pathPoly(ctx, Q, V); ctx.strokeStyle = C.rgba(P.muted); ctx.lineWidth = 2; ctx.stroke();
      const p = (g + off + NP) % NP, [gx, gy] = pt(Q, g), [px, py] = pt(Q, p);
      // 경계를 따라 / along the outline
      const stepDir = off >= 0 ? 1 : -1; ctx.strokeStyle = C.rgba(P.acc); ctx.lineWidth = 6; ctx.lineCap = "round"; ctx.beginPath();
      for (let k = 0; k <= Math.abs(off); k++) { const i = (g + stepDir * k + NP) % NP; if (k) ctx.lineTo(V.X(Q[2 * i]), V.Y(Q[2 * i + 1])); else ctx.moveTo(V.X(Q[2 * i]), V.Y(Q[2 * i + 1])); } ctx.stroke(); ctx.lineCap = "butt";
      ctx.strokeStyle = C.rgba(P.pro); ctx.lineWidth = 2.5; ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.moveTo(V.X(gx), V.Y(gy)); ctx.lineTo(V.X(px), V.Y(py)); ctx.stroke(); ctx.setLineDash([]);
      // τ 원 (200 px 영상에서 4, 8, 12 px) / τ circles (4, 8, 12 px on the 200 px image)
      [[0.02, 4], [0.04, 8], [0.06, 12]].forEach(([tau, r]) => { ctx.strokeStyle = C.rgba(P.sub, 0.55); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(V.X(gx), V.Y(gy), r * V.s, 0, 7); ctx.stroke(); CS.label(ctx, "τ " + tau.toFixed(2).slice(1), V.X(gx) - r * V.s - 3, V.Y(gy) + 4, { size: 11, weight: 600, align: "right", color: C.rgba(P.sub) }); });
      diamond(ctx, V.X(gx), V.Y(gy), 8, C.rgba(P.ink), C.rgba(P.card));
      dot(ctx, V.X(px), V.Y(py), 7, C.rgba(P.acc), C.rgba(P.card), 2);
      ctx.restore();
      const de = Math.hypot(px - gx, py - gy), da = Math.abs(off) * tot / NP;
      CS.label(ctx, t(`영상 속 직선 거리 ${de.toFixed(1)} px = 영상 크기의 ${(de / C.W).toFixed(3)}`, `straight image distance ${de.toFixed(1)} px = ${(de / C.W).toFixed(3)} of the image size`), 10, h - 28, { size: 13.5, weight: 700, color: C.rgba(P.pro) });
      CS.label(ctx, t(`경계를 따라 ${da.toFixed(1)} px (경계 점 ${NP}개 중 ${Math.abs(off)}칸)`, `along the outline ${da.toFixed(1)} px (${Math.abs(off)} of ${NP} outline points)`), 10, h - 8, { size: 13.5, weight: 700, color: C.rgba(P.acc) });
    };
    const r = CS.row(el);
    CS.slider(r, { label: t("예측 점 위치", "predicted point"), min: -30, max: 90, value: off, fmt: (v) => (v > 0 ? "+" : "") + v }, (v) => { off = v; upd(); });
    const ro = CS.readout(el); ro.style.display = "block"; ro.style.marginTop = "6px";
    function upd() {
      const p = (g + off + NP) % NP, de = Math.hypot(Q[2 * p] - Q[2 * g], Q[2 * p + 1] - Q[2 * g + 1]) / C.W;
      ro.textContent = [0.02, 0.04, 0.06].map((tau) => `SA${tau.toFixed(2).slice(1)} ${de < tau ? "✓" : "✗"}`).join(" · ") + t(" (이 점 하나에서)", " (for this one point)");
      st.redraw();
    }
    upd();
  });

  /* ---------- bars: 논문 숫자 / paper numbers ---------- */
  CS.reg("bars", (el) => {
    const TABLES = {
      t1: { title: t("Table 1 · loss ablation (SA.02)", "Table 1 · loss ablation (SA.02)"), series: ["SA.02"], rows: [
        [t("cycle + normal (논문 방법)", "cycle + normal (the paper's)"), [0.729], true],
        [t("normal만", "normal only"), [0.640]],
        [t("cycle만", "cycle only"), [0.632]],
        [t("supervised (mechanical pseudo-label)", "supervised (mechanical pseudo-labels)"), [0.549]],
        [t("mechanical-linear loss를 더함", "adding a mechanical-linear loss"), [0.426]],
        ["photometric", [0.198]]] },
      t3: { title: t("Table 3 · phase contrast", "Table 3 · phase contrast"), series: ["SA.02", "CA.01"], rows: [
        [t("Jang 2023 (논문 방법)", "Jang 2023 (the paper's)"), [0.729, 0.762], true], ["Mechanical", [0.683, 0.722]], ["PoST", [0.629, 0.693]], ["UFlow", [0.585, 0.632]]] },
      t4: { title: t("Table 4 · confocal", "Table 4 · confocal"), series: ["SA.02", "CA.01"], rows: [
        [t("Jang 2023 (논문 방법)", "Jang 2023 (the paper's)"), [0.632, 0.555], true], ["Mechanical", [0.603, 0.517]]] },
    };
    let key = "t1";
    const mctx = document.createElement("canvas").getContext("2d");
    // 이름 줄바꿈과 줄 높이 / wrapped names and row heights
    function layout(w) {
      const tb = TABLES[key], ns = tb.series.length, lw = Math.min(w * 0.42, 250), bh = 22;
      let y = 34; const rows = tb.rows.map(([name, vals, ours]) => {
        mctx.font = `${ours ? 700 : 500} 13px ${CS.css("--sans")}`;
        const lines = []; let cur = "";
        name.split(" ").forEach((wd) => { const tryS = cur ? cur + " " + wd : wd; if (mctx.measureText(tryS).width > lw - 4 && cur) { lines.push(cur); cur = wd; } else cur = tryS; }); lines.push(cur);
        const rowH = Math.max(ns * (bh + 4), lines.length * 15 + 4), r = { name, vals, ours, lines, y, rowH }; y += rowH + 12; return r;
      });
      return { tb, ns, lw, bh, rows, H: y + 14 };
    }
    const st = CS.stage(el, { aspect: (w) => layout(w).H / w, max: 900 });
    st.draw = (ctx, w, h) => {
      const P = C.pal(), L = layout(w), { tb, ns, lw, bh } = L, x0 = lw + 10, x1 = w - 48, top = 34;
      CS.label(ctx, tb.title, 4, 18, { size: 14, weight: 700 });
      for (let v = 0; v <= 1.0001; v += 0.2) { const x = x0 + (x1 - x0) * v; ctx.strokeStyle = C.rgba(P.line); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, top - 4); ctx.lineTo(x, h - 20); ctx.stroke(); CS.label(ctx, v.toFixed(1), x, h - 6, { size: 11, weight: 500, align: "center", color: C.rgba(P.muted), halo: false }); }
      L.rows.forEach(({ lines, vals, ours, y, rowH }) => {
        ctx.save(); ctx.font = `${ours ? 700 : 500} 13px ${CS.css("--sans")}`; ctx.fillStyle = C.rgba(P.ink); ctx.textAlign = "right"; ctx.textBaseline = "middle";
        lines.forEach((ln, i) => ctx.fillText(ln, lw, y + rowH / 2 + (i - (lines.length - 1) / 2) * 15));
        ctx.restore();
        const y0 = y + (rowH - ns * (bh + 4)) / 2;
        vals.forEach((v, si) => {
          const by = y0 + si * (bh + 4), bx1 = x0 + (x1 - x0) * v, col = si === 0 ? (ours ? P.acc : P.sub) : (ours ? C.mix(P.acc, P.card, 0.45) : P.muted);
          ctx.fillStyle = C.rgba(col); ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x0, by, bx1 - x0, bh, [0, 4, 4, 0]); else ctx.rect(x0, by, bx1 - x0, bh); ctx.fill();
          CS.label(ctx, v.toFixed(3), bx1 + 4, by + bh / 2 + 4.5, { size: 12.5, weight: ours ? 700 : 600, color: C.rgba(P.ink), halo: false });
          if (ns > 1) CS.label(ctx, tb.series[si], x0 + 5, by + bh / 2 + 4.5, { size: 11, weight: 700, color: "#fff", halo: false });
        });
      });
    };
    const r = CS.row(el);
    CS.buttons(r, [["t1", t("Table 1 · loss", "Table 1 · losses")], ["t3", "Table 3 · phase contrast"], ["t4", "Table 4 · confocal"]], (k) => { key = k; st.redraw(); }, key);
    st.redraw();
  });
})();
