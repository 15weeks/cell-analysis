/* Cell tracking 4 · Trackastra 그림 / figures
   tokens: 시간 창 안의 detection = token, 고른 token이 다른 token을 보는 모습 (그림용) + 구조 흐름
   assoc: frame 쌍의 association matrix (대신 점수 = 그림용), parental softmax (실제 계산)
   glink: 영화 전체에서 greedy linking (실제 계산) → lineage tree
   table5: 논문 Table 5의 AOGM 숫자
   tokens: detections in a time window = tokens, a chosen token looking at the others (illustration) + the pipeline
   assoc: the association matrix of a frame pair (stand-in scores = illustration) and the parental softmax (real computation)
   glink: greedy linking over the whole movie (real computation) → lineage tree
   table5: the AOGM numbers of the paper's Table 5 */
"use strict";
(() => {
  const { t } = CS, D = TRK;
  const LET = "abcdefghijklmnop";

  /* ---------- 대신 점수 (학습된 transformer가 아님) / stand-in scores (not a trained transformer) ---------- */
  // 마지막 한 걸음: 앞 frame의 가까운 detection 중, 그 앞 걸음과 가장 매끄럽게 이어지는 것까지 (창 안의 맥락을 흉내)
  // last step: to the nearby detection in the previous frame that continues most smoothly from the step before (mimics context in the window)
  function lastStep(d) {
    const P = D.frames[d.t - 1] || [];
    let best = null, bs = Infinity;
    P.forEach((p) => { if (D.d2(p, d) > 144) return; const sx = d.x - p.x, sy = d.y - p.y, PP = (D.frames[d.t - 2] || []).filter((q) => D.d2(q, p) <= 144);
      const sc = PP.length ? Math.min(...PP.map((q) => (sx - (p.x - q.x)) ** 2 + (sy - (p.y - q.y)) ** 2)) : sx * sx + sy * sy;
      if (sc < bs) { bs = sc; best = p; } });
    return best ? [d.x - best.x, d.y - best.y] : null;
  }
  // logit = 3 − (그 걸음을 되풀이한 자리와의 거리²) / (32 · Δt) − 1.5 · (건너뛴 frame 수). 걸음을 모르면 퍼짐을 4배로
  // logit = 3 − (distance² to where repeating that step lands) / (32 · Δt) − 1.5 · (skipped frames); spread × 4 when the step is unknown
  function logit(a, b) { const dt = b.t - a.t, st = lastStep(a), [vx, vy] = st || [0, 0], px = a.x + vx * dt, py = a.y + vy * dt;
    return 3 - ((px - b.x) ** 2 + (py - b.y) ** 2) / (32 * dt * (st ? 1 : 4)) - 1.5 * (dt - 1); }
  const sigm = (z) => 1 / (1 + Math.exp(-z));
  // parental softmax: 자식 detection 하나마다, 앞 frame들의 부모 후보 + '부모 없음' (logit 0) 위에서 softmax
  // parental softmax: for each child detection, a softmax over its candidate parents in earlier frames plus 'no parent' (logit 0)
  function parentP(child, maxDt = 2) {
    const cand = [];
    for (let dt = 1; dt <= maxDt; dt++) { const F = D.frames[child.t - dt]; if (!F) continue; F.forEach((p) => { const l = logit(p, child); if (l > -6) cand.push({ p, l }); }); }
    const Z = 1 + cand.reduce((s, c) => s + Math.exp(c.l), 0);
    return { none: 1 / Z, list: cand.map((c) => ({ parent: c.p, l: c.l, P: Math.exp(c.l) / Z, raw: sigm(c.l) })) };
  }

  /* ---------- tokens: 시간 창 / time window ---------- */
  CS.reg("tokens", (el) => {
    let t0 = 5, sel = null;
    const WIN = 4;
    const wide = (w) => w >= 640;
    const geo = (w) => { const cols = wide(w) ? WIN : 2, gap = 8, pw = (w - gap * (cols - 1)) / cols, ph = pw * 0.625, rows = WIN / cols, top = wide(w) ? 112 : 230;
      return { cols, gap, pw, ph, top, h: top + rows * (ph + 26) }; };
    const st = CS.stage(el, { aspect: (w) => geo(w).h / w, max: 980 });
    let rects = [];
    st.draw = (ctx, w) => {
      const g = geo(w), acc = CS.css("--acc"), accw = CS.css("--accw"), mut = CS.css("--muted"), ink = CS.css("--ink");
      // 흐름 / pipeline
      const steps = [t("detection마다 token (t, x, y, 크기 …)", "one token per detection (t, x, y, size …)"), t("transformer: 창 안의 모든 token이 서로를 본다", "transformer: every token in the window looks at every other"),
        t("가까운 frame의 두 detection마다 짝 점수", "a pair score for every two detections in nearby frames"), t("linking: greedy (또는 ILP)", "linking: greedy (or ILP)")];
      if (wide(w)) { const bw = (w - 3 * 30) / 4; steps.forEach((s, i) => { D.box(ctx, i * (bw + 30), 6, bw, 70, s, { fill: i === 1 ? acc : accw, stroke: acc, color: i === 1 ? "#fff" : ink, size: 14 }); if (i) D.arrow(ctx, i * (bw + 30) - 26, 41, i * (bw + 30) - 4, 41, mut, 2); }); }
      else { const bw = (w - 14) / 2; steps.forEach((s, i) => { const X = (i % 2) * (bw + 14), Y = 6 + Math.floor(i / 2) * 100; D.box(ctx, X, Y, bw, 78, s, { fill: i === 1 ? acc : accw, stroke: acc, color: i === 1 ? "#fff" : ink, size: 13 }); });
        D.arrow(ctx, bw + 1, 45, bw + 13, 45, mut, 2); D.arrow(ctx, w - bw / 2, 86, bw / 2, 104, mut, 2); D.arrow(ctx, bw + 1, 145, bw + 13, 145, mut, 2); }
      CS.label(ctx, t(`시간 창: frame ${t0}–${t0 + WIN - 1} (점 = token, 점을 누르면 그 token이 보는 곳)`, `Time window: frames ${t0}–${t0 + WIN - 1} (dot = token; tap one to see where it looks)`), 0, g.top - 10, { size: D.fitSize(ctx, "x".repeat(60), w, 13, 700), weight: 700, color: CS.css("--sub") });
      rects = [];
      const V = [];
      for (let k = 0; k < WIN; k++) { const X = (k % g.cols) * (g.pw + g.gap), Y = g.top + Math.floor(k / g.cols) * (g.ph + 26), v = D.view([0, 0, D.W, D.H], [X, Y, g.pw, g.ph]); V.push(v);
        ctx.fillStyle = "#0d1015"; ctx.fillRect(v.ox, v.oy, v.w, v.h);
        CS.label(ctx, `frame ${t0 + k}`, X + g.pw / 2, Y + g.ph + 17, { align: "center", size: 12.5, weight: 700, color: CS.css("--sub") }); }
      // attention 선 (그림용: 공간 · 시간 거리로 진하기) / attention lines (illustration: strength from space-time distance)
      if (sel) { const ks = sel.t - t0, a = V[ks];
        for (let k = 0; k < WIN; k++) D.frames[t0 + k].forEach((d) => { if (d === sel) return; const dd = D.d2(d, sel) + 60 * (d.t - sel.t) ** 2, wgt = Math.exp(-dd / (2 * 18 * 18));
          if (wgt < 0.03) return; ctx.strokeStyle = acc; ctx.globalAlpha = 0.15 + 0.85 * wgt; ctx.lineWidth = 1 + 3 * wgt; ctx.beginPath(); ctx.moveTo(a.X(sel.x), a.Y(sel.y)); ctx.lineTo(V[k].X(d.x), V[k].Y(d.y)); ctx.stroke(); ctx.globalAlpha = 1; }); }
      for (let k = 0; k < WIN; k++) D.frames[t0 + k].forEach((d) => { const v = V[k], on = d === sel, r = on ? 7 : 4.5;
        ctx.fillStyle = on ? CS.css("--warn") : "#e8ecf1"; ctx.beginPath(); ctx.arc(v.X(d.x), v.Y(d.y), r, 0, 7); ctx.fill();
        if (d.merged) CS.label(ctx, "2?", v.X(d.x) + 6, v.Y(d.y) - 5, { size: 11, weight: 800, color: "#ffd166", haloColor: "#000" });
        rects.push({ d, x: v.X(d.x), y: v.Y(d.y) }); });
    };
    st.canvas.addEventListener("click", (ev) => { const [px, py] = st.pos(ev); let best = null, bd = 400; rects.forEach((r) => { const q = (r.x - px) ** 2 + (r.y - py) ** 2; if (q < bd) { bd = q; best = r.d; } }); if (best) { sel = best; upd(); } });
    const r = CS.row(el);
    CS.slider(r, { label: t("창 시작", "window start"), min: 0, max: D.T - WIN, value: t0 }, (v) => { t0 = v; if (sel && (sel.t < t0 || sel.t >= t0 + WIN)) sel = null; upd(); });
    const ro = CS.el("p", "fig-note trk-read"); el.appendChild(ro);
    function upd() {
      ro.textContent = sel ? t(`고른 token의 특징: t = ${sel.t}, x = ${sel.x.toFixed(1)}, y = ${sel.y.toFixed(1)}, 크기 (반지름) = ${sel.r.toFixed(1)}. 선 = 이 token이 주로 보는 다른 token (그림용: 가까울수록 진하게).`,
        `Chosen token's features: t = ${sel.t}, x = ${sel.x.toFixed(1)}, y = ${sel.y.toFixed(1)}, size (radius) = ${sel.r.toFixed(1)}. Lines = the other tokens it mostly attends to (illustration: closer = stronger).`)
        : t("점 하나를 눌러 보세요. 창 안의 token 수는 frame마다 다르고 (분열, 빠짐, 합쳐짐), transformer는 그 수에 상관없이 모두를 한 번에 본다.", "Tap a dot. The number of tokens per frame varies (division, misses, merges); the transformer takes them all at once, whatever the count.");
      st.redraw();
    }
    sel = D.frames[t0 + 2].find((d) => d.ids.includes(1)) || null; upd();
  });

  /* ---------- assoc: association matrix와 parental softmax ---------- */
  CS.reg("assoc", (el) => {
    let tt = 7, mode = "soft";
    const wide = (w) => w >= 700;
    const geo = (w) => { const ow = wide(w) ? Math.round(w * 0.42) : w, oh = ow * 0.625, mw = wide(w) ? w - ow - 20 : w, cs = Math.min(42, (mw - 60) / 9);
      return { ow, oh, cs, mx: wide(w) ? ow + 20 + 52 : 52, my: wide(w) ? 44 : oh + 20 + 44, h: wide(w) ? Math.max(oh, 44 + 9 * cs + 30) : oh + 20 + 44 + 9 * cs + 30 }; };
    const st = CS.stage(el, { aspect: (w) => geo(w).h / w, max: 980 });
    st.draw = (ctx, w) => {
      const g = geo(w), A = D.frames[tt], B = D.frames[tt + 1], acc = CS.css("--acc"), ink = CS.css("--ink"), sub2 = CS.css("--sub"), warn = CS.css("--warn"), mut = CS.css("--muted");
      // 자식마다 부모 확률 (Δt = 1만 보여 줌) / parent probabilities per child (only Δt = 1 shown)
      const PP = B.map((b) => parentP(b, 1));
      const val = (i, j) => { const e = PP[j].list.find((c) => c.parent === A[i]); return e ? (mode === "soft" ? e.P : e.raw) : 0; };
      // 두 frame 겹쳐 그리기 + 자식마다 가장 큰 부모 / overlay + each child's best parent
      const v = D.view([0, 0, D.W, D.H], [0, 0, g.ow, g.oh]);
      ctx.fillStyle = CS.css("--wash"); ctx.fillRect(v.ox, v.oy, v.w, v.h);
      B.forEach((b, j) => { let bi = -1, bp = 0; A.forEach((a, i) => { const p = val(i, j); if (p > bp) { bp = p; bi = i; } });
        if (bi >= 0 && bp > 0.5) D.arrow(ctx, v.X(A[bi].x), v.Y(A[bi].y), v.X(b.x), v.Y(b.y), D.linkOK(A[bi], b) ? CS.css("--ok") : CS.css("--bad"), 2.5, 7); });
      A.forEach((a, i) => { ctx.fillStyle = sub2; ctx.beginPath(); ctx.arc(v.X(a.x), v.Y(a.y), 4.5, 0, 7); ctx.fill(); CS.label(ctx, String(i + 1), v.X(a.x) - 6, v.Y(a.y) - 5, { align: "right", size: 12, weight: 800, color: sub2 }); });
      B.forEach((b, j) => { ctx.strokeStyle = acc; ctx.lineWidth = 2; ctx.strokeRect(v.X(b.x) - 4.5, v.Y(b.y) - 4.5, 9, 9); CS.label(ctx, LET[j], v.X(b.x) + 7, v.Y(b.y) + 13, { size: 12, weight: 800, color: acc }); });
      CS.label(ctx, `frame ${tt} (●) → ${tt + 1} (□)`, v.ox + 8, v.oy + 18, { size: 13, weight: 700, color: ink });
      // matrix: 행 = 부모 후보 + '부모 없음', 열 = 자식 / rows = candidate parents + 'no parent', columns = children
      const rl = [...A.map((_, i) => String(i + 1)), t("없음", "none")], cl = B.map((_, j) => LET[j]);
      D.grid(ctx, g.mx, g.my, g.cs, rl, cl, (i, j) => {
        const p = i < A.length ? val(i, j) : (mode === "soft" ? PP[j].none : null);
        if (p == null) return {};
        const best = mode === "soft" && p === Math.max(PP[j].none, ...A.map((_, k) => val(k, j)));
        return { text: p < 0.005 ? "" : p.toFixed(2), fill: i < A.length ? acc : warn, a: 0.08 + 0.85 * p, color: p > 0.55 ? "#fff" : ink, bold: best, outline: best ? ink : null };
      }, { size: 11.5, minText: 26, colColor: () => acc });
      const n = A.length, m = B.length;
      ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(g.mx - 2, g.my + n * g.cs); ctx.lineTo(g.mx + m * g.cs + 2, g.my + n * g.cs); ctx.stroke();
      CS.label(ctx, mode === "soft" ? t("열마다 합 = 1 (부모 + 없음)", "each column sums to 1 (parents + none)") : t("칸마다 따로 (sigmoid)", "each cell on its own (sigmoid)"), g.mx - 40, g.my + (n + 1) * g.cs + 20, { size: 12.5, weight: 700, color: sub2 });
      CS.label(ctx, t(`자식 = frame ${tt + 1}`, `children = frame ${tt + 1}`), g.mx + m * g.cs / 2, g.my - 26, { align: "center", size: 12, weight: 700, color: acc });
      ctx.save(); ctx.translate(g.mx - 38, g.my + n * g.cs / 2); ctx.rotate(-Math.PI / 2); CS.label(ctx, t(`부모 = frame ${tt}`, `parents = frame ${tt}`), 0, 0, { align: "center", size: 12, weight: 700, color: sub2 }); ctx.restore();
    };
    const r1 = CS.row(el);
    CS.slider(r1, { label: t("frame 쌍", "frame pair"), min: 0, max: D.T - 2, value: tt, fmt: (v) => `${v}→${v + 1}` }, (v) => { tt = v; upd(); });
    const r2 = CS.row(el);
    CS.buttons(r2, [["raw", t("점수 그대로", "Raw scores")], ["soft", "parental softmax"]], (k) => { mode = k; upd(); }, mode);
    const ro = CS.el("p", "fig-note trk-read"); el.appendChild(ro);
    function upd() {
      const B = D.frames[tt + 1], A = D.frames[tt];
      const multi = A.map((a, i) => B.filter((b) => { const e = parentP(b, 1).list.find((c) => c.parent === a); return e && e.P > 0.5; }).length).map((k, i) => [k, i]).filter(([k]) => k >= 2);
      ro.textContent = (multi.length ? t(`행 ${multi.map(([, i]) => i + 1).join(", ")}: 0.5를 넘는 자식이 둘 → 분열 후보. `, `Row ${multi.map(([, i]) => i + 1).join(", ")}: two children above 0.5 → a division candidate. `) : "")
        + t("parental softmax는 열 (자식) 안에서만 나눈다: 자식은 부모가 하나뿐이지만, 부모는 자식 둘을 가질 수 있다.", "The parental softmax normalises only within a column (child): a child has one parent, but a parent may have two children.");
      st.redraw();
    }
    upd();
  });

  /* ---------- glink: 영화 전체 greedy linking / greedy linking over the whole movie ---------- */
  // 후보 edge = (부모, 자식, P), P > 0.5만, 큰 것부터: 자식에 부모가 없고 부모의 자식이 2 미만 (같은 frame)일 때 받음
  // candidate edges = (parent, child, P), only P > 0.5, largest first: accepted if the child has no parent yet and the parent has fewer than 2 children (in one frame)
  function greedyAll() {
    const E = [];
    D.frames.forEach((F) => F.forEach((c) => parentP(c, 2).list.forEach((e) => { if (e.P > 0.5) E.push({ a: e.parent, b: c, P: e.P }); })));
    E.sort((p, q) => q.P - p.P);
    const par = new Map(), kids = new Map(), log = [];
    E.forEach((e) => {
      let why = null;
      if (par.has(e.b)) why = "child";
      else if ((kids.get(e.a) || []).length >= 2) why = "parent";
      else if ((kids.get(e.a) || []).some((k) => k.t !== e.b.t)) why = "frame";
      if (!why) { par.set(e.b, e.a); kids.set(e.a, [...(kids.get(e.a) || []), e.b]); }
      log.push({ ...e, ok: !why, why });
    });
    return log;
  }
  // 받은 edge → track (분열에서 끊김) / accepted edges → tracks (cut at divisions)
  function buildTracks(edges) {
    const par = new Map(), kids = new Map();
    edges.forEach((e) => { par.set(e.b, e.a); kids.set(e.a, [...(kids.get(e.a) || []), e.b]); });
    const all = D.frames.flat(), trackOf = new Map(), tracks = [];
    all.forEach((d) => {
      if (trackOf.has(d)) return;
      const p = par.get(d), startsHere = !p || (kids.get(p) || []).length > 1;
      if (!startsHere) return;
      const tr = { dets: [d], parentDet: p && (kids.get(p) || []).length > 1 ? p : null }; trackOf.set(d, tr); tracks.push(tr);
      let cur = d;
      while ((kids.get(cur) || []).length === 1) { cur = kids.get(cur)[0]; tr.dets.push(cur); trackOf.set(cur, tr); }
    });
    tracks.forEach((tr, k) => { const cnt = {}; tr.dets.forEach((d) => d.ids.forEach((x) => { cnt[x] = (cnt[x] || 0) + 1; }));
      tr.color = +Object.entries(cnt).sort((p, q) => q[1] - p[1])[0][0]; tr.t0 = tr.dets[0].t; tr.t1 = tr.dets[tr.dets.length - 1].t;
      tr.gaps = []; for (let i = 1; i < tr.dets.length; i++) for (let g2 = tr.dets[i - 1].t + 1; g2 < tr.dets[i].t; g2++) tr.gaps.push(g2); });
    const ORD = [1, 7, 8, 2, 3, 9, 6, 4, 5];
    tracks.sort((p, q) => p.t0 - q.t0 || ORD.indexOf(p.color) - ORD.indexOf(q.color));
    tracks.forEach((tr, k) => { tr.key = "T" + (k + 1); tr.label = tr.key; });
    tracks.forEach((tr) => { tr.parent = tr.parentDet ? trackOf.get(tr.parentDet).key : 0; });
    return { tracks, trackOf };
  }
  CS.reg("glink", (el) => {
    const LOG = greedyAll(), ACC = LOG.filter((e) => e.ok);
    let n = LOG.length, accT = 0;
    const wide = (w) => w >= 700;
    const geo = (w) => { const fw = wide(w) ? Math.round(w * 0.55) : w, fh = fw * 0.625; return { fw, fh, h: wide(w) ? Math.max(fh, 330) : fh + 16 + 330 }; };
    const st = CS.stage(el, { aspect: (w) => geo(w).h / w, max: 980 });
    st.draw = (ctx, w) => {
      const g = geo(w), shown = LOG.slice(0, n).filter((e) => e.ok), { tracks, trackOf } = buildTracks(shown);
      const v = D.view([0, 0, D.W, D.H], [0, 0, g.fw, g.fh]);
      ctx.fillStyle = "#0d1015"; ctx.fillRect(v.ox, v.oy, v.w, v.h);
      D.frames.flat().forEach((d) => { ctx.fillStyle = "rgba(230,234,240,.35)"; ctx.beginPath(); ctx.arc(v.X(d.x), v.Y(d.y), 2.2, 0, 7); ctx.fill(); });
      shown.forEach((e) => { const tr = trackOf.get(e.b); ctx.strokeStyle = D.col(tr ? tr.color : 1); ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(v.X(e.a.x), v.Y(e.a.y)); ctx.lineTo(v.X(e.b.x), v.Y(e.b.y)); ctx.stroke(); });
      const last = LOG[n - 1];
      if (last && n < LOG.length) { ctx.strokeStyle = last.ok ? "#fff" : "#ff6b6b"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(v.X(last.a.x), v.Y(last.a.y)); ctx.lineTo(v.X(last.b.x), v.Y(last.b.y)); ctx.stroke(); }
      // 분열 표시 / division marks
      tracks.filter((tr) => tr.parent).forEach((tr) => { const p = tr.parentDet, right = tr.parentDet.ids.some((x) => tr.dets[0].ids.some((y) => D.cells[y].parent === x));
        ctx.strokeStyle = right ? "#7ee2b8" : "#ff6b6b"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(v.X(p.x), v.Y(p.y), 9, 0, 7); ctx.stroke(); });
      CS.label(ctx, t(`받은 edge ${shown.length}개 / 후보 ${LOG.length}개`, `${shown.length} accepted edges / ${LOG.length} candidates`), 10, 20, { size: 13.5, weight: 700, color: "#fff", haloColor: "#000" });
      const tx = wide(w) ? g.fw + 18 : 0, ty = wide(w) ? 0 : g.fh + 16, tw = wide(w) ? w - g.fw - 18 : w, th = wide(w) ? g.h : 330;
      CS.label(ctx, t("greedy가 만든 lineage tree (색 = 정답 셀)", "Lineage tree from greedy (colour = true cell)"), tx + 4, ty + 14, { size: 13, weight: 700, color: CS.css("--sub") });
      const bad = tracks.filter((tr) => tr.parent && !tr.parentDet.ids.some((x) => tr.dets[0].ids.some((y) => D.cells[y].parent === x))).map((tr) => tr.key);
      D.tree(ctx, [tx, ty + 20, tw, th - 20], tracks.map((tr) => ({ key: tr.key, color: tr.color, t0: tr.t0, t1: tr.t1, parent: tr.parent, label: tr.label, gaps: tr.gaps })), { labelW: 34, warn: bad });
    };
    const r1 = CS.row(el);
    const sl = CS.slider(r1, { label: t("edge 순서", "edge order"), min: 0, max: LOG.length, value: n }, (v) => { lp.stop(); n = v; upd(); });
    const r2 = CS.row(el);
    const lp = CS.loop(el, (dt) => { accT += dt; if (accT > 0.18) { accT = 0; n++; sl.set(n); upd(); } return n < LOG.length; });
    CS.button(r2, t("▶ 큰 P부터 하나씩", "▶ One by one, largest P first"), () => { if (n >= LOG.length) n = 0; accT = 0; lp.start(); });
    const ro = CS.el("p", "fig-note trk-read"); el.appendChild(ro);
    const whyTxt = { child: t("자식에 이미 부모가 있음", "the child already has a parent"), parent: t("부모에 이미 자식 둘", "the parent already has two children"), frame: t("부모의 자식은 같은 frame이어야 함", "a parent's children must be in one frame") };
    function upd() {
      const e = LOG[n - 1];
      if (n >= LOG.length) {
        const { tracks } = buildTracks(ACC), divs = tracks.filter((tr) => tr.parent);
        const real = divs.filter((tr) => tr.parentDet.ids.some((x) => tr.dets[0].ids.some((y) => D.cells[y].parent === x))).length / 2, fake = divs.length / 2 - real;
        const gapOK = tracks.some((tr) => tr.gaps.includes(5) && tr.dets.some((d) => d.ids.includes(6)));
        const t4 = tracks.find((tr) => tr.t0 === 0 && tr.dets[0].ids.includes(4)), t5 = tracks.find((tr) => tr.t0 === 0 && tr.dets[0].ids.includes(5));
        const ended = [t4, t5].filter((tr) => tr && tr.t1 < 10);
        ro.textContent = t(`끝: track ${tracks.length}개, 분열 ${divs.length / 2}번 (진짜 ${real}, 가짜 ${fake}: 합쳐진 덩어리가 다시 둘로 나뉜 곳, 빨간 고리).`, `Done: ${tracks.length} tracks, ${divs.length / 2} division${divs.length / 2 === 1 ? "" : "s"} (${real} real, ${fake} fake: where the merged blob splits back into two, red ring).`)
          + (gapOK ? t(" 셀 6의 gap은 frame을 건너뛴 edge로 이어졌다.", " Cell 6's gap was bridged by a frame-skipping edge.") : "")
          + (ended.length === 2 ? t(` 셀 4와 5의 track은 둘 다 frame ${ended[0].t1}에서 끝나고, 합쳐진 덩어리는 새 track으로 시작한다 (부모 후보 둘이 확률을 나눠 가져 어느 쪽도 0.5를 넘지 못함).`,
              ` The tracks of cells 4 and 5 both end at frame ${ended[0].t1}, and the merged blob starts as a new track (its two candidate parents share the probability, so neither passes 0.5).`)
            : ended.length === 1 ? t(` 셀 ${ended[0].dets[0].ids[0]}의 track은 합쳐지기 전 frame ${ended[0].t1}에서 끝난다.`, ` Cell ${ended[0].dets[0].ids[0]}'s track ends at frame ${ended[0].t1}, before the merge.`) : "");
      } else if (e) ro.textContent = `${n}. frame ${e.a.t}→${e.b.t}, P = ${e.P.toFixed(2)}: ` + (e.ok ? t("받음", "accepted") : t("버림 (", "rejected (") + whyTxt[e.why] + ")");
      else ro.textContent = t("아직 edge 없음. ▶를 누르세요.", "No edges yet. Press ▶.");
      st.redraw();
    }
    upd();
  });

  /* ---------- table5: 논문 숫자 / the paper's numbers ---------- */
  CS.reg("table5", (el) => {
    const V = [[t("greedy", "greedy"), 28.4, 23.0], ["ILP", 18.8, 14.8]];
    const st = CS.stage(el, { aspect: (w) => (w >= 600 ? 200 : 250) / w, max: 760 });
    st.draw = (ctx, w, h) => {
      const acc = CS.css("--acc"), mut = CS.css("--muted"), ink = CS.css("--ink"), sub2 = CS.css("--sub");
      const lab = w >= 600 ? 90 : 64, X = (v) => lab + v / 32 * (w - lab - 60), bh = Math.min(28, (h - 60) / 5);
      let y = 18;
      V.forEach(([name, a, b]) => {
        CS.label(ctx, name, lab - 10, y + bh + 4, { align: "right", size: 14, weight: 800, color: ink });
        [[a, t("parental softmax 없이", "without parental softmax"), mut], [b, t("parental softmax", "with parental softmax"), acc]].forEach(([val, txt, c], k) => {
          const yy = y + k * (bh + 4); D.tint(ctx, c, k ? 0.9 : 0.45, lab, yy, X(val) - lab, bh);
          CS.label(ctx, val.toFixed(1), X(val) + 6, yy + bh / 2 + 5, { size: 13.5, weight: 800, color: ink });
          CS.label(ctx, txt, lab + 6, yy + bh / 2 + 5, { size: 12, weight: 700, color: k ? "#fff" : ink, halo: false });
        });
        y += 2 * (bh + 4) + 16;
      });
      CS.label(ctx, t("AOGM (작을수록 좋음) · Bacteria test set · 정답 detection 사용", "AOGM (lower is better) · Bacteria test set · ground-truth detections"), lab, y + 8, { size: 12, weight: 600, color: sub2 });
    };
    st.redraw();
  });
})();
