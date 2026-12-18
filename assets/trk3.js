/* Cell tracking 3 · btrack 그림 / figures
   kalman: 셀 6에 Kalman filter predict → update (gap에서 uncertainty 타원이 커짐)
   belief: 가까이 지나가는 두 셀의 확률 (belief) matrix, 위치만 vs 속도 있는 motion model
   hyp: tracklet hypothesis (시작, 끝, gap 건너 잇기, 분열, false positive) 중 전체 확률이 가장 큰 조합 → lineage tree
   kalman: Kalman filter predict → update on cell 6 (the uncertainty ellipse grows at the gap)
   belief: the probability (belief) matrix of two cells passing close, position only vs a motion model with velocity
   hyp: the most probable set of tracklet hypotheses (start, end, link across a gap, division, false positive) → lineage tree */
"use strict";
(() => {
  const { t } = CS, D = TRK;

  /* ---------- Kalman filter (등속 model) / constant-velocity Kalman filter ---------- */
  const mm = (A, B) => A.map((r) => B[0].map((_, j) => r.reduce((s, v, k) => s + v * B[k][j], 0)));
  const tr = (A) => A[0].map((_, j) => A.map((r) => r[j]));
  const add = (A, B) => A.map((r, i) => r.map((v, j) => v + B[i][j]));
  const sub = (A, B) => A.map((r, i) => r.map((v, j) => v - B[i][j]));
  const inv2 = ([[a, b], [c, d]]) => { const det = a * d - b * c; return [[d / det, -b / det], [-c / det, a / det]]; };
  const I4 = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
  // 상태 x = (x, y, vx, vy), frame 간격 1. q = 속도가 바뀌는 정도, r = detection 위치 noise
  // state x = (x, y, vx, vy), one frame per step. q = how much the velocity may change, r = detection position noise
  function KF(q, r) {
    const F = [[1, 0, 1, 0], [0, 1, 0, 1], [0, 0, 1, 0], [0, 0, 0, 1]], Hm = [[1, 0, 0, 0], [0, 1, 0, 0]];
    const Q = [[q / 4, 0, q / 2, 0], [0, q / 4, 0, q / 2], [q / 2, 0, q, 0], [0, q / 2, 0, q]], R = [[r * r, 0], [0, r * r]];
    const S = (s) => add(mm(mm(Hm, s.P), tr(Hm)), R);
    return {
      init: (z) => ({ x: [[z[0]], [z[1]], [0], [0]], P: [[r * r, 0, 0, 0], [0, r * r, 0, 0], [0, 0, 25, 0], [0, 0, 0, 25]] }),
      predict: (s) => ({ x: mm(F, s.x), P: add(mm(mm(F, s.P), tr(F)), Q) }),
      update: (s, z) => { const Sm = S(s), K = mm(mm(s.P, tr(Hm)), inv2(Sm)), y = [[z[0] - s.x[0][0]], [z[1] - s.x[1][0]]];
        return { x: add(s.x, mm(K, y)), P: mm(sub(I4, mm(K, Hm)), s.P), K }; },
      S,
    };
  }
  // 2 × 2 covariance → 타원 (95%: 반지름 = 2.45 σ) / 2 × 2 covariance → ellipse (95%: radius = 2.45 σ)
  function ellipse(ctx, v, cx, cy, P, k = 2.45) {
    const a = P[0][0], b = P[0][1], c = P[1][1], m = (a + c) / 2, d = Math.sqrt(((a - c) / 2) ** 2 + b * b);
    const l1 = m + d, l2 = Math.max(1e-9, m - d), ang = 0.5 * Math.atan2(2 * b, a - c);
    ctx.beginPath(); ctx.ellipse(v.X(cx), v.Y(cy), k * Math.sqrt(l1) * v.s, k * Math.sqrt(l2) * v.s, ang, 0, 7);
  }
  const sig = (P) => Math.sqrt((P[0][0] + P[1][1]) / 2);

  /* ---------- kalman ---------- */
  CS.reg("kalman", (el) => {
    const ID = 6, c = D.cells[ID];
    let q = 0.3, steps = [], k = 0;
    // 걸음: 0 = frame 0에서 시작, 그다음 frame마다 predict, update (detection 없으면 update 없음)
    // steps: 0 = start at frame 0, then per frame a predict and an update (no update without a detection)
    function run() {
      const kf = KF(q, 0.6); steps = [];
      const z0 = D.detOf(ID, c.t0); let s = kf.init([z0.x, z0.y]);
      steps.push({ t: c.t0, ph: "init", s, z: z0 });
      for (let tt = c.t0 + 1; tt <= c.t1; tt++) {
        const prev = s; s = kf.predict(s); steps.push({ t: tt, ph: "pred", s, prev });
        const z = D.detOf(ID, tt);
        if (z) { const pr = s; s = kf.update(s, [z.x, z.y]); steps.push({ t: tt, ph: "upd", s, pr, z }); }
        else steps.push({ t: tt, ph: "miss", s, pr: s });
      }
    }
    run();
    const box = [104, 2, 164, 38];
    const wide = (w) => w >= 640;
    const geo = (w) => { const pw = wide(w) ? Math.round(w * 0.62) : w, ph = pw * (box[3] - box[1]) / (box[2] - box[0]); return { pw, ph, h: wide(w) ? ph : ph + 16 + 180 }; };
    const st = CS.stage(el, { aspect: (w) => geo(w).h / w, max: 980 });
    st.draw = (ctx, w) => {
      const g = geo(w), v = D.view(box, [0, 0, g.pw, g.ph]), S = steps[k], acc = CS.css("--acc"), warn = CS.css("--warn"), ink = CS.css("--ink"), sub2 = CS.css("--sub");
      ctx.fillStyle = CS.css("--wash"); ctx.fillRect(v.ox, v.oy, v.w, v.h);
      // 화면 끝 / field edge
      ctx.fillStyle = CS.css("--line"); ctx.fillRect(v.X(D.W), v.oy, v.ox + v.w - v.X(D.W), v.h);
      CS.label(ctx, t("화면 밖", "outside"), (v.X(D.W) + v.ox + v.w) / 2, v.oy + 16, { align: "center", size: 11, color: CS.css("--muted"), halo: false });
      // 지금까지의 detection과 추정 경로 / detections so far and the estimated path
      for (let tt = c.t0; tt <= c.t1; tt++) { const z = D.detOf(ID, tt); if (!z) continue; const seen = tt < S.t || (tt === S.t && S.ph !== "pred");
        ctx.globalAlpha = seen ? 1 : 0.28; D.cross(ctx, v.X(z.x), v.Y(z.y), 6, sub2, 2); ctx.globalAlpha = 1; }
      const est = steps.slice(0, k + 1).filter((p) => p.ph !== "pred").map((p) => p.s.x);
      ctx.strokeStyle = acc; ctx.lineWidth = 2.5; ctx.beginPath(); est.forEach((x, i) => (i ? ctx.lineTo(v.X(x[0][0]), v.Y(x[1][0])) : ctx.moveTo(v.X(x[0][0]), v.Y(x[1][0])))); ctx.stroke();
      // gap 표시 / gap mark
      if (S.t >= 5) { const [gx, gy] = c.pos[5]; CS.label(ctx, "gap", v.X(gx), v.Y(gy) - 18, { align: "center", size: 12, weight: 700, color: CS.css("--bad") }); }
      // 타원: 예측 (점선 주황), 고친 뒤 (실선 초록) / ellipses: predicted (dashed orange), after update (solid green)
      const pr = S.ph === "pred" ? S.s : S.pr;
      if (pr) { ctx.save(); ctx.setLineDash([6, 4]); ctx.strokeStyle = warn; ctx.lineWidth = 2.2; ellipse(ctx, v, pr.x[0][0], pr.x[1][0], pr.P); ctx.stroke(); ctx.restore();
        ctx.fillStyle = warn; ctx.beginPath(); ctx.arc(v.X(pr.x[0][0]), v.Y(pr.x[1][0]), 4, 0, 7); ctx.fill(); }
      if (S.ph === "pred" && S.prev) D.arrow(ctx, v.X(S.prev.x[0][0]), v.Y(S.prev.x[1][0]), v.X(S.s.x[0][0]), v.Y(S.s.x[1][0]), warn, 2, 7);
      if (S.ph === "upd" || S.ph === "init") { ctx.strokeStyle = acc; ctx.lineWidth = 2.5; ellipse(ctx, v, S.s.x[0][0], S.s.x[1][0], S.s.P); ctx.stroke();
        ctx.fillStyle = acc; ctx.beginPath(); ctx.arc(v.X(S.s.x[0][0]), v.Y(S.s.x[1][0]), 4.5, 0, 7); ctx.fill();
        D.cross(ctx, v.X(S.z.x), v.Y(S.z.y), 7, ink, 2.5); }
      if (S.ph === "miss") { const [gx, gy] = c.pos[S.t]; ctx.save(); ctx.setLineDash([3, 3]); ctx.strokeStyle = CS.css("--bad"); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(v.X(gx), v.Y(gy), 12, 0, 7); ctx.stroke(); ctx.restore(); }
      const phTxt = { init: t("시작: 첫 detection, 속도는 모름", "start: first detection, velocity unknown"), pred: t("predict: 속도만큼 옮기고 타원을 키움", "predict: move by the velocity, grow the ellipse"),
        upd: t("update: detection 쪽으로 당기고 타원을 줄임", "update: pull towards the detection, shrink the ellipse"), miss: t("detection 없음 → update 없음, 타원이 큰 채로", "no detection → no update, the ellipse stays big") }[S.ph];
      CS.label(ctx, `frame ${S.t} · ${phTxt}`, v.ox + 8, v.oy + v.h - 10, { size: D.fitSize(ctx, `frame ${S.t} · ${phTxt}`, v.w - 16, 14, 700), weight: 700, color: ink });
      // σ 그래프 / σ chart
      const cx = wide(w) ? g.pw + 22 : 34, cy = wide(w) ? 24 : g.ph + 30, cw = wide(w) ? w - g.pw - 30 : w - 42, ch = wide(w) ? g.ph - 70 : 120;
      CS.label(ctx, t("위치 uncertainty σ (단위)", "position uncertainty σ (units)"), cx - (wide(w) ? 0 : 30), cy - 8, { size: 12.5, weight: 700, color: sub2 });
      // 처음 두 걸음 (속도 모름)은 매우 커서 위에서 자름 / the first two steps (velocity unknown) are very large and are clipped at the top
      const sMax = 1.3 * Math.max(...steps.slice(3).map((p) => sig(p.s.P))), X = (i) => cx + i * cw / (steps.length - 1), Y = (sv) => cy + ch - Math.min(sv, sMax) / sMax * ch;
      steps.forEach((p, i) => { const sv = sig(p.s.P); if (sv > sMax) CS.label(ctx, `↑${sv.toFixed(1)}`, X(i) + 4, cy + 10, { size: 11, weight: 700, color: CS.css("--muted"), halo: false }); });
      ctx.strokeStyle = CS.css("--line"); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy + ch); ctx.lineTo(cx + cw, cy + ch); ctx.stroke();
      [0, Math.round(sMax * 10) / 10].forEach((tv) => CS.label(ctx, String(tv), cx - 5, Y(tv) + 4, { align: "right", size: 11, weight: 500, color: CS.css("--muted"), halo: false }));
      ctx.strokeStyle = acc; ctx.lineWidth = 2; ctx.beginPath(); steps.forEach((p, i) => (i ? ctx.lineTo(X(i), Y(sig(p.s.P))) : ctx.moveTo(X(i), Y(sig(p.s.P))))); ctx.stroke();
      steps.forEach((p, i) => { ctx.fillStyle = p.ph === "pred" ? warn : p.ph === "miss" ? CS.css("--bad") : acc; ctx.beginPath(); ctx.arc(X(i), Y(sig(p.s.P)), i === k ? 5.5 : 2.5, 0, 7); ctx.fill(); });
      const ig = steps.findIndex((p) => p.ph === "miss");
      CS.label(ctx, "gap", X(ig), Y(sig(steps[ig].s.P)) - 10, { align: "center", size: 12, weight: 700, color: CS.css("--bad") });
      CS.label(ctx, t("주황 = predict 뒤, 초록 = update 뒤", "orange = after predict, green = after update"), cx, cy + ch + 18, { size: 11.5, weight: 500, color: CS.css("--muted") });
    };
    const r1 = CS.row(el);
    k = steps.findIndex((p) => p.ph === "miss") + 1;
    const sl = CS.slider(r1, { label: t("걸음", "step"), min: 0, max: steps.length - 1, value: k }, (val) => { lp.stop(); k = val; upd(); });
    const r2 = CS.row(el);
    let accT = 0;
    const lp = CS.loop(el, (dt) => { accT += dt; if (accT > 0.6) { accT = 0; k++; sl.set(k); upd(); } return k < steps.length - 1; });
    CS.button(r2, t("▶ 따라가기", "▶ Follow"), () => { if (k >= steps.length - 1) k = 0; accT = 0; lp.start(); });
    CS.buttons(r2, [[0.05, t("q 작게", "small q")], [0.3, t("q 보통", "medium q")], [1.5, t("q 크게", "large q")]], (val) => { q = val; run(); upd(); }, q);
    const ro = CS.el("p", "fig-note trk-read"); el.appendChild(ro);
    function upd() {
      const S = steps[k], x = S.s.x;
      ro.textContent = t(`추정 위치 (${x[0][0].toFixed(1)}, ${x[1][0].toFixed(1)}), 속도 (${x[2][0].toFixed(2)}, ${x[3][0].toFixed(2)}) / frame, σ = ${sig(S.s.P).toFixed(2)}. 실제 속도는 (3.3, −1.5). q가 크면 '속도가 쉽게 바뀐다'고 보고 타원이 빨리 커진다.`,
        `Estimate (${x[0][0].toFixed(1)}, ${x[1][0].toFixed(1)}), velocity (${x[2][0].toFixed(2)}, ${x[3][0].toFixed(2)}) per frame, σ = ${sig(S.s.P).toFixed(2)}. The true velocity is (3.3, −1.5). A large q says 'the velocity changes easily', so the ellipse grows faster.`);
      st.redraw();
    }
    upd();
  });

  /* ---------- belief: 확률 matrix / probability matrix ---------- */
  CS.reg("belief", (el) => {
    const t0 = 6, ids = [2, 3], kf = KF(0.3, 0.6), LET = "abcdefghij";
    const B = D.frames[t0 + 1], cols = [D.detOf(2, t0 + 1), D.detOf(3, t0 + 1)], cj = cols.map((d) => B.indexOf(d));
    // 지금까지의 track (frame 0–6)으로 Kalman을 돌려 frame 7을 예측 / run the Kalman filter on the tracks so far (frames 0–6) and predict frame 7
    const pred = {};
    ids.forEach((id) => { let s = null; for (let tt = 0; tt <= t0; tt++) { const z = D.detOf(id, tt); if (!s) s = kf.init([z.x, z.y]); else { s = kf.predict(s); s = kf.update(s, [z.x, z.y]); } }
      const p = kf.predict(s); pred[id] = { mu: [p.x[0][0], p.x[1][0]], S: kf.S(p), last: [D.detOf(id, t0).x, D.detOf(id, t0).y] }; });
    const LOST = 1e-4;   // '놓침'의 density (넓은 장에 고르게) / density of 'lost' (spread evenly over the field)
    const dens = (z, mu, S) => { const y = [z.x - mu[0], z.y - mu[1]], Si = inv2(S), e = y[0] * (Si[0][0] * y[0] + Si[0][1] * y[1]) + y[1] * (Si[1][0] * y[0] + Si[1][1] * y[1]);
      return Math.exp(-0.5 * e) / (2 * Math.PI * Math.sqrt(S[0][0] * S[1][1] - S[0][1] * S[1][0])); };
    // 위치만: 예측 = 마지막 위치, 퍼짐 σ = 4 (흔한 한 걸음) / position only: prediction = last position, spread σ = 4 (a typical step)
    const model = (mode, id) => (mode === "kal" ? pred[id] : { mu: pred[id].last, S: [[16.36, 0], [0, 16.36]] });
    const belief = (mode) => ids.map((id) => { const m = model(mode, id), L = cols.map((z) => dens(z, m.mu, m.S)), Z = L.reduce((a, b) => a + b, 0) + LOST; return [...L.map((l) => l / Z), LOST / Z]; });
    let mode = "pos";
    const box = [46, 46, 82, 70];
    const wide = (w) => w >= 640;
    const geo = (w) => { const pw = wide(w) ? Math.round(w * 0.55) : w, ph = pw * (box[3] - box[1]) / (box[2] - box[0]); return { pw, ph, h: wide(w) ? ph : ph + 20 + 170 }; };
    const st = CS.stage(el, { aspect: (w) => geo(w).h / w, max: 980 });
    st.draw = (ctx, w) => {
      const g = geo(w), v = D.view(box, [0, 0, g.pw, g.ph]), Bm = belief(mode), ok = CS.css("--ok"), bad = CS.css("--bad"), warn = CS.css("--warn"), sub2 = CS.css("--sub"), acc = CS.css("--acc"), ink = CS.css("--ink");
      ctx.fillStyle = CS.css("--wash"); ctx.fillRect(v.ox, v.oy, v.w, v.h);
      ids.forEach((id, i) => {
        // 지난 위치 (frame 3–6) / past positions (frames 3–6)
        const P = []; for (let tt = 3; tt <= t0; tt++) { const z = D.detOf(id, tt); P.push([z.x, z.y]); }
        ctx.strokeStyle = D.col(id, 0.9); ctx.lineWidth = 2.5; ctx.beginPath(); P.forEach(([x, y], k) => (k ? ctx.lineTo(v.X(x), v.Y(y)) : ctx.moveTo(v.X(x), v.Y(y)))); ctx.stroke();
        P.forEach(([x, y]) => { ctx.fillStyle = D.col(id); ctx.beginPath(); ctx.arc(v.X(x), v.Y(y), 3.5, 0, 7); ctx.fill(); });
        CS.label(ctx, t(`셀 ${id}`, `cell ${id}`), v.X(P[P.length - 1][0]) - 8, v.Y(P[P.length - 1][1]) + (id === 2 ? 20 : -10), { align: "right", size: 13, weight: 800, color: D.col(id) });
        const m = model(mode, id);
        ctx.save(); ctx.setLineDash([6, 4]); ctx.strokeStyle = D.col(id); ctx.lineWidth = 2; ellipse(ctx, v, m.mu[0], m.mu[1], m.S); ctx.stroke(); ctx.restore();
        ctx.fillStyle = D.col(id); ctx.beginPath(); ctx.arc(v.X(m.mu[0]), v.Y(m.mu[1]), 4, 0, 7); ctx.fill();
        // 가장 확률이 큰 짝 / most probable partner
        const j = Bm[i][0] > Bm[i][1] ? 0 : 1, z = cols[j], right = (j === i);
        D.arrow(ctx, v.X(P[P.length - 1][0]), v.Y(P[P.length - 1][1]), v.X(z.x), v.Y(z.y), right ? ok : bad, 3, 9);
      });
      cols.forEach((z, j) => { ctx.strokeStyle = ink; ctx.lineWidth = 2.2; ctx.strokeRect(v.X(z.x) - 6, v.Y(z.y) - 6, 12, 12); CS.label(ctx, LET[cj[j]], v.X(z.x) + 9, v.Y(z.y) + 5, { size: 14, weight: 800, color: ink }); });
      CS.label(ctx, `frame ${t0 + 1}: □ = detection`, v.ox + 8, v.oy + 18, { size: 12.5, weight: 700, color: sub2 });
      // matrix
      const X0 = wide(w) ? g.pw + 80 : 80, Y0 = wide(w) ? 56 : g.ph + 56, cs = Math.min(64, ((wide(w) ? w - g.pw - 80 : w - 80) - 10) / 3);
      CS.label(ctx, t("P(이 detection | 이 track)", "P(this detection | this track)"), X0 - 70, Y0 - 34, { size: 12.5, weight: 700, color: sub2 });
      D.grid(ctx, X0, Y0, cs, ids.map((id) => t(`셀 ${id}`, `cell ${id}`)), [LET[cj[0]], LET[cj[1]], t("놓침", "lost")], (i, j) => {
        const p = Bm[i][j], best = j < 2 && Bm[i][j] === Math.max(...Bm[i]);
        return { text: p < 0.005 ? "0" : (p * 100).toFixed(0) + "%", fill: j < 2 ? acc : warn, a: 0.1 + 0.8 * p, color: p > 0.55 ? "#fff" : ink, bold: best, outline: best ? (j === i ? ok : bad) : null };
      }, { size: 14, rowColor: (i) => D.col(ids[i]) });
    };
    const r = CS.row(el);
    CS.buttons(r, [["pos", t("위치만 (속도 모름)", "Position only (no velocity)")], ["kal", t("Kalman motion model", "Kalman motion model")]], (k) => { mode = k; upd(); }, mode);
    const ro = CS.el("p", "fig-note trk-read"); el.appendChild(ro);
    function upd() {
      const Bm = belief(mode);
      ro.textContent = mode === "pos" ? t(`위치만 보면 셀 3의 가장 그럴듯한 짝은 ${LET[cj[0]]} (${(Bm[1][0] * 100).toFixed(0)}%), 즉 셀 2의 새 자리다. 두 track이 같은 detection을 원한다.`, `With position only, cell 3's most probable partner is ${LET[cj[0]]} (${(Bm[1][0] * 100).toFixed(0)}%), the new place of cell 2. Both tracks want the same detection.`)
        : t(`속도를 알면 예측 자리 (점선 타원)가 각자의 detection 위에 온다: 셀 2 → ${LET[cj[0]]} ${(Bm[0][0] * 100).toFixed(0)}%, 셀 3 → ${LET[cj[1]]} ${(Bm[1][1] * 100).toFixed(0)}%.`, `Knowing the velocity puts each prediction (dashed ellipse) on its own detection: cell 2 → ${LET[cj[0]]} ${(Bm[0][0] * 100).toFixed(0)}%, cell 3 → ${LET[cj[1]]} ${(Bm[1][1] * 100).toFixed(0)}%.`);
      st.redraw();
    }
    upd();
  });

  /* ---------- hyp: hypothesis와 global optimization / hypotheses and the global optimisation ---------- */
  // tracklet = 분열 · gap 없이 확실히 이어진 조각 (여기서는 셀 4, 5 빼고; 둥글게 커진 셀 = 분열 직전 표시로 조각을 자름)
  // tracklet = a reliable piece without divisions or gaps (cells 4 and 5 left out here; a rounded, enlarged cell is a 'about to divide' flag that cuts the piece)
  function tracklets() {
    const { S } = D.segments(D.lapAll()), out = [];
    S.forEach((s) => {
      if (s.dets.some((d) => d.ids.includes(4) || d.ids.includes(5))) return;
      let cur = [];
      s.dets.forEach((d, k) => { cur.push(d); const next = s.dets[k + 1]; if (next && d.r >= 6.1) { out.push(cur); cur = []; } });
      out.push(cur);
    });
    const ORD = [1, 7, 8, 2, 3, 9, 6];
    out.sort((a, b) => ORD.indexOf(a[0].ids[0]) - ORD.indexOf(b[0].ids[0]) || a[0].t - b[0].t);
    return out.map((dets, k) => ({ k, name: "T" + (k + 1), dets, t0: dets[0].t, t1: dets[dets.length - 1].t, first: dets[0], last: dets[dets.length - 1], id: dets[0].ids[0] }));
  }
  const edge = (d) => Math.min(d.x, d.y, D.W - d.x, D.H - d.y) < 8;
  function hypotheses(TL) {
    const H = [], kf = KF(0.3, 0.6);
    // 조각 끝에서 Kalman 예측 / Kalman prediction from the end of a tracklet
    const predAt = (T, tt) => { let s = null; T.dets.forEach((z) => { if (!s) s = kf.init([z.x, z.y]); else { s = kf.predict(s); s = kf.update(s, [z.x, z.y]); } }); for (let k = T.t1; k < tt; k++) s = kf.predict(s); return [s.x[0][0], s.x[1][0]]; };
    TL.forEach((T) => {
      H.push({ type: "init", cover: ["s" + T.k], p: T.t0 === 0 ? 0.9 : edge(T.first) ? 0.7 : 0.05, a: T });
      H.push({ type: "term", cover: ["e" + T.k], p: T.t1 === D.T - 1 ? 0.9 : edge(T.last) ? 0.7 : 0.05, a: T });
      H.push({ type: "fp", cover: ["s" + T.k, "e" + T.k], p: Math.pow(0.4, T.dets.length), a: T });
    });
    TL.forEach((A) => TL.forEach((B) => {
      const dt = B.t0 - A.t1; if (A === B || dt < 1 || dt > 3) return;
      const [px, py] = predAt(A, B.t0), d2 = (px - B.first.x) ** 2 + (py - B.first.y) ** 2;
      if (d2 < 15 * 15) H.push({ type: "link", cover: ["e" + A.k, "s" + B.k], p: Math.exp(-d2 / (2 * 9 * dt)), a: A, b: B });
    }));
    TL.forEach((A) => { const kids = TL.filter((B) => B.t0 === A.t1 + 1 && D.d2(A.last, B.first) < 10 * 10);
      for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++)
        H.push({ type: "branch", cover: ["e" + A.k, "s" + kids[i].k, "s" + kids[j].k], p: A.last.r >= 6 ? 0.8 : 0.05, a: A, b: kids[i], c: kids[j] }); });
    H.forEach((h) => { h.lp = Math.log(h.p); });
    return H;
  }
  // 정확한 풀이: 모든 시작 · 끝을 한 번씩 덮는 hypothesis 조합 중 log 확률 합이 가장 큰 것 (exact cover 탐색)
  // exact solve: among hypothesis sets that cover every start and every end exactly once, the one with the largest summed log probability (exact-cover search)
  function solve(TL, H) {
    const items = TL.flatMap((T) => ["s" + T.k, "e" + T.k]);
    let best = null, bestV = -Infinity, nSets = 0;
    const rec = (left, chosen, val) => {
      if (!left.size) { nSets++; if (val > bestV) { bestV = val; best = chosen.slice(); } return; }
      let item = null, opts = null;
      left.forEach((it) => { const o = H.filter((h) => h.cover.includes(it) && h.cover.every((c) => left.has(c))); if (!opts || o.length < opts.length) { item = it; opts = o; } });
      opts.forEach((h) => { const nl = new Set(left); h.cover.forEach((c) => nl.delete(c)); chosen.push(h); rec(nl, chosen, val + h.lp); chosen.pop(); });
    };
    rec(new Set(items), [], 0);
    return { best, bestV, nSets };
  }
  CS.reg("hyp", (el) => {
    const TL = tracklets(), H = hypotheses(TL), R = solve(TL, H);
    let mode = "hyp";
    const typeName = { init: t("시작", "init"), term: t("끝", "term"), link: t("잇기", "link"), branch: t("분열", "branch"), fp: "FP" };
    const wide = (w) => w >= 700;
    const geo = (w) => { const bw = wide(w) ? Math.round(w * 0.56) : w, bh = 30 + TL.length * 30 + 28; return { bw, bh, h: wide(w) ? Math.max(bh, 300) : bh + 20 + 270 }; };
    const st = CS.stage(el, { aspect: (w) => geo(w).h / w, max: 980 });
    st.draw = (ctx, w) => {
      const g = geo(w), lab = 34, cw = (g.bw - lab - 12) / D.T, x = (tt) => lab + 8 + (tt + 0.5) * cw, y = (T) => 30 + (T.k + 0.5) * 30;
      const ink = CS.css("--ink"), mut = CS.css("--muted"), acc = CS.css("--acc"), warn = CS.css("--warn"), sub2 = CS.css("--sub");
      CS.label(ctx, t("tracklet (색 = 정답 셀)", "tracklets (colour = true cell)"), 0, 14, { size: 13, weight: 700, color: sub2 });
      for (let tt = 0; tt < D.T; tt += 5) CS.label(ctx, String(tt), x(tt), g.bh - 6, { align: "center", size: 12, weight: 500, color: mut });
      CS.label(ctx, "frame", lab, g.bh - 6, { align: "right", size: 12, weight: 500, color: mut });
      TL.forEach((T) => { CS.label(ctx, T.name, lab, y(T) + 4.5, { align: "right", size: 12.5, weight: 800, color: ink });
        T.dets.forEach((d) => D.tint(ctx, D.col(d.ids[0]), 1, x(d.t) - cw / 2 + 1, y(T) - 6, cw - 2, 12)); });
      const trivial = (h) => h.type === "fp" || (h.type === "init" && h.a.t0 === 0) || (h.type === "term" && h.a.t1 === D.T - 1);
      const on = mode === "best", show = (on ? R.best : H).filter((h) => !trivial(h));
      // 막대 위에는 표시만 (글은 오른쪽 목록) / marks on the bars only (text goes in the list)
      show.forEach((h) => {
        const col = on ? acc : (h.type === "branch" ? CS.css("--ctr") : warn), lw = on ? 3 : h.type === "branch" ? 3 : 1.8;
        ctx.save(); if (!on && h.type !== "branch") ctx.setLineDash([5, 4]); ctx.strokeStyle = col; ctx.lineWidth = lw;
        const curve = (A, B, bend) => { const x0 = x(A.t1) + cw / 2, y0 = y(A), x1 = x(B.t0) - cw / 2, y1 = y(B), xm = (x0 + x1) / 2 + bend; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.bezierCurveTo(xm, y0, xm, y1, x1, y1); ctx.stroke(); };
        if (h.type === "link") curve(h.a, h.b, on ? 0 : 8);
        if (h.type === "branch") { curve(h.a, h.b, -4); curve(h.a, h.c, -4); }
        ctx.restore();
        if (h.type === "init") { const lx = x(h.a.t0) - cw / 2 - 9, ly = y(h.a); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(lx, ly - 6); ctx.lineTo(lx + 7, ly); ctx.lineTo(lx, ly + 6); ctx.fill(); }
        if (h.type === "term") { const lx = x(h.a.t1) + cw / 2 + 3, ly = y(h.a); ctx.fillStyle = col; ctx.fillRect(lx, ly - 6, 4, 12); }
      });
      const tx = wide(w) ? g.bw + 24 : 0, ty = wide(w) ? 0 : g.bh + 20, tw = wide(w) ? w - g.bw - 24 : w, th = wide(w) ? g.h : 270;
      if (!on) {
        // hypothesis 목록: 종류, 무엇, P / hypothesis list: type, what, P
        CS.label(ctx, t("hypothesis (frame 0의 시작 · 마지막 frame의 끝 · FP 빼고)", "Hypotheses (without frame-0 starts, last-frame ends, FPs)"), tx + 4, ty + 14, { size: 12.5, weight: 700, color: sub2 });
        const what = (h) => h.type === "link" ? `${h.a.name} → ${h.b.name}` : h.type === "branch" ? `${h.a.name} → ${h.b.name} + ${h.c.name}` : h.a.name + (h.type === "init" ? t(" 시작", " starts") : t(" 끝", " ends")) + (edge(h.type === "init" ? h.a.first : h.a.last) ? t(" (가장자리)", " (edge)") : t(" (가운데)", " (mid-field)"));
        const rowsH = show.slice().sort((a, b) => b.p - a.p), lh = Math.min(22, (th - 30) / rowsH.length);
        rowsH.forEach((h, i) => { const yy = ty + 38 + i * lh, col = h.type === "branch" ? CS.css("--ctr") : warn;
          CS.label(ctx, typeName[h.type], tx + 6, yy, { size: 12.5, weight: 800, color: col, halo: false });
          CS.label(ctx, what(h), tx + Math.min(110, tw * 0.3), yy, { size: 12.5, weight: 600, color: ink, halo: false });
          CS.label(ctx, `P ${h.p >= 0.1 ? h.p.toFixed(2) : h.p.toFixed(3)}`, tx + tw - 6, yy, { size: 12.5, weight: 700, color: sub2, align: "right", halo: false }); });
        return;
      }
      CS.label(ctx, t("고른 hypothesis로 만든 lineage tree", "Lineage tree from the chosen hypotheses"), tx + 4, ty + 14, { size: 13, weight: 700, color: sub2 });
      // 연결 사슬 → track, 분열 → 부모 · 딸 / link chains → tracks, branches → parent and daughters
      const nextOf = {}, parentOf = {};
      R.best.forEach((h) => { if (h.type === "link") nextOf[h.a.k] = h.b; if (h.type === "branch") { parentOf[h.b.k] = h.a; parentOf[h.c.k] = h.a; } });
      const linkedIn = new Set(R.best.filter((h) => h.type === "link").map((h) => h.b.k)), tracks = [];
      TL.forEach((T) => { if (linkedIn.has(T.k)) return; const tr = { key: T.name, color: T.id, t0: T.t0, label: T.name, gaps: [] }; let cur = T;
        while (nextOf[cur.k]) { const nx = nextOf[cur.k]; for (let g2 = cur.t1 + 1; g2 < nx.t0; g2++) tr.gaps.push(g2); cur = nx; tr.label += "+" + cur.name.slice(1); }
        tr.t1 = cur.t1; tr.parent = parentOf[T.k] ? parentOf[T.k].name : 0; tracks.push(tr); });
      D.tree(ctx, [tx, ty + 20, tw, th - 20], tracks, { labelW: 48 });
    };
    const r = CS.row(el);
    CS.buttons(r, [["hyp", t("hypothesis (P)", "Hypotheses (P)")], ["best", t("가장 좋은 조합", "Best set")]], (k) => { mode = k; upd(); }, mode);
    const ro = CS.el("p", "fig-note trk-read"); el.appendChild(ro);
    function upd() {
      const nT = TL.length, nH = H.length;
      const said = R.best.filter((h) => h.type === "branch" || h.type === "link").map((h) => h.type === "branch" ? `${typeName.branch} ${h.a.name} → ${h.b.name}, ${h.c.name}` : `${typeName.link} ${h.a.name} → ${h.b.name}`).join(t(", ", ", "));
      ro.textContent = mode === "hyp" ? t(`tracklet ${nT}개, hypothesis ${nH}개 (frame 0의 시작, 마지막 frame의 끝, FP는 그림에서 생략). 가장자리에서 시작 · 끝나면 P가 높고 (0.7), 화면 가운데서 갑자기 생기거나 사라지면 낮다 (0.05).`,
        `${nT} tracklets, ${nH} hypotheses (starts at frame 0, ends at the last frame and FPs are not drawn). Starting or ending at the edge is likely (0.7); appearing or vanishing mid-field is not (0.05).`)
        : t(`시작 · 끝마다 정확히 하나의 설명을 고르는 조합 ${R.nSets}개를 모두 따져, log P 합이 가장 큰 것 (${R.bestV.toFixed(2)})을 골랐다: ${said}. 나머지는 frame 0의 시작, 가장자리의 시작 · 끝, 마지막 frame의 끝.`,
          `All ${R.nSets} sets that explain every start and every end exactly once were checked; the one with the largest summed log P (${R.bestV.toFixed(2)}) wins: ${said}. Everything else is a start at frame 0, a start or end at the edge, or an end at the last frame.`);
      st.redraw();
    }
    upd();
  });
})();
