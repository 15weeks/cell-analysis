/* Cell tracking 5 · Ultrack 그림 / figures
   hier: 붙은 셀 4, 5 둘레의 경계 지도 → 약한 경계부터 지워 만드는 segment hierarchy (cut 높이 slider)
   pick: 'branch마다 level 하나만' 규칙 (node를 눌러 고르기, 겹치면 경고)
   time: frame 8–13에서 한 cut 높이 vs 이웃 frame 겹침 (IoU) 합이 가장 큰 선택 (dynamic programming으로 정확히)
   hier: the boundary map around touching cells 4 and 5 → the segment hierarchy built by removing the weakest boundaries first (cut-height slider)
   pick: the 'one level per branch' rule (tap nodes to choose; overlaps are flagged)
   time: frames 8–13, one cut height vs the choice with the largest summed overlap (IoU) with neighbouring frames (solved exactly by dynamic programming) */
"use strict";
(() => {
  const { t } = CS, D = TRK;
  const BOX = [110, 72, 146, 98], PX = 3, GW = (BOX[2] - BOX[0]) * PX, GH = (BOX[3] - BOX[1]) * PX;
  const FR = [8, 9, 10, 11, 12, 13];
  // 경계 세기 (합성 경계 지도의 값): 4–5 사이 접촉 경계, 그리고 한 셀 안의 가짜 경계 (frame마다 다르게 나타남)
  // boundary strengths (values of the synthetic boundary map): the 4–5 contact boundary, and a false boundary inside one cell (appearing in different frames)
  const CONTACT = { 10: 0.33, 11: 0.2, 12: 0.7 }, CONTACT_DEF = 0.75;
  const SPUR = { 10: { id: 4, ang: 1.25, s: 0.24 }, 12: { id: 5, ang: -0.4, s: 0.28 } };

  // pixel → 세계 좌표 / pixel → world coordinates
  const wx = (i) => BOX[0] + ((i % GW) + 0.5) / PX, wy = (i) => BOX[1] + (((i / GW) | 0) + 0.5) / PX;
  // 타원 안쪽 정도 (≤ 1이면 안) / ellipse test (inside when ≤ 1)
  function q(c, tt, x, y) { const [cx, cy] = c.pos[tt], r = c.r[tt], a = c.ang, dx = x - cx, dy = y - cy;
    const u = (dx * Math.cos(a) + dy * Math.sin(a)) / (1.15 * r), v = (-dx * Math.sin(a) + dy * Math.cos(a)) / (0.88 * r); return u * u + v * v; }

  // frame 하나: 잎 (leaf) 조각, 인접 경계 세기, hierarchy / one frame: leaf pieces, adjacent boundary strengths, the hierarchy
  const CACHE = {};
  function frame(tt) {
    if (CACHE[tt]) return CACHE[tt];
    const N = GW * GH, leafOf = new Int8Array(N).fill(-1), leaves = [];
    const sp = SPUR[tt];
    const leafIdx = (key, cell) => { let k = leaves.findIndex((l) => l.key === key); if (k < 0) { k = leaves.length; leaves.push({ key, cell, pix: [] }); } return k; };
    for (let i = 0; i < N; i++) {
      const x = wx(i), y = wy(i), a = q(D.cells[4], tt, x, y), b = q(D.cells[5], tt, x, y);
      if (a > 1 && b > 1) continue;
      const cell = a <= b ? 4 : 5;
      let key = String(cell);
      if (sp && sp.id === cell) { const [cx, cy] = D.cells[cell].pos[tt]; key += ((x - cx) * Math.cos(sp.ang) + (y - cy) * Math.sin(sp.ang)) < 0 ? "a" : "b"; }
      const k = leafIdx(key, cell); leafOf[i] = k; leaves[k].pix.push(i);
    }
    leaves.sort((p, r) => p.key.localeCompare(r.key));
    leaves.forEach((l, k) => l.pix.forEach((i) => { leafOf[i] = k; }));
    // 인접한 잎 쌍과 세기 / adjacent leaf pairs and their strengths
    const adj = {};
    for (let i = 0; i < N; i++) { const a = leafOf[i]; if (a < 0) continue; const x = i % GW;
      [x < GW - 1 ? i + 1 : -1, i + GW < N ? i + GW : -1].forEach((j) => { if (j < 0) return; const b = leafOf[j]; if (b < 0 || b === a) return;
        const key = Math.min(a, b) + "-" + Math.max(a, b); adj[key] = leaves[a].cell === leaves[b].cell ? sp.s : (CONTACT[tt] || CONTACT_DEF); }); }
    // hierarchy: 가장 약한 경계부터 합친다 / hierarchy: merge across the weakest boundary first
    const nodes = leaves.map((l, k) => ({ id: k, name: l.key, leaves: [k], h: 0, kids: [], cells: [l.cell], full: !/[ab]$/.test(l.key) }));
    let active = nodes.map((n) => n.id);
    const strength = (A, B) => { let s = Infinity; A.leaves.forEach((a) => B.leaves.forEach((b) => { const v = adj[Math.min(a, b) + "-" + Math.max(a, b)]; if (v != null) s = Math.min(s, v); })); return s; };
    for (;;) {
      let best = null;
      for (let i = 0; i < active.length; i++) for (let j = i + 1; j < active.length; j++) { const s = strength(nodes[active[i]], nodes[active[j]]); if (s < Infinity && (!best || s < best[2])) best = [active[i], active[j], s]; }
      if (!best) break;
      const [a, b, s] = best, A = nodes[a], B = nodes[b], cells = [...new Set([...A.cells, ...B.cells])].sort();
      const n = { id: nodes.length, leaves: [...A.leaves, ...B.leaves], h: s, kids: [a, b], cells, full: true, name: cells.join("+") };
      A.parent = n.id; B.parent = n.id; nodes.push(n);
      active = active.filter((k) => k !== a && k !== b).concat([n.id]);
    }
    nodes.forEach((n) => { n.pix = n.leaves.flatMap((k) => leaves[k].pix); n.set = new Set(n.pix); });
    const anc = (n) => { const out = []; let p = n.parent; while (p != null) { out.push(p); p = nodes[p].parent; } return out; };
    nodes.forEach((n) => { n.anc = anc(n); });
    const roots = nodes.filter((n) => n.parent == null);
    CACHE[tt] = { tt, leafOf, leaves, adj, nodes, roots };
    return CACHE[tt];
  }
  const iou = (A, B) => { let inter = 0; A.pix.forEach((i) => { if (B.set.has(i)) inter++; }); return inter / (A.pix.length + B.pix.length - inter); };
  // 한 cut 높이 h에서의 segment = h보다 약한 경계만 지운 뒤의 덩어리 / segments at cut height h = pieces after removing only boundaries weaker than h
  const cutAt = (F, h) => F.nodes.filter((n) => n.h < h && (n.parent == null || F.nodes[n.parent].h >= h));
  // 겹치지 않는 선택 (한 branch에 level 하나) 모두 / every non-overlapping selection (one level per branch)
  function antichains(F) {
    const out = [], ns = F.nodes;
    const rec = (k, cur) => { if (k === ns.length) { out.push(cur.slice()); return; } rec(k + 1, cur);
      const n = ns[k]; if (!cur.some((c) => n.anc.includes(c.id) || c.anc.includes(n.id))) { cur.push(n); rec(k + 1, cur); cur.pop(); } };
    rec(0, []); return out;
  }
  const PEN = 0.3;   // track이 창 안에서 시작하거나 끝나는 penalty / penalty for a track starting or ending inside the window
  // 이웃 frame 두 선택 사이 점수: 한 대 한 연결의 IoU 합 − 연결 없는 조각마다 penalty (가장 좋은 연결로)
  // score between the selections of two neighbouring frames: summed IoU of one-to-one links − a penalty per unlinked piece (best linking)
  function pairScore(A, B) {
    let best = { v: -(A.length + B.length) * PEN, links: [] };
    const rec = (i, usedB, links, v) => {
      if (i === A.length) { const val = v - PEN * (A.length - links.length) - PEN * (B.length - links.length); if (val > best.v) best = { v: val, links: links.slice() }; return; }
      rec(i + 1, usedB, links, v);
      B.forEach((b, j) => { if (usedB & (1 << j)) return; const w = iou(A[i], b); if (w <= 0) return; links.push([i, j, w]); rec(i + 1, usedB | (1 << j), links, v + w); links.pop(); });
    };
    rec(0, 0, [], 0); return best;
  }
  // dynamic programming: frame마다 선택 하나, 이웃 쌍 점수 합이 가장 큰 것 (ILP와 같은 답) / dynamic programming: one selection per frame, largest summed pair score (same answer as the ILP)
  function bestOverTime() {
    const opts = FR.map((tt) => antichains(frame(tt)));
    let V = opts[0].map(() => ({ v: 0, path: [] }));
    for (let k = 1; k < FR.length; k++) {
      V = opts[k].map((S) => { let best = null; opts[k - 1].forEach((P, i) => { const v = V[i].v + pairScore(P, S).v; if (!best || v > best.v) best = { v, path: [...V[i].path, i] }; }); return best; });
    }
    let bi = 0; V.forEach((x, i) => { if (x.v > V[bi].v) bi = i; });
    const idx = [...V[bi].path, bi];
    return { sel: idx.map((i, k) => opts[k][i]), v: V[bi].v, n: opts.reduce((p, o) => p * o.length, 1) };
  }
  const scoreOf = (sel) => sel.slice(1).reduce((s, S, k) => s + pairScore(sel[k], S).v, 0);

  /* ---------- 그리기 / drawing ---------- */
  const nodeColor = (n) => (n.cells.length > 1 ? CS.css("--warn") : D.col(n.cells[0]));
  // 영역 그림: 바탕, foreground, 고른 조각 색, 경계 지도 / region picture: background, foreground, chosen pieces, boundary map
  function region(ctx, F, X, Y, s, sel = [], o = {}) {
    const c = document.createElement("canvas"); c.width = GW; c.height = GH;
    const g = c.getContext("2d"), im = g.createImageData(GW, GH), d = im.data;
    const owner = new Int16Array(GW * GH).fill(-1); sel.forEach((n, k) => n.pix.forEach((i) => { owner[i] = k; }));
    const rgb = sel.map((n) => (n.cells.length > 1 ? [234, 140, 60] : CS.cellRGB(n.cells[0])));
    for (let i = 0; i < GW * GH; i++) {
      let v = [13, 16, 21];
      if (F.leafOf[i] >= 0) v = owner[i] >= 0 ? rgb[owner[i]].map((x) => x * 0.85) : [120, 126, 134];
      // 경계 지도: 다른 잎과 맞닿은 pixel / boundary map: pixels touching another leaf
      const a = F.leafOf[i];
      if (a >= 0) { const x = i % GW; const nb = [x > 0 ? i - 1 : -1, x < GW - 1 ? i + 1 : -1, i - GW, i + GW];
        let s2 = 0; nb.forEach((j) => { if (j < 0 || j >= GW * GH) return; const b = F.leafOf[j]; if (b >= 0 && b !== a) s2 = Math.max(s2, F.adj[Math.min(a, b) + "-" + Math.max(a, b)] || 0); });
        if (s2 > 0) { const w = o.hideEdges ? 0 : 0.25 + 0.75 * s2; v = v.map((x) => x * (1 - w) + 255 * w); } }
      d[4 * i] = v[0]; d[4 * i + 1] = v[1]; d[4 * i + 2] = v[2]; d[4 * i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    CS.blit(ctx, c, X, Y, GW * s, GH * s);
    // 고른 조각 윤곽 / outlines of the chosen pieces
    sel.forEach((n, k) => { ctx.fillStyle = "#fff"; let sx = 0, sy = 0; n.pix.forEach((i) => { sx += i % GW; sy += (i / GW) | 0; });
      if (o.labels !== false) CS.label(ctx, n.name, X + (sx / n.pix.length + 0.5) * s, Y + (sy / n.pix.length + 0.5) * s + 5, { align: "center", size: o.size || 14, weight: 800, color: "#fff", haloColor: "#000" }); });
  }
  // hierarchy tree 그림 (dendrogram): 잎은 아래, 높이 = 합쳐지는 경계 세기 / dendrogram: leaves at the bottom, height = boundary strength at the merge
  function dendro(ctx, F, X, Y, Wd, Hd, o = {}) {
    const leaves = F.nodes.filter((n) => !n.kids.length), order = [];
    const visit = (n) => { if (!n.kids.length) order.push(n); else n.kids.forEach((k) => visit(F.nodes[k])); };
    F.roots.forEach(visit);
    const lx = {}; order.forEach((n, k) => { lx[n.id] = X + (k + 0.5) * Wd / order.length; });
    const posX = (n) => (n.kids.length ? n.kids.reduce((s, k) => s + posX(F.nodes[k]), 0) / n.kids.length : lx[n.id]);
    const yOf = (h) => Y + Hd - 28 - h * (Hd - 46);
    const hits = [], mut = CS.css("--muted"), ink = CS.css("--ink");
    if (o.axis) { [0, 0.5, 1].forEach((h) => { CS.label(ctx, h.toFixed(1), X - 6, yOf(h) + 4, { align: "right", size: 11, weight: 500, color: mut, halo: false }); });
      ctx.strokeStyle = CS.css("--line"); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X, yOf(0)); ctx.lineTo(X, yOf(1)); ctx.stroke(); }
    F.nodes.forEach((n) => n.kids.forEach((k) => { const c = F.nodes[k]; ctx.strokeStyle = mut; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(posX(c), yOf(c.h)); ctx.lineTo(posX(c), yOf(n.h)); ctx.lineTo(posX(n), yOf(n.h)); ctx.stroke(); }));
    if (o.cut != null) { ctx.save(); ctx.setLineDash([6, 4]); ctx.strokeStyle = CS.css("--acc"); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X, yOf(o.cut)); ctx.lineTo(X + Wd, yOf(o.cut)); ctx.stroke(); ctx.restore();
      CS.label(ctx, "cut", X + Wd, yOf(o.cut) - 5, { align: "right", size: 11.5, weight: 700, color: CS.css("--acc") }); }
    const rr = o.r || 9;
    F.nodes.forEach((n) => {
      const x = posX(n), y = yOf(n.h), on = (o.sel || []).includes(n), bad = (o.bad || []).includes(n);
      ctx.fillStyle = on ? nodeColor(n) : CS.css("--card"); ctx.strokeStyle = bad ? CS.css("--bad") : on ? ink : nodeColor(n); ctx.lineWidth = bad ? 3.5 : 2.2;
      ctx.beginPath(); ctx.arc(x, y, rr, 0, 7); ctx.fill(); ctx.stroke();
      CS.label(ctx, n.name, x, y + rr + 13, { align: "center", size: o.size || 12.5, weight: 800, color: ink });
      hits.push({ n, x, y, r: rr + 8 });
    });
    return hits;
  }

  /* ---------- hier: hierarchy와 cut 높이 / the hierarchy and the cut height ---------- */
  CS.reg("hier", (el) => {
    let tt = 10, h = 0.35;
    const wide = (w) => w >= 640;
    const geo = (w) => { const iw = wide(w) ? Math.round(w * 0.5) : w, s = iw / GW, ih = GH * s; return { iw, ih, s, h: wide(w) ? Math.max(ih, 280) : ih + 14 + 250 }; };
    const st = CS.stage(el, { aspect: (w) => geo(w).h / w, max: 900 });
    st.draw = (ctx, w) => {
      const g = geo(w), F = frame(tt), sel = cutAt(F, h);
      region(ctx, F, 0, 0, g.s, sel);
      CS.label(ctx, `frame ${tt}`, 8, 20, { size: 13.5, weight: 700, color: "#fff", haloColor: "#000" });
      const tx = wide(w) ? g.iw + 50 : 40, ty = wide(w) ? 0 : g.ih + 14, tw = wide(w) ? w - g.iw - 60 : w - 50, th = wide(w) ? g.h : 250;
      CS.label(ctx, t("경계 세기 (합쳐지는 높이)", "boundary strength (merge height)"), tx - 36, ty + 14, { size: 12.5, weight: 700, color: CS.css("--sub") });
      dendro(ctx, F, tx, ty + 22, tw, th - 22, { axis: true, cut: h, sel });
    };
    const r1 = CS.row(el);
    CS.buttons(r1, FR.map((f) => [f, `frame ${f}`]), (k) => { tt = k; upd(); }, tt);
    const r2 = CS.row(el);
    CS.slider(r2, { label: t("cut 높이", "cut height"), min: 0.05, max: 0.95, step: 0.01, value: h, fmt: (v) => v.toFixed(2) }, (v) => { h = v; upd(); });
    const ro = CS.el("p", "fig-note trk-read"); el.appendChild(ro);
    function upd() {
      const F = frame(tt), sel = cutAt(F, h);
      ro.textContent = t(`이 cut에서 조각 ${sel.length}개: ${sel.map((n) => n.name).join(", ")}. cut보다 약한 경계 (흰 선이 흐린 곳)는 지워져 양쪽이 한 조각이 된다.`,
        `${sel.length} piece${sel.length === 1 ? "" : "s"} at this cut: ${sel.map((n) => n.name).join(", ")}. Boundaries weaker than the cut (the faint white lines) are removed, so both sides become one piece.`);
      st.redraw();
    }
    upd();
  });

  /* ---------- pick: branch마다 level 하나 / one level per branch ---------- */
  CS.reg("pick", (el) => {
    const F = frame(10);
    let sel = [F.nodes.find((n) => n.name === "4"), F.nodes.find((n) => n.name === "5")].filter(Boolean), hits = [];
    const wide = (w) => w >= 640;
    const geo = (w) => { const iw = wide(w) ? Math.round(w * 0.45) : w, s = iw / GW, ih = GH * s; return { iw, ih, s, h: wide(w) ? Math.max(ih, 260) : ih + 14 + 230 }; };
    const st = CS.stage(el, { aspect: (w) => geo(w).h / w, max: 900 });
    const conflicts = () => sel.filter((a) => sel.some((b) => b !== a && (a.anc.includes(b.id) || b.anc.includes(a.id))));
    st.draw = (ctx, w) => {
      const g = geo(w), bad = conflicts();
      region(ctx, F, 0, 0, g.s, bad.length ? [] : sel);
      if (bad.length) { ctx.fillStyle = "rgba(198,40,40,.35)"; const c = new Set(bad.flatMap((n) => n.pix)); c.forEach((i) => ctx.fillRect((i % GW) * g.s, ((i / GW) | 0) * g.s, g.s + 0.5, g.s + 0.5));
        CS.label(ctx, t("겹침!", "overlap!"), g.iw / 2, g.ih / 2, { align: "center", size: 22, weight: 800, color: "#fff", haloColor: "#000" }); }
      const tx = wide(w) ? g.iw + 30 : 10, ty = wide(w) ? 0 : g.ih + 14, tw = wide(w) ? w - g.iw - 40 : w - 20, th = wide(w) ? g.h : 230;
      CS.label(ctx, t("node를 눌러 고르기 / 빼기", "tap nodes to choose / drop"), tx, ty + 14, { size: 12.5, weight: 700, color: CS.css("--sub") });
      hits = dendro(ctx, F, tx, ty + 22, tw, th - 22, { sel, bad, r: 13, size: 13.5 });
    };
    st.canvas.addEventListener("click", (ev) => { const [px, py] = st.pos(ev); const hh = hits.find((h) => (h.x - px) ** 2 + (h.y - py) ** 2 <= h.r * h.r); if (!hh) return;
      sel = sel.includes(hh.n) ? sel.filter((n) => n !== hh.n) : [...sel, hh.n]; upd(); });
    const r = CS.row(el);
    const pre = (names) => names.map((nm) => F.nodes.find((n) => n.name === nm)).filter(Boolean);
    CS.button(r, "4+5", () => { sel = pre(["4+5"]); upd(); }, true);
    CS.button(r, "4, 5", () => { sel = pre(["4", "5"]); upd(); }, true);
    CS.button(r, "4a, 4b, 5", () => { sel = pre(["4a", "4b", "5"]); upd(); }, true);
    CS.button(r, "4, 4a", () => { sel = pre(["4", "4a"]); upd(); }, true);
    CS.button(r, t("모두 빼기", "Clear"), () => { sel = []; upd(); }, true);
    const ro = CS.el("p", "fig-note trk-read"); el.appendChild(ro);
    function upd() {
      const bad = conflicts();
      ro.textContent = bad.length ? t(`안 됨: ${bad.map((n) => n.name).join("와 ")}는 한 branch 위의 두 level이다 (작은 조각이 큰 조각 안에 들어 있다). 같은 pixel이 두 셀이 될 수는 없다.`, `Not allowed: ${bad.map((n) => n.name).join(" and ")} are two levels of one branch (the small piece lies inside the big one). One pixel cannot belong to two cells.`)
        : t(`됨: ${sel.length ? sel.map((n) => n.name).join(", ") : "아무것도 안 고름"}. leaf에서 root로 가는 길마다 고른 node가 많아야 하나다.`, `Allowed: ${sel.length ? sel.map((n) => n.name).join(", ") : "nothing chosen"}. On every path from a leaf to the root, at most one node is chosen.`);
      st.redraw();
    }
    upd();
  });

  /* ---------- time: 시간이 고른다 / time chooses ---------- */
  CS.reg("time", (el) => {
    const BEST = bestOverTime();
    let mode = "best", h = 0.35;
    const wide = (w) => w >= 700;
    const geo = (w) => { const cols = wide(w) ? 6 : 3, gap = 8, pw = (w - gap * (cols - 1)) / cols, s = pw / GW, ph = GH * s, th = wide(w) ? 120 : 110, rows = 6 / cols;
      return { cols, gap, pw, s, ph, th, h: rows * (ph + th + 26) }; };
    const st = CS.stage(el, { aspect: (w) => geo(w).h / w, max: 980 });
    const selNow = () => (mode === "best" ? BEST.sel : FR.map((tt) => cutAt(frame(tt), h)));
    st.draw = (ctx, w) => {
      const g = geo(w), S = selNow();
      FR.forEach((tt, k) => {
        const X = (k % g.cols) * (g.pw + g.gap), Y = Math.floor(k / g.cols) * (g.ph + g.th + 26), F = frame(tt);
        region(ctx, F, X, Y, g.s, S[k], { size: g.pw > 140 ? 13 : 11 });
        CS.label(ctx, `frame ${tt}`, X + 5, Y + 15, { size: 12, weight: 700, color: "#fff", haloColor: "#000" });
        dendro(ctx, F, X + 4, Y + g.ph + 4, g.pw - 8, g.th, { sel: S[k], r: 7, size: 11, cut: mode === "cut" ? h : null });
        // 이웃 frame과의 연결 IoU / IoU of the links to the next frame
        if (k < FR.length - 1 && (k + 1) % g.cols !== 0) { const ps = pairScore(S[k], S[k + 1]);
          CS.label(ctx, ps.links.map((l) => l[2].toFixed(2)).join(" · ") || "–", X + g.pw + g.gap / 2, Y + g.ph + g.th + 20, { align: "center", size: 11, weight: 700, color: CS.css("--acc"), halo: false }); }
      });
    };
    const r1 = CS.row(el);
    CS.buttons(r1, [["cut", t("한 cut 높이를 모든 frame에", "One cut height for every frame")], ["best", t("Ultrack식: 시간 겹침 합 최대", "Ultrack-style: largest overlap over time")]], (k) => { mode = k; upd(); }, mode);
    const r2 = CS.row(el);
    CS.slider(r2, { label: t("cut 높이", "cut height"), min: 0.05, max: 0.95, step: 0.01, value: h, fmt: (v) => v.toFixed(2) }, (v) => { h = v; if (mode !== "cut") { mode = "cut"; } upd(); });
    const ro = CS.el("p", "fig-note trk-read"); el.appendChild(ro);
    function upd() {
      [...r1.querySelectorAll("button")].forEach((b, i) => b.classList.toggle("on", (i === 0) === (mode === "cut")));
      const S = selNow(), sc = scoreOf(S), list = S.map((s, k) => `${FR[k]}: ${s.map((n) => n.name).join(", ") || "–"}`).join(" | ");
      ro.textContent = (mode === "best" ? t(`가능한 조합 ${BEST.n.toLocaleString()}개 중 가장 좋은 것 (dynamic programming으로 정확히). `, `The best of ${BEST.n.toLocaleString()} possible combinations (exact, by dynamic programming). `)
        : t(`cut ${h.toFixed(2)}을 모든 frame에. `, `Cut ${h.toFixed(2)} in every frame. `)) + t(`점수 ${sc.toFixed(2)} (= 연결 IoU 합 − 0.3 × 창 안에서 시작 · 끝나는 조각). `, `Score ${sc.toFixed(2)} (= summed link IoU − 0.3 × pieces that start or end inside the window). `) + list;
      st.redraw();
    }
    upd();
  });
})();
