/* Cell tracking 단계 공통: 합성 movie (seed 고정)와 계산 · 그리기 도구
   Cell-tracking stage, shared: the synthetic movie (fixed seed) plus computation and drawing helpers
   쓰는 page / used by: trk1.js … trk5.js (cs.js 다음에 읽는다 / loaded after cs.js)
   movie: 160 × 100 단위 장, frame 16장 (0–15), 셀 9개 (분열 1, 가까이 지나감 1, 빠진 detection 1, 붙어서 합쳐진 쌍 1, 들어옴 1, 나감 1)
   movie: a 160 × 100 field, 16 frames (0–15), 9 cells (1 division, 1 close pass, 1 missed detection, 1 touching pair merged, 1 entering, 1 leaving) */
"use strict";
const TRK = (() => {
  // mulberry32: seed 하나로 늘 같은 random number / mulberry32: the same random numbers from one seed
  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const rnd = mulberry32(20261218);
  // normal distribution random number (Box–Muller) / normal random numbers (Box–Muller)
  const gauss = () => { let u = 0; while (!u) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); };
  const W = 160, H = 100, T = 16;

  // 꺾은선 경로: [[t, x, y], ...] 사이를 직선으로 / piecewise-linear path through [[t, x, y], ...]
  const keys = (K) => (t) => {
    for (let i = 0; i < K.length - 1; i++) { const [t0, x0, y0] = K[i], [t1, x1, y1] = K[i + 1];
      if (t <= t1) { const f = (t - t0) / (t1 - t0); return [x0 + (x1 - x0) * f, y0 + (y1 - y0) * f]; } }
    const L = K[K.length - 1]; return [L[1], L[2]];
  };
  // 정답 셀: id, 부모, 처음 · 마지막 frame, 경로, 반지름, 타원 방향
  // true cells: id, parent, first and last frame, path, radius, ellipse angle
  const DEF = [
    { id: 1, t0: 0, t1: 7, p: (t) => [22 + 2.5 * t, 30 + 0.6 * Math.sin(t)], r: (t) => 5 + 0.17 * t, ang: 0.3 },
    { id: 2, t0: 0, t1: 15, p: (t) => [10 + 8 * t, 62], r: () => 4, ang: 0 },
    { id: 3, t0: 0, t1: 15, p: (t) => [67, 59 - 6 * (t - 6)], r: () => 4.2, ang: 1.4 },
    { id: 4, t0: 0, t1: 15, p: keys([[0, 100, 88], [9, 122, 86], [10, 123, 85.5], [11, 123.5, 85], [12, 124, 84.5], [15, 122, 77]]), r: () => 4.6, ang: 0.5 },
    { id: 5, t0: 0, t1: 15, p: keys([[0, 155, 80], [9, 131, 83], [10, 130.5, 83.5], [11, 131, 84], [12, 132, 85], [15, 140, 92]]), r: () => 4.4, ang: -0.4 },
    { id: 6, t0: 0, t1: 14, p: (t) => [110 + 3.3 * t, 30 - 1.5 * t], r: () => 4.5, ang: 0.9 },
    { id: 7, parent: 1, t0: 8, t1: 15, p: (t) => [22 + 2.5 * t, 26 - 2 * (t - 8)], r: (t) => 4 + 0.08 * (t - 8), ang: 0.2 },
    { id: 8, parent: 1, t0: 8, t1: 15, p: (t) => [22 + 2.5 * t, 34 + 2 * (t - 8)], r: (t) => 4 + 0.08 * (t - 8), ang: -0.3 },
    { id: 9, t0: 3, t1: 15, p: (t) => [3 + 4 * (t - 3), 82 + 0.4 * (t - 3)], r: () => 4.3, ang: 0.1 },
  ];
  const MISS = { 6: [5] };            // 셀 6은 frame 5에서 detection이 빠짐 / cell 6 is missed in frame 5
  const MERGED = [10, 11];             // 셀 4, 5가 한 detection으로 합쳐지는 frame / frames where cells 4 and 5 become one detection
  const PAIR = [4, 5];

  // 정답 위치 = 경로 + 작은 흔들림 / true position = path + a small wiggle
  const cells = {};
  DEF.forEach((d) => {
    const c = { id: d.id, parent: d.parent || 0, t0: d.t0, t1: d.t1, ang: d.ang, pos: {}, r: {} };
    for (let t = d.t0; t <= d.t1; t++) { const [x, y] = d.p(t); c.pos[t] = [x + 0.3 * gauss(), y + 0.3 * gauss()]; c.r[t] = d.r(t); }
    cells[d.id] = c;
  });
  const ids = DEF.map((d) => d.id);
  const alive = (id, t) => t >= cells[id].t0 && t <= cells[id].t1;

  // frame마다 detection (detector 출력): 위치에 noise, 빠짐과 합쳐짐 포함; 왼쪽 → 오른쪽 순서로 번호
  // detections per frame (the detector output): noisy positions, with the miss and the merge; numbered left to right
  const frames = [];
  for (let t = 0; t < T; t++) {
    const L = [];
    ids.forEach((id) => {
      if (!alive(id, t) || (MISS[id] || []).includes(t)) return;
      if (MERGED.includes(t) && PAIR.includes(id)) return;
      const [x, y] = cells[id].pos[t];
      L.push({ x: x + 0.3 * gauss(), y: y + 0.3 * gauss(), r: cells[id].r[t], ids: [id] });
    });
    if (MERGED.includes(t)) {
      const [a, b] = PAIR.map((id) => cells[id]), wa = a.r[t] ** 2, wb = b.r[t] ** 2;
      L.push({ x: (a.pos[t][0] * wa + b.pos[t][0] * wb) / (wa + wb) + 0.3 * gauss(), y: (a.pos[t][1] * wa + b.pos[t][1] * wb) / (wa + wb) + 0.3 * gauss(),
        r: Math.sqrt(wa + wb) * 0.97, ids: [...PAIR], merged: true });
    }
    L.sort((p, q) => p.x - q.x);
    L.forEach((d, k) => { d.t = t; d.k = k; });
    frames.push(L);
  }
  // 정답 세포 하나에 대응하는 detection / the detection that holds a given true cell
  const detOf = (id, t) => (frames[t] || []).find((d) => d.ids.includes(id));

  // 사건 (설명 글) / events (captions)
  const EVENTS = [
    { t: 3, ko: "셀 9가 왼쪽 끝에서 들어온다", en: "cell 9 enters at the left edge" },
    { t: 5, ko: "셀 6의 detection이 빠졌다 (gap)", en: "cell 6 is missed by the detector (gap)" },
    { t: 6, ko: "셀 2가 셀 3 바로 옆을 빠르게 지나간다", en: "cell 2 passes right next to cell 3" },
    { t: 7, ko: "셀 2가 셀 3 바로 옆을 빠르게 지나간다", en: "cell 2 passes right next to cell 3" },
    { t: 8, ko: "셀 1이 분열: 1 → 7, 8", en: "cell 1 divides: 1 → 7, 8" },
    { t: 10, ko: "셀 4와 5가 붙어 detection 하나로 합쳐짐", en: "cells 4 and 5 touch: one merged detection" },
    { t: 11, ko: "셀 4와 5가 붙어 detection 하나로 합쳐짐", en: "cells 4 and 5 touch: one merged detection" },
    { t: 12, ko: "셀 4와 5가 다시 두 detection", en: "cells 4 and 5 are two detections again" },
    { t: 15, ko: "셀 6이 오른쪽 끝으로 나갔다", en: "cell 6 has left at the right edge" },
  ];

  /* ---------- 계산 / computations ---------- */
  const INF = 1e9;
  const d2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  // Hungarian algorithm (Kuhn–Munkres, potential 방식): 정사각 cost matrix에서 합이 가장 작은 짝 → 행마다 고른 열
  // Hungarian algorithm (Kuhn–Munkres with potentials): the minimum-sum matching of a square cost matrix → chosen column per row
  function hungarian(C) {
    const n = C.length, u = new Float64Array(n + 1), v = new Float64Array(n + 1), p = new Int32Array(n + 1), way = new Int32Array(n + 1);
    for (let i = 1; i <= n; i++) {
      p[0] = i; let j0 = 0; const minv = new Float64Array(n + 1).fill(Infinity), used = new Uint8Array(n + 1);
      do {
        used[j0] = 1; const i0 = p[j0]; let delta = Infinity, j1 = 0;
        for (let j = 1; j <= n; j++) if (!used[j]) {
          const cur = C[i0 - 1][j - 1] - u[i0] - v[j];
          if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
          if (minv[j] < delta) { delta = minv[j]; j1 = j; }
        }
        for (let j = 0; j <= n; j++) if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta;
        j0 = j1;
      } while (p[j0] !== 0);
      do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
    }
    const a = new Int32Array(n); for (let j = 1; j <= n; j++) if (p[j]) a[p[j] - 1] = j - 1;
    return a;
  }
  // u-track식 frame 간 LAP: (n + m) 정사각 matrix = [연결 | 끝남 (diagonal b)] / [새로 시작 (diagonal b) | 보조 (연결 칸의 transpose, 값 = 가장 작은 연결 cost)]
  // u-track-style frame-to-frame LAP: (n + m) square matrix = [link | end (diagonal b)] / [start (diagonal b) | auxiliary (transpose of the link block, value = smallest link cost)]
  function lapMatrix(A, B, o) {
    const n = A.length, m = B.length, N = n + m, maxC = o.maxD * o.maxD;
    const C = Array.from({ length: N }, () => new Float64Array(N).fill(INF));
    let minC = Infinity;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const c = (o.cost || d2)(A[i], B[j]); if (c <= maxC) { C[i][j] = c; minC = Math.min(minC, c); } }
    for (let i = 0; i < n; i++) C[i][m + i] = o.b;
    for (let j = 0; j < m; j++) C[n + j][j] = o.b;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if (C[i][j] < INF) C[n + j][m + i] = minC;
    return C;
  }
  function lap(A, B, o) {
    const C = lapMatrix(A, B, o), a = hungarian(C), n = A.length, m = B.length;
    const links = [], ends = [], used = new Uint8Array(m);
    for (let i = 0; i < n; i++) { if (a[i] < m) { links.push([i, a[i]]); used[a[i]] = 1; } else ends.push(i); }
    const starts = []; for (let j = 0; j < m; j++) if (!used[j]) starts.push(j);
    let total = 0; for (let r = 0; r < C.length; r++) total += C[r][a[r]];
    return { C, a, links, ends, starts, total, n, m };
  }
  // greedy nearest neighbour: 가장 가까운 짝부터 하나씩 / pairs taken one by one, shortest first
  function greedy(A, B, maxD) {
    const P = [];
    A.forEach((a, i) => B.forEach((b, j) => { const c = d2(a, b); if (c <= maxD * maxD) P.push([c, i, j]); }));
    P.sort((p, q) => p[0] - q[0]);
    const ui = new Set(), uj = new Set(), links = [];
    P.forEach(([c, i, j]) => { if (!ui.has(i) && !uj.has(j)) { ui.add(i); uj.add(j); links.push([i, j, c]); } });
    return links;
  }
  // 연결이 정답과 맞나 (같은 셀을 담은 detection끼리, 또는 분열 부모 → 딸) / is a link right (same true cell, or parent → daughter)
  function linkOK(a, b) {
    return a.ids.some((x) => b.ids.includes(x)) || a.ids.some((x) => b.ids.some((y) => cells[y].parent === x));
  }
  // frame 사이 연결 → track 조각 (segment) / frame-to-frame links → track segments
  function segments(linksPerT) {
    const seg = frames.map((F) => new Int32Array(F.length).fill(-1)), S = [];
    for (let t = 0; t < T; t++) frames[t].forEach((d, k) => {
      if (seg[t][k] >= 0) return;
      const s = { id: S.length, dets: [d] }; S.push(s); seg[t][k] = s.id;
      let tt = t, kk = k;
      while (tt < T - 1) { const L = (linksPerT[tt] || []).find(([i]) => i === kk); if (!L) break; tt++; kk = L[1]; seg[tt][kk] = s.id; s.dets.push(frames[tt][kk]); }
    });
    S.forEach((s) => { s.t0 = s.dets[0].t; s.t1 = s.dets[s.dets.length - 1].t;
      const cnt = {}; s.dets.forEach((d) => d.ids.forEach((x) => { cnt[x] = (cnt[x] || 0) + 1; }));
      s.main = +Object.entries(cnt).sort((p, q) => q[1] - p[1])[0][0]; });
    return { S, seg };
  }
  // 기본 설정의 frame 간 LAP 결과 (모든 page가 같이 씀) / frame-to-frame LAP with the default settings (shared)
  const LAP_OPT = { maxD: 12, b: 100 };
  const lapAll = (o = LAP_OPT) => { const L = []; for (let t = 0; t < T - 1; t++) L.push(lap(frames[t], frames[t + 1], o).links); return L; };

  /* ---------- 그리기 / drawing ---------- */
  const col = (id, a = 1) => { const [r, g, b] = CS.cellRGB(id); return `rgba(${r},${g},${b},${a})`; };
  // 세계 좌표 창 box = [x0, y0, x1, y1] → canvas 사각형 rect = [X, Y, w, h] / world window → canvas rectangle
  function view(box, rect) {
    const s = Math.min(rect[2] / (box[2] - box[0]), rect[3] / (box[3] - box[1]));
    const ox = rect[0] + (rect[2] - (box[2] - box[0]) * s) / 2, oy = rect[1] + (rect[3] - (box[3] - box[1]) * s) / 2;
    return { s, X: (x) => ox + (x - box[0]) * s, Y: (y) => oy + (y - box[1]) * s, box, rect, ox, oy, w: (box[2] - box[0]) * s, h: (box[3] - box[1]) * s };
  }
  // 현미경 영상처럼: 어두운 바탕 + 밝은 셀 / like a microscope image: dark background, bright cells
  function image(ctx, t, v, o = {}) {
    ctx.save();
    ctx.beginPath(); ctx.rect(v.ox, v.oy, v.w, v.h); ctx.clip();
    ctx.fillStyle = "#0d1015"; ctx.fillRect(v.ox, v.oy, v.w, v.h);
    ids.forEach((id) => {
      if (!alive(id, t)) return;
      const c = cells[id], [x, y] = c.pos[t], r = c.r[t] * v.s;
      ctx.save(); ctx.translate(v.X(x), v.Y(y)); ctx.rotate(c.ang); ctx.scale(1.15, 0.88);
      const g = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.05);
      if (o.colour) { g.addColorStop(0, col(id, 0.95)); g.addColorStop(0.8, col(id, 0.75)); g.addColorStop(1, col(id, 0)); }
      else { g.addColorStop(0, "rgba(235,238,242,.95)"); g.addColorStop(0.75, "rgba(170,178,188,.85)"); g.addColorStop(1, "rgba(120,128,140,0)"); }
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 1.05, 0, 7); ctx.fill(); ctx.restore();
    });
    ctx.restore();
  }
  // detection 표시 (+) / a detection mark (+)
  function cross(ctx, x, y, r, color, lw = 2) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.beginPath();
    ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.moveTo(x, y - r); ctx.lineTo(x, y + r); ctx.stroke(); ctx.restore();
  }
  // 둥근 사각형 / rounded rectangle path
  function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  // 사각형을 색 + 투명도로 채우기 / fill a rectangle with a colour at some opacity
  function tint(ctx, color, a, x, y, w, h) { ctx.save(); ctx.globalAlpha = CS.clamp(a, 0, 1); ctx.fillStyle = color; ctx.fillRect(x, y, w, h); ctx.restore(); }
  const font = (size, weight = 600) => `${weight} ${size}px ${CS.css("--sans") || "sans-serif"}`;
  // 글자 폭에 맞게 / fit text size to a width
  function fitSize(ctx, txt, maxW, size, weight = 600) {
    let s = size; ctx.font = font(s, weight);
    while (s > 9 && ctx.measureText(txt).width > maxW) { s -= 1; ctx.font = font(s, weight); }
    return s;
  }
  // 낱말 단위 줄바꿈 / word wrap
  function wrap(ctx, text, maxW) {
    const out = [];
    String(text).split("\n").forEach((para) => {
      let line = "";
      para.split(" ").forEach((w) => { const tryL = line ? line + " " + w : w; if (ctx.measureText(tryL).width > maxW && line) { out.push(line); line = w; } else line = tryL; });
      out.push(line);
    });
    return out;
  }
  // 글 상자: 둥근 사각형 + 가운데 맞춘 여러 줄 글 / text box: rounded rectangle + centred wrapped text
  function box(ctx, x, y, w, h, text, o = {}) {
    rrect(ctx, x, y, w, h, o.r || 10);
    ctx.fillStyle = o.fill || CS.css("--card"); ctx.fill();
    ctx.lineWidth = o.lw || 1.5; ctx.strokeStyle = o.stroke || CS.css("--line"); ctx.stroke();
    let size = o.size || 14, lines;
    for (;;) { ctx.font = font(size, o.weight || 600); lines = wrap(ctx, text, w - 12); if ((lines.length * size * 1.25 <= h - 6 && lines.every((l) => ctx.measureText(l).width <= w - 8)) || size <= 9) break; size--; }
    ctx.fillStyle = o.color || CS.css("--ink"); ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const lh = size * 1.25, y0 = y + h / 2 - (lines.length - 1) * lh / 2;
    lines.forEach((l, i) => ctx.fillText(l, x + w / 2, y0 + i * lh));
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  }
  // 화살표 (굵기 · 색 지정) / arrow with width and colour
  function arrow(ctx, x0, y0, x1, y1, color, lw = 2, head = 7) { ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = lw; CS.arrow(ctx, x0, y0, x1, y1, head); ctx.restore(); }

  // 정답 track 목록 (lineage tree용) / true tracks (for lineage trees)
  const gtTracks = () => ids.map((id) => ({ key: id, color: id, t0: cells[id].t0, t1: cells[id].t1, parent: cells[id].parent || 0, label: String(id) }));
  // lineage tree: x = frame, 줄 = track (딸 둘이 부모 줄의 위 · 아래). tracks = [{key, color, t0, t1, parent, label, gaps: [t], dash}]
  // o: cur (이 frame까지만 그림), order (뿌리 순서), bands [{keys, t0, t1, text}], marks [{key, t, kind: "enter" | "leave" | "end" | "start"}], warn [key] (빨간 고리)
  // lineage tree: x = frame, one row per track (the two daughters above and below the parent row)
  // o: cur (draw up to this frame), order (root order), bands, marks, warn (red rings)
  function tree(ctx, rect, tracks, o = {}) {
    const [X0, Y0, Wd, Hd] = rect, cur = o.cur == null ? T - 1 : o.cur;
    const byKey = {}; tracks.forEach((tr) => { byKey[tr.key] = tr; tr.kids = []; });
    tracks.forEach((tr) => { if (tr.parent && byKey[tr.parent]) byKey[tr.parent].kids.push(tr); });
    const roots = tracks.filter((tr) => !tr.parent || !byKey[tr.parent]);
    if (o.order) roots.sort((a, b) => o.order.indexOf(a.key) - o.order.indexOf(b.key));
    const rows = [];
    const place = (tr) => { const k = tr.kids; if (k.length) { place(k[0]); rows.push(tr); k.slice(1).forEach(place); } else rows.push(tr); };
    roots.forEach(place);
    const lab = o.labelW || 38, axis = 26, rowH = (Hd - axis - 6) / Math.max(1, rows.length);
    const x = (tt) => X0 + lab + 8 + tt * (Wd - lab - 18) / (T - 1);
    const y = (tr) => Y0 + 6 + (rows.indexOf(tr) + 0.5) * rowH;
    const ink = CS.css("--ink"), mut = CS.css("--muted"), line = CS.css("--line");
    // 시간 축 / time axis
    ctx.strokeStyle = line; ctx.lineWidth = 1;
    for (let tt = 0; tt < T; tt++) { ctx.beginPath(); ctx.moveTo(x(tt), Y0 + 4); ctx.lineTo(x(tt), Y0 + Hd - axis + 4); ctx.globalAlpha = tt % 5 === 0 ? 0.9 : 0.35; ctx.stroke(); ctx.globalAlpha = 1; }
    [0, 5, 10, 15].forEach((tt) => CS.label(ctx, String(tt), x(tt), Y0 + Hd - 8, { align: "center", size: 12, weight: 500, color: mut }));
    CS.label(ctx, "frame", X0 + lab - 2, Y0 + Hd - 8, { size: 12, weight: 500, color: mut, align: "right" });
    // 띠 (예: 합쳐진 구간) / bands (e.g. merged frames)
    (o.bands || []).forEach((b) => {
      const ys = b.keys.map((k) => byKey[k]).filter(Boolean).map(y); if (ys.length < 2 || b.t0 > cur) return;
      const ya = Math.min(...ys) - rowH * 0.32, yb = Math.max(...ys) + rowH * 0.32, xa = x(b.t0) - 6, xb = x(Math.min(b.t1, cur)) + 6;
      ctx.fillStyle = CS.css("--warnw"); ctx.strokeStyle = CS.css("--warn"); ctx.lineWidth = 1.2; rrect(ctx, xa, ya, xb - xa, yb - ya, 6); ctx.fill(); ctx.stroke();
      if (b.text) CS.label(ctx, b.text, xb + 4, (ya + yb) / 2 + 4, { size: 11.5, color: CS.css("--warn"), align: xb + 60 > X0 + Wd ? "right" : "left" });
    });
    rows.forEach((tr) => {
      const yy = y(tr);
      CS.label(ctx, tr.label, X0 + lab, yy + 4.5, { align: "right", size: 13, weight: 700, color: col(tr.color) });
      if (tr.t0 > cur) return;
      const te = Math.min(tr.t1, cur);
      ctx.strokeStyle = col(tr.color); ctx.lineWidth = 4; ctx.lineCap = "round";
      if (tr.dash) ctx.setLineDash([6, 5]);
      // gap이 있는 frame은 점선 / dashed around gap frames
      let tt = tr.t0;
      while (tt < te) {
        const gap = (tr.gaps || []).includes(tt + 1) || (tr.gaps || []).includes(tt);
        ctx.setLineDash(gap || tr.dash ? [4, 5] : []); ctx.lineWidth = gap ? 2.5 : 4;
        ctx.beginPath(); ctx.moveTo(x(tt), yy); ctx.lineTo(x(tt + 1), yy); ctx.stroke(); tt++;
      }
      ctx.setLineDash([]);
      ctx.fillStyle = col(tr.color); ctx.beginPath(); ctx.arc(x(tr.t0), yy, 3.5, 0, 7); ctx.fill();
      (tr.gaps || []).forEach((g) => { if (g <= cur) { ctx.fillStyle = CS.css("--card"); ctx.strokeStyle = col(tr.color); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x(g), yy, 4.5, 0, 7); ctx.fill(); ctx.stroke(); } });
      // 분열 연결선 / division connectors
      tr.kids.forEach((k) => { if (k.t0 > cur) return; const xm = x(k.t0 - 0.5);
        ctx.strokeStyle = col(tr.color); ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x(tr.t1), yy); ctx.lineTo(xm, yy); ctx.lineTo(xm, y(k)); ctx.lineTo(x(k.t0), y(k)); ctx.stroke(); });
      ctx.lineCap = "butt";
    });
    (o.marks || []).forEach((m) => {
      const tr = byKey[m.key]; if (!tr || m.t > cur) return; const xx = x(m.t), yy = y(tr);
      if (m.kind === "enter" || m.kind === "leave") { ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(xx + (m.kind === "enter" ? -6 : 6), yy - 8); ctx.lineTo(xx + (m.kind === "enter" ? -6 : 6), yy + 8); ctx.stroke();
        CS.label(ctx, m.text || "", xx + (m.kind === "enter" ? -10 : 10), yy + 4, { size: 11.5, align: m.kind === "enter" ? "right" : "left", color: mut, weight: 600 }); }
      if (m.kind === "x") { ctx.strokeStyle = CS.css("--bad"); ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(xx - 5, yy - 5); ctx.lineTo(xx + 5, yy + 5); ctx.moveTo(xx + 5, yy - 5); ctx.lineTo(xx - 5, yy + 5); ctx.stroke(); }
      if (m.text && m.kind === "note") CS.label(ctx, m.text, xx, yy - 9, { size: 11.5, align: "center", color: CS.css("--warn") });
    });
    (o.warn || []).forEach((k) => { const tr = byKey[k]; if (!tr || tr.t0 > cur) return; ctx.strokeStyle = CS.css("--bad"); ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x(tr.t0 - 0.5), (y(tr) + y(byKey[tr.parent] || tr)) / 2, 9, 0, 7); ctx.stroke(); });
    if (o.cur != null && o.cur < T - 1) { ctx.strokeStyle = CS.css("--acc"); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x(cur), Y0 + 2); ctx.lineTo(x(cur), Y0 + Hd - axis + 6); ctx.stroke(); }
    return { x, y, rows, rowH };
  }
  // matrix 격자: (x0, y0) = 왼쪽 위 칸, cs = 칸 크기, rl / cl = 행 · 열 이름, fn(i, j) → {fill, a, text, outline, color}
  // 돌려주는 hit(px, py) → [i, j] 또는 null / matrix grid: (x0, y0) = top-left cell, cs = cell size; returns hit(px, py) → [i, j] or null
  function grid(ctx, x0, y0, cs, rl, cl, fn, o = {}) {
    const ink = CS.css("--ink"), sub = CS.css("--sub"), size = Math.min(o.size || 12.5, Math.max(9, cs * 0.42));
    cl.forEach((c, j) => CS.label(ctx, c, x0 + (j + 0.5) * cs, y0 - 6, { align: "center", size: Math.min(13, cs * 0.55), weight: 700, color: (o.colColor && o.colColor(j)) || sub, halo: false }));
    rl.forEach((r, i) => CS.label(ctx, r, x0 - 6, y0 + (i + 0.5) * cs + 4.5, { align: "right", size: Math.min(13, cs * 0.55), weight: 700, color: (o.rowColor && o.rowColor(i)) || sub, halo: false }));
    for (let i = 0; i < rl.length; i++) for (let j = 0; j < cl.length; j++) {
      const c = fn(i, j) || {}, X = x0 + j * cs, Y = y0 + i * cs;
      ctx.fillStyle = CS.css("--wash"); ctx.fillRect(X + 0.5, Y + 0.5, cs - 1, cs - 1);
      if (c.fill) tint(ctx, c.fill, c.a == null ? 1 : c.a, X + 0.5, Y + 0.5, cs - 1, cs - 1);
      if (c.text != null && cs >= (o.minText || 20)) CS.label(ctx, c.text, X + cs / 2, Y + cs / 2 + size * 0.36, { align: "center", size, weight: c.bold ? 800 : 500, color: c.color || ink, halo: false });
      if (c.outline) { ctx.strokeStyle = c.outline; ctx.lineWidth = 2.5; ctx.strokeRect(X + 1.5, Y + 1.5, cs - 3, cs - 3); }
    }
    return { hit: (px, py) => { const j = Math.floor((px - x0) / cs), i = Math.floor((py - y0) / cs); return i >= 0 && j >= 0 && i < rl.length && j < cl.length ? [i, j] : null; },
      x: (j) => x0 + j * cs, y: (i) => y0 + i * cs };
  }
  const fmt = (c) => (c >= INF ? "∞" : c >= 100 ? c.toFixed(0) : c >= 10 ? c.toFixed(0) : c.toFixed(1));

  return { W, H, T, cells, ids, alive, frames, detOf, EVENTS, MISS, MERGED, PAIR, INF, d2, hungarian, lapMatrix, lap, greedy, linkOK, segments, LAP_OPT, lapAll,
    col, view, image, cross, rrect, tint, font, fitSize, wrap, box, arrow, gtTracks, tree, grid, fmt, mulberry32 };
})();
