/* Contour tracking 2 · Mechanical model 그림 / figures
   normal: normal 직선으로 다음 경계에 matching, levelset: signed distance를 섞어 연속 이동 다시 만들기,
   map: marker를 이어서 옮긴 속도 지도, slide: 옆으로 미끄러지는 경계를 놓치는 모습
   normal: matching along the normal line, levelset: rebuilding continuous motion by blending signed distances,
   map: velocity map from chained markers, slide: how a sideways-sliding edge is missed */
"use strict";
(() => {
  const { t } = CS, C = CTR, T = C.T;
  function dot(ctx, x, y, r, fill, ring, lw = 1.5) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (ring) { ctx.lineWidth = lw; ctx.strokeStyle = ring; ctx.stroke(); } }
  const dashed = (ctx, P, V, col, lw = 1.6) => { C.pathPoly(ctx, P, V); ctx.setLineDash([5, 4]); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke(); ctx.setLineDash([]); };
  const sgn = (v) => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(2);

  /* ---------- normal: 한 frame 쌍 / one frame pair ---------- */
  CS.reg("normal", (el) => {
    const NM = 48;
    let f = 5, sel = 0, data = null;
    function compute() {
      const Q = C.resample(C.poly(f), NM), P1 = C.poly(f + 1);
      data = Array.from({ length: NM }, (_, i) => { const x = Q[2 * i], y = Q[2 * i + 1], [nx, ny] = C.normalAt(C.phiOf(x, y), f), h = C.lineHit(P1, x, y, nx, ny); return { x, y, nx, ny, h }; });
    }
    const st = CS.stage(el, { aspect: (w) => (w < 600 ? 1.55 : 0.6), max: 900 });
    let Vm = null;
    st.draw = (ctx, w, h) => {
      const P = C.pal(), wide = w >= 600, mw = wide ? w * 0.6 : w, mh = wide ? h : h * 0.6;
      const V = Vm = C.fit(mw, mh, C.BOX, 8);
      const scene = (V, lw) => {
        dashed(ctx, C.poly(f + 1), V, C.rgba(P.muted), lw);
        C.pathPoly(ctx, C.poly(f), V); ctx.strokeStyle = C.rgba(P.acc); ctx.lineWidth = 2.2 * lw; ctx.stroke();
        data.forEach((d, i) => {
          const L = 7; ctx.strokeStyle = C.rgba(P.muted, 0.8); ctx.lineWidth = lw;
          ctx.beginPath(); ctx.moveTo(V.X(d.x - d.nx * L), V.Y(d.y - d.ny * L)); ctx.lineTo(V.X(d.x + d.nx * L), V.Y(d.y + d.ny * L)); ctx.stroke();
          const col = C.rgba(C.divRGB(d.h.lam / 3, P, P.muted));
          ctx.strokeStyle = col; ctx.lineWidth = 2.4 * lw; ctx.beginPath(); ctx.moveTo(V.X(d.x), V.Y(d.y)); ctx.lineTo(V.X(d.h.x), V.Y(d.h.y)); ctx.stroke();
          dot(ctx, V.X(d.x), V.Y(d.y), 3.2 * Math.sqrt(lw), C.rgba(P.acc), C.rgba(P.card));
          dot(ctx, V.X(d.h.x), V.Y(d.h.y), 2.4 * Math.sqrt(lw), col, null);
        });
      };
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, mw, mh); ctx.clip(); scene(V, 1);
      const d = data[sel]; dot(ctx, V.X(d.x), V.Y(d.y), 10, null, C.rgba(P.ink), 2.2); ctx.restore();
      CS.label(ctx, `frame ${f} → ${f + 1}`, 10, 20, { size: 14, weight: 700 });
      // 확대 / zoom
      const zx = wide ? mw + 12 : 0, zy = wide ? 30 : mh + 30, zw = wide ? w - mw - 12 : w, zh = wide ? h - 70 : h - mh - 70, R = 7;
      CS.label(ctx, t("고른 점 확대", "Chosen point, zoomed"), zx + zw / 2, zy - 10, { size: 13.5, weight: 700, align: "center" });
      const Z = C.fit(zw, zh, [d.x - R, d.y - R, d.x + R, d.y + R], 4), Zs = { s: Z.s, X: (x) => zx + Z.X(x), Y: (y) => zy + Z.Y(y) };
      ctx.save(); ctx.beginPath(); ctx.rect(zx, zy, zw, zh); ctx.clip(); ctx.fillStyle = C.rgba(P.mid, 0.6); ctx.fillRect(zx, zy, zw, zh);
      dashed(ctx, C.poly(f + 1), Zs, C.rgba(P.muted), 2.5);
      C.pathPoly(ctx, C.poly(f), Zs); ctx.strokeStyle = C.rgba(P.acc); ctx.lineWidth = 3.5; ctx.stroke();
      ctx.strokeStyle = C.rgba(P.sub); ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(Zs.X(d.x - d.nx * 20), Zs.Y(d.y - d.ny * 20)); ctx.lineTo(Zs.X(d.x + d.nx * 20), Zs.Y(d.y + d.ny * 20)); ctx.stroke(); ctx.setLineDash([]);
      const col = C.rgba(C.divRGB(d.h.lam / 3, P, P.muted));
      ctx.strokeStyle = col; ctx.lineWidth = 3.5; if (Math.abs(d.h.lam) > 0.15) CS.arrow(ctx, Zs.X(d.x), Zs.Y(d.y), Zs.X(d.h.x), Zs.Y(d.h.y), 10);
      dot(ctx, Zs.X(d.x), Zs.Y(d.y), 7, C.rgba(P.acc), C.rgba(P.card), 2); dot(ctx, Zs.X(d.h.x), Zs.Y(d.h.y), 6, col, C.rgba(P.card), 2);
      ctx.restore(); ctx.strokeStyle = C.rgba(P.line); ctx.lineWidth = 1; ctx.strokeRect(zx + 0.5, zy + 0.5, zw - 1, zh - 1);
      CS.label(ctx, `v = ${sgn(d.h.lam)} px/frame`, zx + zw / 2, zy + zh + 22, { size: 15, weight: 700, align: "center", color: col });
      CS.label(ctx, d.h.lam > 0.15 ? "protrusion" : d.h.lam < -0.15 ? "retraction" : t("거의 0", "about 0"), zx + zw / 2, zy + zh + 40, { size: 13, weight: 600, align: "center", color: C.rgba(P.sub) });
    };
    st.canvas.addEventListener("pointerdown", (ev) => {
      if (!Vm) return; const [px, py] = Vm.inv(...st.pos(ev)); let bi = -1, bd = 300;
      data.forEach((d, i) => { const q = (d.x - px) ** 2 + (d.y - py) ** 2; if (q < bd) { bd = q; bi = i; } });
      if (bi >= 0) { sel = bi; upd(); }
    });
    const r = CS.row(el);
    const sl = CS.slider(r, { label: "frame t", min: 0, max: T - 2, value: f }, (v) => { lp.stop(); f = v; compute(); upd(); });
    const r2 = CS.row(el);
    let acc = 0;
    const lp = CS.loop(el, (dt) => { acc += dt; if (acc > 0.5) { acc = 0; f++; sl.set(f); compute(); upd(); } return f < T - 2; });
    CS.button(r2, t("▶ frame 넘기기", "▶ Step through frames"), () => { if (f >= T - 2) { f = 0; compute(); } acc = 0; lp.start(); });
    const ro = CS.readout(r2);
    function upd() {
      const v = data.map((d) => d.h.lam);
      ro.textContent = t(`가장 큰 protrusion ${sgn(Math.max(...v))} · 가장 큰 retraction ${sgn(Math.min(...v))} px/frame`, `largest protrusion ${sgn(Math.max(...v))} · largest retraction ${sgn(Math.min(...v))} px/frame`);
      st.redraw();
    }
    compute(); sel = data.reduce((bi, d, i) => (d.h.lam > data[bi].h.lam ? i : bi), 0); upd();
  });

  /* ---------- levelset: signed distance 섞기 / blending signed distances ---------- */
  CS.reg("levelset", (el) => {
    const NM = 40, NS = 20;
    let k = 8, a = 1, res = null;
    function compute() {
      const A = C.sdf(0), B = C.sdf(k), { G, cell } = A;
      const phi = (al, x, y) => (1 - al) * C.sampleF(A.F, G, cell, x, y) + al * C.sampleF(B.F, G, cell, x, y);
      const grad = (al, x, y) => { const h = 0.8; const gx = (phi(al, x + h, y) - phi(al, x - h, y)) / (2 * h), gy = (phi(al, x, y + h) - phi(al, x, y - h)) / (2 * h), L = Math.hypot(gx, gy) || 1; return [gx / L, gy / L, L]; };
      const Q = C.resample(C.poly(0), NM), Pk = C.poly(k);
      const paths = [], jumps = [];
      for (let i = 0; i < NM; i++) {
        let x = Q[2 * i], y = Q[2 * i + 1]; const path = [x, y];
        const [n0x, n0y] = C.normalAt(C.phiOf(x, y), 0), hj = C.lineHit(Pk, x, y, n0x, n0y); jumps.push(hj ? [hj.x, hj.y] : [x, y]);
        for (let s = 0; s < NS; s++) {
          const a0 = s / NS, a1 = (s + 1) / NS, [nx, ny] = grad(a0, x, y);
          let lam = 0;   // Newton: phi(a1, x + λn) = 0 을 n 방향으로 / along n
          for (let it = 0; it < 4; it++) { const px = x + lam * nx, py = y + lam * ny, v = phi(a1, px, py), [gx, gy, L] = grad(a1, px, py), dd = (gx * nx + gy * ny) * L; if (Math.abs(dd) < 1e-6) break; lam -= v / dd; }
          x += lam * nx; y += lam * ny; path.push(x, y);
        }
        paths.push(path);
      }
      res = { A, B, G, cell, paths, jumps, phi };
    }
    const st = CS.stage(el, { aspect: 0.9, max: 640 });
    st.draw = (ctx, w, h) => {
      const P = C.pal(), V = C.fit(w, h, C.BOX, 8), { A, B, G, cell, paths, jumps } = res;
      // 섞인 지도와 높이 선 / blended map and level lines
      const F = new Float32Array(G * G); for (let i = 0; i < G * G; i++) F[i] = (1 - a) * A.F[i] + a * B.F[i];
      const seg = (L, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); for (let i = 0; i < L.length; i += 4) { ctx.moveTo(V.X(L[i]), V.Y(L[i + 1])); ctx.lineTo(V.X(L[i + 2]), V.Y(L[i + 3])); } ctx.stroke(); };
      for (const lev of [-20, -15, -10, -5, 5, 10, 15, 20]) seg(C.zeroLines(F, G, cell, lev), C.rgba(lev < 0 ? P.acc : P.muted, 0.35), 1);
      dashed(ctx, C.poly(0), V, C.rgba(P.muted), 1.4);
      dashed(ctx, C.poly(k), V, C.rgba(P.ink, 0.6), 1.4);
      seg(C.zeroLines(F, G, cell, 0), C.rgba(P.acc), 2.6);
      const sNow = Math.round(a * NS);
      paths.forEach((p, i) => {
        ctx.strokeStyle = C.rgba(P.ink, 0.85); ctx.lineWidth = 1.8; ctx.beginPath();
        for (let s = 0; s <= sNow; s++) { const x = V.X(p[2 * s]), y = V.Y(p[2 * s + 1]); if (s) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.stroke();
        dot(ctx, V.X(p[2 * sNow]), V.Y(p[2 * sNow + 1]), 3.4, C.rgba(P.ink), C.rgba(P.card));
        if (sNow === NS) { const [jx, jy] = jumps[i]; dot(ctx, V.X(jx), V.Y(jy), 5.5, null, C.rgba(P.pro), 2);
          if (Math.hypot(jx - p[2 * NS], jy - p[2 * NS + 1]) > 0.8) { ctx.strokeStyle = C.rgba(P.bad); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(V.X(jx), V.Y(jy)); ctx.lineTo(V.X(p[2 * NS]), V.Y(p[2 * NS + 1])); ctx.stroke(); } }
      });
      CS.label(ctx, `frame 0 → ${k}  ·  ${Math.round(a * 100)}%`, 10, 20, { size: 14, weight: 700 });
    };
    const lg = CS.el("div", "legend", `<span><i style="background:var(--ctr)"></i>${t("섞인 지도의 높이 0 선 (그 순간 경계)", "zero line of the blended map (edge at that moment)")}</span><span><i style="background:var(--ink)"></i>${t("작은 normal 걸음의 길", "path of small normal steps")}</span><span><i style="background:transparent;border:2px solid var(--warn)"></i>${t("한 번에 뛴 곳", "one-jump landing")}</span><span><i style="background:var(--bad)"></i>${t("둘의 차이", "gap between the two")}</span>`);
    el.appendChild(lg);
    const r = CS.row(el);
    CS.slider(r, { label: t("frame 간격", "frame gap"), min: 1, max: T - 1, value: k }, (v) => { lp.stop(); k = v; a = 1; compute(); upd(); });
    const r2 = CS.row(el);
    const lp = CS.loop(el, (dt) => { a = Math.min(1, a + dt / 3); upd(); return a < 1; });
    CS.button(r2, t("▶ 사이를 채우기", "▶ Fill in between"), () => { a = 0; lp.start(); });
    const ro = CS.readout(r2);
    function upd() {
      const d = res.paths.map((p, i) => Math.hypot(res.jumps[i][0] - p[2 * NS], res.jumps[i][1] - p[2 * NS + 1]));
      ro.textContent = t(`한 번에 뛰기 vs 20걸음: 평균 ${(d.reduce((x, y) => x + y, 0) / d.length).toFixed(2)} px, 최대 ${Math.max(...d).toFixed(1)} px 차이`, `one jump vs 20 steps: mean ${(d.reduce((x, y) => x + y, 0) / d.length).toFixed(2)} px, max ${Math.max(...d).toFixed(1)} px apart`);
      st.redraw();
    }
    compute(); upd();
  });

  /* ---------- map: 이어서 옮긴 marker의 속도 지도 / velocity map of chained markers ---------- */
  CS.reg("map", (el) => {
    const M = 120, STEP = 3, ME = C.mech(M), VT = C.velTrue(M);
    let mae = 0; for (let i = 0; i < ME.vn.length; i++) mae += Math.abs(ME.vn[i] - VT.vn[i]); mae /= ME.vn.length;
    const g = CS.el("div", "grid2"); el.appendChild(g);
    const a = CS.el("div"), b = CS.el("div"); g.appendChild(a); g.appendChild(b);
    const sa = CS.stage(a, { aspect: 0.92, max: 520 }), sb = CS.stage(b, { aspect: 0.92, max: 520 });
    let f = T - 1, src = "mech", row = null, rect = null;
    const XY = (k, j) => [ME.X[2 * (k * M + j)], ME.X[2 * (k * M + j) + 1]];
    sa.draw = (ctx, w, h) => {
      const P = C.pal(), V = C.fit(w, h, C.BOX, 10);
      C.pathPoly(ctx, C.poly(f), V); ctx.fillStyle = C.rgba(P.accw, 0.8); ctx.fill(); ctx.strokeStyle = C.rgba(P.acc); ctx.lineWidth = 2.5; ctx.stroke();
      for (let j = 0; j < M; j += STEP) {
        let net = 0; for (let q = 0; q < f; q++) net += ME.vn[q * M + j];
        const col = C.rgba(C.divRGB(net / 14, P, P.muted));
        ctx.strokeStyle = col; ctx.lineWidth = 2.2; ctx.beginPath(); for (let q = 0; q <= f; q++) { const [x, y] = XY(q, j); if (q) ctx.lineTo(V.X(x), V.Y(y)); else ctx.moveTo(V.X(x), V.Y(y)); } ctx.stroke();
        const [x, y] = XY(f, j); dot(ctx, V.X(x), V.Y(y), 3.6, col, C.rgba(P.card));
      }
      const [x0, y0] = XY(f, 0); ctx.fillStyle = C.rgba(P.ink); ctx.fillRect(V.X(x0) - 4.5, V.Y(y0) - 4.5, 9, 9);
      if (row != null) { const [x, y] = XY(f, row); dot(ctx, V.X(x), V.Y(y), 9, null, C.rgba(P.ink), 2.5); }
      CS.label(ctx, `frame ${f}`, 10, 20, { size: 14, weight: 700 });
    };
    sb.draw = (ctx, w, h) => { rect = C.drawMap(ctx, w, h, src === "mech" ? ME.vn : VT.vn, M, { col: Math.min(f, T - 2), row }); };
    sb.canvas.addEventListener("pointerdown", (ev) => {
      if (!rect) return; const [x, y] = sb.pos(ev);
      if (x < rect.x || x > rect.x + rect.w || y < rect.y || y > rect.y + rect.h) return;
      lp.stop(); f = CS.clamp(Math.floor((x - rect.x) / rect.w * (T - 1)), 0, T - 2); row = CS.clamp(Math.round(((y - rect.y) / rect.h * M - 0.5) / STEP) * STEP, 0, M - STEP); sl.set(f); upd();
    });
    const r1 = CS.row(el);
    const sl = CS.slider(r1, { label: "frame", min: 0, max: T - 1, value: f }, (v) => { lp.stop(); f = v; upd(); });
    const r2 = CS.row(el);
    let acc = 0;
    const lp = CS.loop(el, (dt) => { acc += dt; if (acc > 0.3) { acc = 0; f++; sl.set(f); upd(); } return f < T - 1; });
    CS.button(r2, t("▶ 재생", "▶ Play"), () => { if (f >= T - 1) f = 0; acc = 0; lp.start(); });
    CS.buttons(r2, [["mech", t("Mechanical model 지도", "Mechanical-model map")], ["true", t("toy 정답의 normal component", "Normal part of toy truth")]], (k) => { src = k; upd(); }, src);
    const ro = CS.readout(el); ro.style.display = "block"; ro.style.marginTop = "6px";
    function upd() { ro.textContent = t(`두 지도의 차이: 칸 평균 ${mae.toFixed(3)} px/frame (경계 모양만 쓰는 이 계산이 normal component는 잘 잡는다)`, `difference between the two maps: ${mae.toFixed(3)} px/frame per cell on average (from outlines alone, the normal part comes out right)`); sa.redraw(); sb.redraw(); }
    upd();
  });

  /* ---------- slide: 옆으로 미끄러지는 경계 / the sliding edge ---------- */
  CS.reg("slide", (el) => {
    const M = 120, ME = C.mech(M), sS = C.sFeat("slide"), rows = [];
    for (let q = -4; q <= 4; q++) rows.push(Math.round(sS * M) + 2 * q);
    let f = T - 1;
    const st = CS.stage(el, { aspect: (w) => (w < 560 ? 0.62 : 0.42), max: 900 });
    st.draw = (ctx, w, h) => {
      const P = C.pal(), V = C.fit(w, h, [58, 34, 148, 74], 10);
      C.pathPoly(ctx, C.poly(0), V); ctx.strokeStyle = C.rgba(P.muted, 0.6); ctx.lineWidth = 8; ctx.stroke();
      C.pathPoly(ctx, C.poly(f), V); ctx.strokeStyle = C.rgba(P.acc); ctx.lineWidth = 2.5; ctx.stroke();
      rows.forEach((j) => {
        const s = j / M;
        // toy 정답 길 / toy-truth path
        ctx.strokeStyle = C.rgba(P.acc); ctx.lineWidth = 2.5; ctx.beginPath();
        for (let k = 0; k <= f; k++) { const [x, y] = C.pos(s, k); if (k) ctx.lineTo(V.X(x), V.Y(y) - 14); else ctx.moveTo(V.X(x), V.Y(y) - 14); } ctx.stroke();
        const [x1, y1] = C.pos(s, f); dot(ctx, V.X(x1), V.Y(y1) - 14, 6, C.rgba(P.acc), C.rgba(P.card));
        // mechanical marker / mechanical marker
        const mx = ME.X[2 * (f * M + j)], my = ME.X[2 * (f * M + j) + 1];
        dot(ctx, V.X(mx), V.Y(my) + 14, 6, C.rgba(P.card), C.rgba(P.ink), 2.2);
        const [x0, y0] = C.pos(s, 0); ctx.strokeStyle = C.rgba(P.line); ctx.lineWidth = 1; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(V.X(x0), V.Y(y0) - 22); ctx.lineTo(V.X(x0), V.Y(y0) + 22); ctx.stroke(); ctx.setLineDash([]);
      });
      CS.label(ctx, `frame ${f}`, w - 10, 20, { size: 14, weight: 700, align: "right" });
    };
    el.appendChild(CS.el("div", "legend", `<span><i style="background:var(--ctr);border-radius:50%"></i>${t("toy 정답 물질 점 (선 위로 띄워 그림)", "toy-truth material points (drawn above the line)")}</span><span><i style="background:transparent;border:2px solid var(--ink);border-radius:50%"></i>${t("normal 정의 marker (선 아래로 띄워 그림)", "normal-definition markers (drawn below the line)")}</span><span><i style="background:var(--muted)"></i>${t("굵은 회색 = frame 0 경계", "thick grey = edge at frame 0")}</span>`));
    const r = CS.row(el);
    const sl = CS.slider(r, { label: "frame", min: 0, max: T - 1, value: f }, (v) => { lp.stop(); f = v; upd(); });
    const r2 = CS.row(el);
    let acc = 0;
    const lp = CS.loop(el, (dt) => { acc += dt; if (acc > 0.3) { acc = 0; f++; sl.set(f); upd(); } return f < T - 1; });
    CS.button(r2, t("▶ 재생", "▶ Play"), () => { if (f >= T - 1) f = 0; acc = 0; lp.start(); });
    const ro = CS.readout(r2);
    function upd() {
      const j = rows[4], [x0, y0] = C.pos(j / M, 0), [x1, y1] = C.pos(j / M, f);
      const mx = ME.X[2 * (f * M + j)] - ME.X[2 * j], my = ME.X[2 * (f * M + j) + 1] - ME.X[2 * j + 1];
      let vmax = 0; for (const q of rows) for (let k = 0; k < Math.max(1, f); k++) vmax = Math.max(vmax, Math.abs(ME.vn[k * M + q]));
      ro.textContent = t(`frame 0 → ${f}: toy 정답 ${Math.hypot(x1 - x0, y1 - y0).toFixed(1)} px 이동 · normal marker ${Math.hypot(mx, my).toFixed(2)} px · 이 구간 속도 지도 최대 |v| ${vmax.toFixed(2)} px/frame`,
        `frame 0 → ${f}: toy truth moved ${Math.hypot(x1 - x0, y1 - y0).toFixed(1)} px · normal marker ${Math.hypot(mx, my).toFixed(2)} px · velocity-map max |v| here ${vmax.toFixed(2)} px/frame`);
      st.redraw();
    }
    upd();
  });
})();
