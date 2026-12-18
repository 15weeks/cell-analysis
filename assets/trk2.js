/* Cell tracking 2 · u-track 그림 / figures
   cost: frame 쌍의 cost matrix (연결 · 끝남 · 시작 · 보조 칸)와 Hungarian으로 푼 최적 LAP
   greedy: 가까이 지나가는 두 셀에서 greedy nearest neighbour vs LAP
   gaps: 2단계 LAP (gap closing, merging, splitting)으로 track 조각 잇기
   cost: the cost matrix of a frame pair (link, end, start, auxiliary blocks) and its optimal LAP solved with the Hungarian algorithm
   greedy: greedy nearest neighbour vs LAP where two cells pass close
   gaps: the second LAP (gap closing, merging, splitting) joining track segments */
"use strict";
(() => {
  const { t } = CS, D = TRK;
  const LET = "abcdefghijklmnop";
  const MAXD = 12;

  // 두 frame 겹쳐 그리기: frame t = 채운 동그라미 + 숫자, frame t+1 = 빈 네모 + 글자, 연결 = 화살표
  // two frames overlaid: frame t = filled circles + numbers, frame t+1 = hollow squares + letters, links = arrows
  function overlay(ctx, v, A, B, o = {}) {
    const sub = CS.css("--sub"), acc = CS.css("--acc"), ok = CS.css("--ok"), bad = CS.css("--bad");
    ctx.fillStyle = CS.css("--wash"); ctx.fillRect(v.ox, v.oy, v.w, v.h);
    ctx.strokeStyle = CS.css("--line"); ctx.lineWidth = 1; ctx.strokeRect(v.ox + 0.5, v.oy + 0.5, v.w - 1, v.h - 1);
    const big = v.s > 3, rr = big ? 6 : 4.5, fs = big ? 14 : 12;
    (o.truth || []).forEach(([i, j]) => { ctx.save(); ctx.setLineDash([3, 4]); D.arrow(ctx, v.X(A[i].x), v.Y(A[i].y), v.X(B[j].x), v.Y(B[j].y), CS.css("--muted"), 1.5, 6); ctx.restore(); });
    (o.links || []).forEach(([i, j, c]) => {
      const col = o.judge ? (D.linkOK(A[i], B[j]) ? ok : bad) : (c || acc);
      D.arrow(ctx, v.X(A[i].x), v.Y(A[i].y), v.X(B[j].x), v.Y(B[j].y), col, big ? 3 : 2.4, 8);
    });
    if (o.probe) { const [i, j] = o.probe; ctx.save(); ctx.setLineDash([5, 4]); D.arrow(ctx, v.X(A[i].x), v.Y(A[i].y), v.X(B[j].x), v.Y(B[j].y), CS.css("--warn"), 2.5, 8); ctx.restore(); }
    A.forEach((d, i) => { if (o.only && !o.only.a.includes(i)) return;
      ctx.fillStyle = sub; ctx.beginPath(); ctx.arc(v.X(d.x), v.Y(d.y), rr, 0, 7); ctx.fill();
      CS.label(ctx, String(i + 1), v.X(d.x) - rr - 2, v.Y(d.y) - rr, { align: "right", size: fs, weight: 800, color: sub });
      if ((o.ends || []).includes(i)) CS.label(ctx, t("끝", "end"), v.X(d.x), v.Y(d.y) + rr + fs, { align: "center", size: fs - 1, weight: 700, color: CS.css("--warn") }); });
    B.forEach((d, j) => { if (o.only && !o.only.b.includes(j)) return;
      ctx.strokeStyle = acc; ctx.lineWidth = 2.2; ctx.strokeRect(v.X(d.x) - rr, v.Y(d.y) - rr, 2 * rr, 2 * rr);
      CS.label(ctx, LET[j], v.X(d.x) + rr + 2, v.Y(d.y) + rr + fs - 3, { size: fs, weight: 800, color: acc });
      if ((o.starts || []).includes(j)) CS.label(ctx, t("시작", "start"), v.X(d.x), v.Y(d.y) - rr - 5, { align: "center", size: fs - 1, weight: 700, color: CS.css("--warn") }); });
  }

  /* ---------- cost: cost matrix와 최적 LAP / the cost matrix and the optimal LAP ---------- */
  CS.reg("cost", (el) => {
    let tt = 7, b = 100, probe = null, res = null;
    const wide = (w) => w >= 700;
    const geo = (w) => {
      const ow = wide(w) ? Math.round(w * 0.44) : w, oh = ow * 0.625;
      const mw = wide(w) ? w - ow - 18 : w, cs = Math.min(34, (mw - 50) / 16);
      const mx = wide(w) ? ow + 18 + 46 : 46, my = wide(w) ? 40 : oh + 18 + 40;
      return { ow, oh, cs, mx, my, h: wide(w) ? Math.max(oh, 40 + 16 * cs + 30) : oh + 18 + 40 + 16 * cs + 30 };
    };
    const st = CS.stage(el, { aspect: (w) => geo(w).h / w, max: 980 });
    const solve = () => { res = D.lap(D.frames[tt], D.frames[tt + 1], { maxD: MAXD, b }); };
    let hit = null;
    st.draw = (ctx, w) => {
      const g = geo(w), A = D.frames[tt], B = D.frames[tt + 1], n = A.length, m = B.length, N = n + m, C = res.C;
      const v = D.view([0, 0, D.W, D.H], [0, 0, g.ow, g.oh]);
      overlay(ctx, v, A, B, { links: res.links, ends: res.ends, starts: res.starts, probe: probe && probe[0] < n && probe[1] < m ? probe : null });
      CS.label(ctx, `frame ${tt} (●) → frame ${tt + 1} (□)`, v.ox + 8, v.oy + 18, { size: 13, weight: 700, color: CS.css("--ink") });
      // matrix
      const acc = CS.css("--acc"), warn = CS.css("--warn"), mut = CS.css("--muted"), ink = CS.css("--ink");
      const cs = g.cs, X0 = g.mx, Y0 = g.my;
      hit = D.grid(ctx, X0, Y0, cs, [...A.map((_, i) => String(i + 1)), ...B.map((_, j) => LET[j])], [...B.map((_, j) => LET[j]), ...A.map((_, i) => String(i + 1))], (i, j) => {
        const c = C[i][j], chosen = res.a[i] === j, o = { text: c >= D.INF ? null : D.fmt(c), bold: chosen, outline: chosen ? ink : null };
        if (c >= D.INF) return o;
        if (i < n && j < m) { o.fill = acc; o.a = 0.18 + 0.72 * (1 - c / (MAXD * MAXD)); o.color = c < 60 ? "#fff" : ink; }
        else if (i >= n && j >= m) { o.fill = mut; o.a = 0.25; }
        else { o.fill = warn; o.a = 0.3; }
        return o;
      }, { rowColor: (i) => (i < n ? CS.css("--sub") : mut), colColor: (j) => (j < m ? acc : mut), minText: 21 });
      // 칸 구분선과 이름 / block lines and names
      ctx.strokeStyle = ink; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(X0 + m * cs, Y0 - 2); ctx.lineTo(X0 + m * cs, Y0 + N * cs + 2); ctx.moveTo(X0 - 2, Y0 + n * cs); ctx.lineTo(X0 + N * cs + 2, Y0 + n * cs); ctx.stroke();
      const fs = cs > 24 ? 12.5 : 11;
      CS.label(ctx, `frame ${tt + 1}`, X0 + m * cs / 2, Y0 - 24, { align: "center", size: fs, weight: 700, color: acc });
      CS.label(ctx, t("끝남 (짝 없음)", "end (no link)"), X0 + m * cs + n * cs / 2, Y0 - 24, { align: "center", size: fs, weight: 700, color: warn });
      ctx.save(); ctx.translate(X0 - 34, Y0 + n * cs / 2); ctx.rotate(-Math.PI / 2); CS.label(ctx, `frame ${tt}`, 0, 0, { align: "center", size: fs, weight: 700, color: CS.css("--sub") }); ctx.restore();
      ctx.save(); ctx.translate(X0 - 34, Y0 + n * cs + m * cs / 2); ctx.rotate(-Math.PI / 2); CS.label(ctx, t("시작 (짝 없음)", "start (no link)"), 0, 0, { align: "center", size: fs, weight: 700, color: warn }); ctx.restore();
      const ly = Y0 + N * cs + 20;
      let lx = X0 - 40;
      [[acc, 0.7, t("연결 = 거리²", "link = distance²")], [warn, 0.3, `b = ${b}`], [mut, 0.25, t("보조", "auxiliary")]].forEach(([c, a, s]) => {
        D.tint(ctx, c, a, lx, ly - 11, 13, 13); CS.label(ctx, s, lx + 18, ly, { size: 12, weight: 600, color: CS.css("--sub"), halo: false }); ctx.font = D.font(12); lx += 18 + ctx.measureText(s).width + 16; });
    };
    st.canvas.addEventListener("click", (ev) => { if (!hit) return; const [px, py] = st.pos(ev), h = hit.hit(px, py); if (!h) return; probe = h; upd(); });
    const r1 = CS.row(el);
    CS.slider(r1, { label: t("frame 쌍", "frame pair"), min: 0, max: D.T - 2, value: tt, fmt: (v) => `${v}→${v + 1}` }, (v) => { tt = v; probe = null; solve(); upd(); });
    const r2 = CS.row(el);
    CS.slider(r2, { label: t("b (짝 없음 cost)", "b ('no link' cost)"), min: 10, max: 300, step: 10, value: b }, (v) => { b = v; solve(); upd(); });
    const ro = CS.el("p", "fig-note trk-read"); el.appendChild(ro);
    function upd() {
      const A = D.frames[tt], B = D.frames[tt + 1], n = A.length, m = B.length;
      let s = t(`연결 ${res.links.length}개 · 끝남 ${res.ends.length}개 · 시작 ${res.starts.length}개 · 고른 칸의 합 ${res.total.toFixed(0)} (Hungarian algorithm이 찾은 최소). `,
        `${res.links.length} links · ${res.ends.length} ends · ${res.starts.length} starts · sum of the chosen cells ${res.total.toFixed(0)} (the minimum, found by the Hungarian algorithm). `);
      if (probe) {
        const [i, j] = probe, c = res.C[i][j];
        if (i < n && j < m) s += c >= D.INF ? t(`칸 ${i + 1}→${LET[j]}: 거리 ${Math.sqrt(D.d2(A[i], B[j])).toFixed(1)} > ${MAXD} → 연결 금지 (∞).`, `Cell ${i + 1}→${LET[j]}: distance ${Math.sqrt(D.d2(A[i], B[j])).toFixed(1)} > ${MAXD} → link not allowed (∞).`)
          : t(`칸 ${i + 1}→${LET[j]}: 거리 ${Math.sqrt(c).toFixed(1)}, cost = 거리² = ${c.toFixed(1)}.`, `Cell ${i + 1}→${LET[j]}: distance ${Math.sqrt(c).toFixed(1)}, cost = distance² = ${c.toFixed(1)}.`);
        else if (i < n) s += t(`행 ${i + 1}의 오른쪽 칸: '${i + 1}은 다음 frame에 짝 없음 (track 끝)'의 cost b. diagonal 밖은 ∞.`, `Right block of row ${i + 1}: cost b of '${i + 1} has no partner in the next frame (track ends)'. Off the diagonal it is ∞.`);
        else if (j < m) s += t(`아래 칸: '${LET[j]}는 앞 frame에 짝 없음 (track 시작)'의 cost b.`, `Bottom block: cost b of '${LET[j]} has no partner in the previous frame (track starts)'.`);
        else s += t("보조 칸: 연결 칸을 뒤집어 놓은 것. 짝을 지은 i, j의 '끝남' 열과 '시작' 행이 여기서 서로 짝을 지어 matrix가 정사각으로 맞아떨어진다.", "Auxiliary block: the link block flipped. The unused 'end' column and 'start' row of a linked pair match each other here, so the square matrix works out.");
      } else s += t("matrix 칸을 눌러 보세요.", "Tap a matrix cell.");
      ro.textContent = s; st.redraw();
    }
    solve(); upd();
  });

  /* ---------- greedy vs LAP ---------- */
  CS.reg("greedy", (el) => {
    const tA = 6, A = D.frames[tA], B = D.frames[tA + 1];
    const i2 = A.indexOf(D.detOf(2, tA)), i3 = A.indexOf(D.detOf(3, tA)), j2 = B.indexOf(D.detOf(2, tA + 1)), j3 = B.indexOf(D.detOf(3, tA + 1));
    const only = { a: [i2, i3], b: [j2, j3] };
    const G = D.greedy(A, B, MAXD).filter(([i, j]) => only.a.includes(i) || only.b.includes(j));
    const L = D.lap(A, B, D.LAP_OPT), LL = L.links.filter(([i]) => only.a.includes(i));
    const c = (i, j) => D.d2(A[i], B[j]);
    // 영화 전체에서 틀린 연결 수 / wrong links over the whole movie
    let wg = 0, wl = 0;
    for (let k = 0; k < D.T - 1; k++) { const P = D.frames[k], Q = D.frames[k + 1];
      wg += D.greedy(P, Q, MAXD).filter(([i, j]) => !D.linkOK(P[i], Q[j])).length; wl += D.lap(P, Q, D.LAP_OPT).links.filter(([i, j]) => !D.linkOK(P[i], Q[j])).length; }
    let step = 0;
    const box = [44, 46, 84, 70];
    const wide = (w) => w >= 640;
    const geo = (w) => { const pw = wide(w) ? (w - 40) * 0.36 : (w - 10) / 2, ph = pw * (box[3] - box[1]) / (box[2] - box[0]); return { pw, ph, h: wide(w) ? ph + 70 : ph + 70 + 150 }; };
    const st = CS.stage(el, { aspect: (w) => geo(w).h / w, max: 980 });
    st.draw = (ctx, w) => {
      const g = geo(w), ok = CS.css("--ok"), bad = CS.css("--bad"), ink = CS.css("--ink"), sub = CS.css("--sub");
      const panels = [[0, t("greedy: 가장 가까운 짝부터", "greedy: closest pair first"), G.slice(0, step)], [g.pw + 10, t("LAP: 전체 합이 가장 작게", "LAP: smallest total"), LL]];
      panels.forEach(([X, title, links], k) => {
        CS.label(ctx, title, X, 15, { size: 13.5, weight: 800, color: ink });
        const v = D.view(box, [X, 24, g.pw, g.ph]);
        overlay(ctx, v, A, B, { links, judge: true, only, truth: k === 0 && step === 0 ? [] : [] });
        // 결과 글 / result line
        let line = "";
        if (k === 0) line = step === 0 ? t("▶를 눌러 한 단계씩", "Press ▶ to step") : step === 1 ? t(`① ${i3 + 1}→${LET[j2]} (${c(i3, j2).toFixed(0)}): 가장 짧아서 먼저 ✗`, `① ${i3 + 1}→${LET[j2]} (${c(i3, j2).toFixed(0)}): shortest, taken first ✗`)
          : t(`② ${i2 + 1}→${LET[j3]} = ${c(i2, j3).toFixed(0)} > ${MAXD * MAXD} 금지 → ${i2 + 1} 끝, ${LET[j3]} 시작`, `② ${i2 + 1}→${LET[j3]} = ${c(i2, j3).toFixed(0)} > ${MAXD * MAXD}, not allowed → ${i2 + 1} ends, ${LET[j3]} starts`);
        else line = t(`${i2 + 1}→${LET[j2]} (${c(i2, j2).toFixed(0)}) + ${i3 + 1}→${LET[j3]} (${c(i3, j3).toFixed(0)}) ✓`, `${i2 + 1}→${LET[j2]} (${c(i2, j2).toFixed(0)}) + ${i3 + 1}→${LET[j3]} (${c(i3, j3).toFixed(0)}) ✓`);
        const s = D.fitSize(ctx, line, g.pw, 13, 700);
        CS.label(ctx, line, X, 24 + g.ph + 20, { size: s, weight: 700, color: k === 0 && step === 1 ? bad : k === 1 ? ok : sub });
        const tot = k === 0 ? (step >= 2 ? t(`합 = ${c(i3, j2).toFixed(0)} + b + b = ${(c(i3, j2) + 200).toFixed(0)}`, `total = ${c(i3, j2).toFixed(0)} + b + b = ${(c(i3, j2) + 200).toFixed(0)}`) : "")
          : t(`합 = ${(c(i2, j2) + c(i3, j3)).toFixed(0)} (더 작다)`, `total = ${(c(i2, j2) + c(i3, j3)).toFixed(0)} (smaller)`);
        if (tot) CS.label(ctx, tot, X, 24 + g.ph + 40, { size: 13, weight: 600, color: sub });
      });
      // 2 × 2 cost 표 / the 2 × 2 cost table
      const tx = wide(w) ? 2 * (g.pw + 10) + 56 : 56, ty = wide(w) ? 52 : g.ph + 70 + 36, cs = wide(w) ? Math.min(56, (w - tx - 10) / 2) : 52;
      CS.label(ctx, t("cost = 거리²", "cost = distance²"), tx - 50, ty - 30, { size: 13, weight: 800, color: ink });
      D.grid(ctx, tx, ty, cs, [String(i2 + 1), String(i3 + 1)], [LET[j2], LET[j3]], (i, j) => {
        const ii = [i2, i3][i], jj = [j2, j3][j], v = c(ii, jj), right = (i === j);
        const pickedG = G.slice(0, step).some(([a, bb]) => a === ii && bb === jj);
        return { text: v > MAXD * MAXD ? `${v.toFixed(0)} ✗` : v.toFixed(0), fill: right ? ok : CS.css("--muted"), a: right ? 0.25 : 0.12, outline: pickedG ? bad : (right ? ok : null), bold: true };
      }, { size: 14 });
      CS.label(ctx, t("초록 = 정답 짝", "green = true pairs"), tx - 50, ty + 2 * cs + 20, { size: 12, weight: 600, color: sub });
    };
    const r = CS.row(el);
    const lp = CS.loop(el, (dt) => { acc += dt; if (acc > 0.9) { acc = 0; step++; st.redraw(); } return step < 2; });
    let acc = 0;
    CS.button(r, t("▶ greedy 한 단계씩", "▶ Step greedy"), () => { step = 0; acc = 0; st.redraw(); lp.start(); });
    CS.button(r, t("처음부터", "Reset"), () => { lp.stop(); step = 0; st.redraw(); }, true);
    const ro = CS.readout(r);
    ro.textContent = t(`영화 전체 (frame 쌍 15개): greedy 틀린 연결 ${wg}개, LAP ${wl}개`, `Whole movie (15 frame pairs): greedy ${wg} wrong link${wg === 1 ? "" : "s"}, LAP ${wl}`);
    st.redraw();
  });

  /* ---------- gaps: 2단계 LAP / the second LAP ---------- */
  // track 조각 끝 · 시작 · 중간 점 사이의 후보와 2단계 LAP (이 예의 cost: gap = 거리² ÷ 건너뛴 frame 수, merge · split = 거리²)
  // candidates between segment ends, starts and middle points, and the second LAP (toy costs: gap = distance² ÷ frames bridged, merge/split = distance²)
  function step2(S, o = { maxD: MAXD, maxGap: 2, b2: 80 }) {
    const lastDet = (s) => s.dets[s.dets.length - 1];
    const rows = S.filter((s) => s.t1 < D.T - 1).map((s) => ({ kind: "end", s, d: lastDet(s) }));
    const cols = S.filter((s) => s.t0 > 0).map((s) => ({ kind: "start", s, d: s.dets[0] }));
    const near = (a, b) => D.d2(a, b) <= o.maxD * o.maxD;
    // merge 대상: 끝난 조각 다음 frame의 다른 조각 중간 점 / merge targets: middle points of other segments in the frame after an end
    rows.filter((r) => r.kind === "end").forEach((r) => S.forEach((s) => { if (s === r.s) return; const p = s.dets.find((d) => d.t === r.d.t + 1);
      if (p && s.t0 <= r.d.t && near(r.d, p) && !cols.some((c) => c.d === p)) cols.push({ kind: "mid", s, d: p }); }));
    // split 출처: 시작한 조각 앞 frame의 다른 조각 중간 점 / split sources: middle points of other segments in the frame before a start
    cols.filter((c) => c.kind === "start").forEach((c) => S.forEach((s) => { if (s === c.s) return; const p = s.dets.find((d) => d.t === c.d.t - 1);
      if (p && s.t1 >= c.d.t && near(p, c.d) && !rows.some((r) => r.d === p)) rows.push({ kind: "mid", s, d: p }); }));
    const nr = rows.length, nc = cols.length, N = nr + nc;
    const core = rows.map((r) => cols.map((c) => {
      if (r.kind === "end" && c.kind === "start") { const dt = c.d.t - r.d.t; return dt >= 1 && dt <= o.maxGap && near(r.d, c.d) ? { type: "gap", cost: D.d2(r.d, c.d) / dt } : null; }
      if (r.kind === "end" && c.kind === "mid") return c.d.t === r.d.t + 1 && near(r.d, c.d) ? { type: "merge", cost: D.d2(r.d, c.d) } : null;
      if (r.kind === "mid" && c.kind === "start") return c.d.t === r.d.t + 1 && near(r.d, c.d) ? { type: "split", cost: D.d2(r.d, c.d) } : null;
      return null;
    }));
    const M = Array.from({ length: N }, () => new Float64Array(N).fill(D.INF));
    let mn = Infinity;
    core.forEach((row, i) => row.forEach((e, j) => { if (e) { M[i][j] = e.cost; mn = Math.min(mn, e.cost); } }));
    for (let i = 0; i < nr; i++) M[i][nc + i] = o.b2;
    for (let j = 0; j < nc; j++) M[nr + j][j] = o.b2;
    core.forEach((row, i) => row.forEach((e, j) => { if (e) M[nr + j][nc + i] = mn; }));
    const a = D.hungarian(M), chosen = [];
    for (let i = 0; i < nr; i++) if (a[i] < nc) chosen.push([i, a[i]]);
    return { rows, cols, core, chosen, b2: o.b2 };
  }

  CS.reg("gaps", (el) => {
    const { S } = D.segments(D.lapAll());
    // 보기 순서: 정답 셀 순서대로 / display order follows the true cells
    const ORD = [1, 7, 8, 2, 3, 9, 6, 4, 5];
    S.sort((p, q) => ORD.indexOf(p.dets[0].ids[0]) - ORD.indexOf(q.dets[0].ids[0]) || p.t0 - q.t0);
    S.forEach((s, k) => { s.name = "S" + (k + 1); });
    const R = step2(S);
    let mode = "res";
    const wide = (w) => w >= 720;
    const geo = (w) => { const bw = wide(w) ? Math.round(w * 0.56) : w, bh = 30 + S.length * 26 + 30, mw = wide(w) ? w - bw - 20 : w, cs = Math.min(54, (mw - 84) / (R.cols.length + 1));
      return { bw, bh, mw, cs, mx: wide(w) ? bw + 20 + 80 : 80, my: wide(w) ? 66 : bh + 26 + 40, h: wide(w) ? Math.max(bh, 66 + (R.rows.length + 1) * cs + 12) : bh + 26 + 40 + (R.rows.length + 1) * cs + 12 }; };
    const st = CS.stage(el, { aspect: (w) => geo(w).h / w, max: 980 });
    const evName = { gap: t("gap 잇기", "gap closing"), merge: t("merge", "merge"), split: t("split", "split") };
    st.draw = (ctx, w) => {
      const g = geo(w), ink = CS.css("--ink"), sub = CS.css("--sub"), mut = CS.css("--muted"), acc = CS.css("--acc"), warn = CS.css("--warn");
      const lab = 34, cw = (g.bw - lab - 12) / D.T, x = (tt) => lab + 8 + (tt + 0.5) * cw, y = (s) => 30 + (S.indexOf(s) + 0.5) * 26;
      CS.label(ctx, t("1단계 뒤의 track 조각 (색 = 정답 셀)", "Track segments after step 1 (colour = true cell)"), 0, 14, { size: 13, weight: 700, color: sub });
      for (let tt = 0; tt < D.T; tt += 5) CS.label(ctx, String(tt), x(tt), g.bh - 8, { align: "center", size: 12, weight: 500, color: mut });
      CS.label(ctx, "frame", lab, g.bh - 8, { align: "right", size: 12, weight: 500, color: mut });
      S.forEach((s) => {
        const yy = y(s);
        CS.label(ctx, s.name, lab, yy + 4.5, { align: "right", size: 12.5, weight: 800, color: ink });
        s.dets.forEach((d) => { const xa = x(d.t) - 0.5 * cw + 1, ww = cw - 2;
          if (d.ids.length > 1) { D.tint(ctx, D.col(d.ids[0]), 1, xa, yy - 7, ww / 2, 14); D.tint(ctx, D.col(d.ids[1]), 1, xa + ww / 2, yy - 7, ww / 2, 14); }
          else D.tint(ctx, D.col(d.ids[0]), 1, xa, yy - 7, ww, 14); });
      });
      // 후보 또는 고른 사건 / candidates or chosen events
      const items = [];
      R.core.forEach((row, i) => row.forEach((e, j) => { if (e) items.push({ i, j, e, on: R.chosen.some(([a, b]) => a === i && b === j) }); }));
      if (mode !== "seg") items.forEach(({ i, j, e, on }) => {
        const r = R.rows[i], c = R.cols[j], x0 = x(r.d.t) + (r.kind === "end" ? 6 : 0), y0 = y(r.s), x1 = x(c.d.t) - (c.kind === "start" ? 6 : 0), y1 = y(c.s);
        const show = mode === "cand" || on, col = mode === "res" ? acc : warn;
        if (!show) return;
        ctx.save(); if (mode === "cand") ctx.setLineDash([5, 4]);
        ctx.strokeStyle = col; ctx.lineWidth = mode === "res" ? 3 : 2; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.bezierCurveTo((x0 + x1) / 2, y0, (x0 + x1) / 2, y1, x1, y1); ctx.stroke(); ctx.restore();
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x1, y1, 4, 0, 7); ctx.fill();
        const txt = mode === "res" ? evName[e.type] : `${evName[e.type]} ${e.cost.toFixed(0)}`;
        CS.label(ctx, txt, Math.max(x0, x1) + 8, (y0 + y1) / 2 + 4, { size: 12, weight: 700, color: col });
      });
      // 2단계 matrix (핵심 칸 + '없음' 열 · 행) / step-2 matrix (core + 'none' column and row)
      if (mode === "seg") { CS.label(ctx, t("← 끊긴 곳: 끝 (frame 15 전)과 시작 (frame 0 뒤)", "← breaks: ends (before frame 15) and starts (after frame 0)"), wide(w) ? g.bw + 20 : 0, wide(w) ? 30 : g.bh + 30, { size: 13, weight: 600, color: sub }); return; }
      const rl = [...R.rows.map((r) => r.kind === "end" ? `${r.s.name} ${t("끝", "end")}` : `${r.s.name}@${r.d.t}`), t("없음", "none")];
      const cl = [...R.cols.map((c) => c.kind === "start" ? c.s.name : `${c.s.name}@${c.d.t}`), t("없음", "none")];
      const nr = R.rows.length, nc = R.cols.length;
      ctx.font = D.font(12.5, 700);
      D.wrap(ctx, t("2단계 cost matrix (행 = 끝 · 중간 점, 열 = 시작 · 중간 점)", "Step-2 cost matrix (rows = ends and middle points, columns = starts and middle points)"), g.mw).forEach((l, k, L) =>
        CS.label(ctx, l, wide(w) ? g.bw + 20 : 0, g.my - 30 - (L.length - 1 - k) * 16, { size: 12.5, weight: 700, color: sub }));
      D.grid(ctx, g.mx, g.my, g.cs, rl, cl, (i, j) => {
        if (i < nr && j < nc) { const e = R.core[i][j]; if (!e) return {}; const on = R.chosen.some(([a, b]) => a === i && b === j);
          return { text: e.cost.toFixed(0), fill: acc, a: on ? 0.75 : 0.25, outline: on && mode === "res" ? ink : null, bold: on, color: on ? "#fff" : ink }; }
        if (i < nr && j === nc) { const free = !R.chosen.some(([a]) => a === i); return { text: String(R.b2), fill: warn, a: 0.25, outline: free && mode === "res" ? ink : null, bold: free }; }
        if (i === nr && j < nc) { const free = !R.chosen.some(([, b]) => b === j); return { text: String(R.b2), fill: warn, a: 0.25, outline: free && mode === "res" ? ink : null, bold: free }; }
        return {};
      }, { size: 12, minText: 20 });
    };
    const r = CS.row(el);
    CS.buttons(r, [["seg", t("1단계 결과", "After step 1")], ["cand", t("2단계 후보", "Step-2 candidates")], ["res", t("2단계 LAP 결과", "Step-2 LAP result")]], (k) => { mode = k; upd(); }, mode);
    const ro = CS.el("p", "fig-note trk-read"); el.appendChild(ro);
    // 설명 글에 쓸 조각 이름 / segment names for the captions
    const find = (f) => (S.find(f) || { name: "?" }).name;
    const g6 = S.filter((s) => s.dets.some((d) => d.ids.includes(6))).map((s) => s.name), sDau = find((s) => s.t0 === 8), s5 = find((s) => s.t0 === 12);
    const sMer = find((s) => s.dets.some((d) => d.merged)), sIn = find((s) => s.t0 === 3), sOut = find((s) => s.t1 === D.T - 2);
    function upd() {
      const nm = (k) => R.rows[k].s.name, cn = (k) => R.cols[k].s.name;
      if (mode === "seg") ro.textContent = t(`1단계 (frame 쌍마다 LAP) 뒤 조각 ${S.length}개. 셀 6은 gap에서 ${g6.join(" · ")}로 끊겼고, 분열한 딸 하나 (${sDau})와 다시 나뉜 셀 5 (${s5})는 새 조각으로 시작한다. 합쳐진 frame에서 ${sMer}는 셀 5에서 셀 4로 넘어간다.`,
        `After step 1 (a LAP per frame pair) there are ${S.length} segments. Cell 6 broke at the gap into ${g6.join(" and ")}; one daughter (${sDau}) and cell 5 after the merge (${s5}) start new segments. Through the merged frames ${sMer} passes from cell 5 to cell 4.`);
      else if (mode === "cand") ro.textContent = t("주황 점선 = 가능한 사건과 cost. gap = 끝 → 건너뛴 frame 뒤의 시작, merge = 끝 → 다음 frame의 다른 조각, split = 다른 조각 → 다음 frame의 시작. '없음' = 그 끝 · 시작이 진짜 끝 · 시작 (cost 80).",
        "Dashed orange = possible events and their costs. gap = an end → a start after a skipped frame, merge = an end → another segment in the next frame, split = another segment → a start in the next frame. 'none' = that end or start is real (cost 80).");
      else ro.textContent = t("LAP가 고른 것: ", "The LAP chose: ") + R.chosen.map(([i, j]) => `${evName[R.core[i][j].type]} ${nm(i)}→${cn(j)}`).join(", ")
        + t(`. 셀 1의 분열은 split, 셀 6의 gap은 gap 잇기, 셀 4 · 5의 합쳐짐은 merge + split로 남는다. 시작 ${sIn} (화면에 들어옴)와 끝 ${sOut} (나감)은 '없음'.`, `. Cell 1's division is a split, cell 6's gap is closed, and the merge of cells 4 and 5 is kept as a merge + split. Start ${sIn} (enters) and end ${sOut} (leaves) take 'none'.`);
      st.redraw();
    }
    upd();
  });
})();
