/* Contour tracking 공통 합성 data: 모양이 바뀌는 셀 경계 movie 하나 (seed 고정, 4 page가 같이 씀)
   Shared synthetic data for the 4 contour-tracking pages: one deforming cell-outline movie (fixed seed)
   - 16 frame, 200 × 200 px 가상 영상, 셀 중심 (100, 100)
     16 frames, a virtual 200 × 200 px image, cell centre (100, 100)
   - 오른쪽: 자라는 protrusion · 왼쪽: retraction · 아래: 나왔다 들어가는 작은 bump · 위: 모양은 그대로, 경계 물질만 옆으로 미끄러짐
     right: a growing protrusion · left: a retraction · bottom: a small bump that comes and goes · top: same shape, the edge material slides sideways
   - 경계 위 '물질 점' s ∈ [0, 1)의 진짜 위치를 안다 (합성이라서) → toy 정답
     We know where each boundary 'material point' s ∈ [0, 1) really goes (it is synthetic) → the toy ground truth
   좌표: x 오른쪽, y 아래 (canvas와 같음). 각도 φ는 +x에서 +y 쪽 (화면에서 시계 방향)
   Coordinates: x right, y down (as on a canvas). Angle φ runs from +x towards +y (clockwise on screen) */
"use strict";
const CTR = (() => {
  const T = 16, W = 200, H = 200, CX = 100, CY = 100, R0 = 52, TAU = 2 * Math.PI, PHI0 = -0.8;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const wrap01 = (x) => x - Math.floor(x);
  const wrapPi = (a) => a - TAU * Math.floor((a + Math.PI) / TAU);
  // seed 있는 random number (mulberry32) / seeded random numbers
  function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const gaussRnd = (r) => { let u = 0; while (u === 0) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * r()); };
  const RND = mulberry32(2023);
  // 기본 모양: 원 + 작은 물결 (2–5번 harmonic) / base shape: circle + small ripples (harmonics 2–5)
  const HARM = [2, 3, 4, 5].map((k) => [k, (1.0 + 1.6 * RND()) / (k > 3 ? 1.6 : 1), TAU * RND()]);

  /* ---------- 모양 / shape ---------- */
  const FEAT = { pro: 0.05, bump: 1.65, ret: 2.75, slide: -Math.PI / 2 };   // 각도 / angles (rad)
  const SIG = { pro: 0.32, bump: 0.22, ret: 0.38 };
  const gk = (d, s) => Math.exp(-(d * d) / (2 * s * s));
  const amp = {
    pro: (t) => { const u = clamp(t / (T - 1), 0, 1); return 26 * (1 - (1 - u) * (1 - u)); },   // 처음 빠르게, 뒤로 느리게 / fast first, then slower
    ret: (t) => -15 * clamp((t - 3) / (T - 4), 0, 1),                                             // frame 3부터 / from frame 3
    bump: (t) => 9 * Math.sin(Math.PI * clamp((t - 4) / 10, 0, 1)),                               // frame 4–14
  };
  // 반지름 (실험실 각도 φ, 시간 t; t는 실수도 됨) / radius at lab angle φ and time t (t may be fractional)
  function radius(phi, t) {
    let r = R0;
    for (const [k, a, p] of HARM) r += a * Math.cos(k * phi + p);
    return r + amp.pro(t) * gk(wrapPi(phi - FEAT.pro), SIG.pro) + amp.ret(t) * gk(wrapPi(phi - FEAT.ret), SIG.ret) + amp.bump(t) * gk(wrapPi(phi - FEAT.bump), SIG.bump);
  }
  const pt = (phi, t) => { const r = radius(phi, t); return [CX + r * Math.cos(phi), CY + r * Math.sin(phi)]; };
  // 바깥쪽 단위 normal (해석적 tangent를 90° 돌림) / outward unit normal (analytic tangent turned by 90°)
  function normalAt(phi, t) {
    const h = 1e-4, r = radius(phi, t), dr = (radius(phi + h, t) - radius(phi - h, t)) / (2 * h);
    const c = Math.cos(phi), s = Math.sin(phi), dx = dr * c - r * s, dy = dr * s + r * c, L = Math.hypot(dx, dy);
    return [dy / L, -dx / L];
  }
  const tangentAt = (phi, t) => { const [nx, ny] = normalAt(phi, t); return [-ny, nx]; };   // φ가 커지는 쪽 / towards growing φ
  const phiOf = (x, y) => Math.atan2(y - CY, x - CX);

  /* ---------- 물질 점 (toy 정답) / material points (toy ground truth) ---------- */
  // 위쪽 구간의 물질은 경계를 따라 미끄러진다: θ(s, t) = φ0 + 2πs + D(t)·g(s). 모양 (반지름)은 φ로만 정해지므로 위쪽 모양은 안 바뀐다
  // Material in the top stretch slides along the edge: θ(s, t) = φ0 + 2πs + D(t)·g(s). The shape depends on φ only, so the top keeps its shape
  const S_SLIDE = wrap01((FEAT.slide - PHI0) / TAU), W_SLIDE = 0.07, D_MAX = 0.36;
  const slideD = (t) => D_MAX * clamp(t / (T - 1), 0, 1);
  const gs = (s) => { let d = s - S_SLIDE; d -= Math.round(d); return Math.exp(-(d * d) / (2 * W_SLIDE * W_SLIDE)); };
  const theta = (s, t) => PHI0 + TAU * s + slideD(t) * gs(s);
  const pos = (s, t) => pt(theta(s, t), t);
  // 경계 위 각도 φ에 지금 있는 물질 점 s (고정점 반복, 수축률 < 0.5) / the material point s sitting at angle φ now (fixed-point iteration)
  function sOf(phi, t) { const D = slideD(t); let s = wrap01((phi - PHI0) / TAU); for (let i = 0; i < 40; i++) s = wrap01((phi - PHI0 - D * gs(s)) / TAU); return s; }
  const sFeat = (k) => wrap01((FEAT[k] - PHI0) / TAU);   // t = 0에서 특징의 위치 / where a feature sits at t = 0

  /* ---------- 경계선 (점 목록) / outlines as point lists ---------- */
  const PC = {};
  // frame t의 경계: φ를 n등분해 얻은 닫힌 polyline [x0, y0, x1, y1, …]. index 0 = 시작점 (φ0) / closed polyline, index 0 = start (φ0)
  function poly(t, n = 720) {
    const key = t + ":" + n; if (PC[key]) return PC[key];
    const P = new Float64Array(2 * n);
    for (let i = 0; i < n; i++) { const [x, y] = pt(PHI0 + TAU * i / n, t); P[2 * i] = x; P[2 * i + 1] = y; }
    if (Number.isInteger(t)) PC[key] = P;
    return P;
  }
  // 누적 길이 / cumulative arc length (length n + 1)
  function cumLen(P) { const n = P.length / 2, L = new Float64Array(n + 1); for (let i = 0; i < n; i++) { const j = (i + 1) % n; L[i + 1] = L[i] + Math.hypot(P[2 * j] - P[2 * i], P[2 * j + 1] - P[2 * i + 1]); } return L; }
  // 길이가 같은 간격으로 m개 다시 뽑기 (segmentation 경계를 점으로 바꾸는 흔한 방법) / m points at equal arc-length spacing
  function resample(P, m) {
    const n = P.length / 2, L = cumLen(P), tot = L[n], Q = new Float64Array(2 * m); let k = 0;
    for (let q = 0; q < m; q++) {
      const target = tot * q / m; while (L[k + 1] < target) k++;
      const u = (target - L[k]) / (L[k + 1] - L[k] || 1), j = (k + 1) % n;
      Q[2 * q] = P[2 * k] + (P[2 * j] - P[2 * k]) * u; Q[2 * q + 1] = P[2 * k + 1] + (P[2 * j + 1] - P[2 * k + 1]) * u;
    }
    return Q;
  }
  // 직선 p + λd 가 닫힌 polyline과 만나는 곳 중 |λ|가 가장 작은 것 (λ > 0 = d 쪽) / closest crossing of the line p + λd with a closed polyline
  function lineHit(P, px, py, dx, dy) {
    const n = P.length / 2; let best = null;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = P[2 * i], ay = P[2 * i + 1], ex = P[2 * j] - ax, ey = P[2 * j + 1] - ay, den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const wx = ax - px, wy = ay - py, lam = (wx * ey - wy * ex) / den, mu = (wx * dy - wy * dx) / den;
      if (mu < 0 || mu > 1) continue;
      if (!best || Math.abs(lam) < Math.abs(best.lam)) best = { lam, x: px + lam * dx, y: py + lam * dy };
    }
    return best;
  }
  // 점 목록 Q에서 p와 가장 가까운 점 / nearest point of a point list
  function nearestIdx(Q, px, py) { let bi = 0, bd = Infinity; for (let i = 0; i < Q.length / 2; i++) { const d = (Q[2 * i] - px) ** 2 + (Q[2 * i + 1] - py) ** 2; if (d < bd) { bd = d; bi = i; } } return bi; }
  // 폐곡선 면적 중심 / area centroid of a closed polyline
  function centroid(P) { const n = P.length / 2; let A = 0, x = 0, y = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n, c = P[2 * i] * P[2 * j + 1] - P[2 * j] * P[2 * i + 1]; A += c; x += (P[2 * i] + P[2 * j]) * c; y += (P[2 * i + 1] + P[2 * j + 1]) * c; } return [x / (3 * A), y / (3 * A)]; }

  /* ---------- signed distance (level set) ---------- */
  // G × G 격자의 signed distance (안 = −, 밖 = +). 경계 = 0인 곳 / signed distance on a G × G grid (inside −, outside +); the outline = zero level
  const SDC = {};
  function sdf(t, G = 100) {
    const key = t + ":" + G; if (SDC[key]) return SDC[key];
    const n = 360, P = poly(t, n), cell = W / G, F = new Float32Array(G * G), win = 70;   // 각도가 가까운 선분만 본다 (±70/360 바퀴) / only segments within ±70 of 360 by angle
    for (let gy = 0; gy < G; gy++) for (let gx = 0; gx < G; gx++) {
      const x = (gx + 0.5) * cell, y = (gy + 0.5) * cell, phi = phiOf(x, y), i0 = Math.round(wrap01((phi - PHI0) / TAU) * n); let best = Infinity;
      for (let k = -win; k <= win; k++) {
        const i = ((i0 + k) % n + n) % n, j = (i + 1) % n, ax = P[2 * i], ay = P[2 * i + 1], ex = P[2 * j] - ax, ey = P[2 * j + 1] - ay;
        const u = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey), 0, 1), d = (ax + u * ex - x) ** 2 + (ay + u * ey - y) ** 2;
        if (d < best) best = d;
      }
      const inside = Math.hypot(x - CX, y - CY) < radius(phi, t);
      F[gy * G + gx] = (inside ? -1 : 1) * Math.sqrt(best);
    }
    const out = { G, cell, F }; SDC[key] = out; return out;
  }
  // 격자 값을 (x, y)에서 쌍선형 보간 / bilinear sample of a grid at (x, y)
  function sampleF(F, G, cell, x, y) {
    const fx = clamp(x / cell - 0.5, 0, G - 1.001), fy = clamp(y / cell - 0.5, 0, G - 1.001), x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0;
    const i = y0 * G + x0;
    return (F[i] * (1 - ax) + F[i + 1] * ax) * (1 - ay) + (F[i + G] * (1 - ax) + F[i + G + 1] * ax) * ay;
  }
  // 높이 lev인 선 (기본 0, marching squares) → 선분 목록 [x1, y1, x2, y2, …] / level lines (default 0) by marching squares
  function zeroLines(F, G, cell, lev = 0) {
    const out = [];
    const X = (gx) => (gx + 0.5) * cell;
    for (let gy = 0; gy < G - 1; gy++) for (let gx = 0; gx < G - 1; gx++) {
      const a = F[gy * G + gx] - lev, b = F[gy * G + gx + 1] - lev, c = F[(gy + 1) * G + gx + 1] - lev, d = F[(gy + 1) * G + gx] - lev;
      const pts = [];
      if ((a < 0) !== (b < 0)) { const u = a / (a - b); pts.push(X(gx + u), X(gy)); }
      if ((b < 0) !== (c < 0)) { const u = b / (b - c); pts.push(X(gx + 1), X(gy + u)); }
      if ((d < 0) !== (c < 0)) { const u = d / (d - c); pts.push(X(gx + u), X(gy + 1)); }
      if ((a < 0) !== (d < 0)) { const u = a / (a - d); pts.push(X(gx), X(gy + u)); }
      for (let k = 0; k + 3 < pts.length; k += 4) out.push(pts[k], pts[k + 1], pts[k + 2], pts[k + 3]);
    }
    return out;
  }

  /* ---------- 경계 속도 / edge velocity ---------- */
  // toy 정답 물질 점 M개의 frame마다 이동: vn = 바깥 normal component (+ protrusion, − retraction), vt = 경계 방향 component
  // True motion of M material points per frame: vn = outward-normal part (+ protrusion, − retraction), vt = along-the-edge part
  const VC = {};
  function velTrue(M) {
    if (VC[M]) return VC[M];
    const vn = new Float32Array((T - 1) * M), vt = new Float32Array((T - 1) * M);
    for (let t = 0; t < T - 1; t++) for (let j = 0; j < M; j++) {
      const s = j / M, th = theta(s, t), [x0, y0] = pt(th, t), [x1, y1] = pos(s, t + 1), [nx, ny] = normalAt(th, t);
      vn[t * M + j] = (x1 - x0) * nx + (y1 - y0) * ny; vt[t * M + j] = (x1 - x0) * -ny + (y1 - y0) * nx;
    }
    VC[M] = { vn, vt }; return VC[M];
  }
  // Mechanical model의 가장 단순한 꼴: 표지점을 경계의 normal 직선이 다음 경계와 만나는 곳으로 옮긴다 (frame마다, 이어서)
  // The simplest form of the mechanical model: move each marker to where its normal line meets the next outline (frame by frame, chained)
  const MC = {};
  function mech(M) {
    if (MC[M]) return MC[M];
    const X = new Float64Array(T * M * 2), vn = new Float32Array((T - 1) * M);
    for (let j = 0; j < M; j++) { const [x, y] = pos(j / M, 0); X[2 * j] = x; X[2 * j + 1] = y; }
    for (let t = 0; t < T - 1; t++) {
      const P1 = poly(t + 1);
      for (let j = 0; j < M; j++) {
        const i0 = 2 * (t * M + j), x = X[i0], y = X[i0 + 1], [nx, ny] = normalAt(phiOf(x, y), t);
        const h = lineHit(P1, x, y, nx, ny) || { lam: 0, x, y };
        X[i0 + 2 * M] = h.x; X[i0 + 2 * M + 1] = h.y; vn[t * M + j] = h.lam;
      }
    }
    MC[M] = { X, vn }; return MC[M];
  }

  /* ---------- 합성 영상 (phase contrast 비슷하게) / synthetic phase-contrast-like image ---------- */
  const BLOBS = Array.from({ length: 14 }, () => { const a = TAU * RND(), r = 34 * Math.sqrt(RND()); return [CX + r * Math.cos(a), CY + r * Math.sin(a), 5 + 4 * RND(), (RND() - 0.6) * 22]; });
  let TEX = null;   // 셀 안 무늬 (실험실 좌표에 고정) / interior texture (fixed in the lab frame)
  const IMG = {};
  function image(t) {
    if (IMG[t]) return IMG[t];
    if (!TEX) { TEX = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0; for (const [bx, by, bs, ba] of BLOBS) v += ba * Math.exp(-((x - bx) ** 2 + (y - by) ** 2) / (2 * bs * bs)); TEX[y * W + x] = v; } }
    // 이 frame의 반지름 표 (각도 1024칸) / radius table for this frame (1024 angles)
    const NA = 1024, RT = new Float64Array(NA + 1), DT = new Float64Array(NA + 1);
    for (let k = 0; k <= NA; k++) { const ph = -Math.PI + TAU * k / NA; RT[k] = radius(ph, t); DT[k] = (radius(ph + 1e-3, t) - radius(ph - 1e-3, t)) / 2e-3; }
    const r = mulberry32(7000 + t), A = new Uint8ClampedArray(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const dx = x + 0.5 - CX, dy = y + 0.5 - CY, rr = Math.hypot(dx, dy), f = (Math.atan2(dy, dx) + Math.PI) / TAU * NA, k = Math.min(NA - 1, f | 0), u = f - k;
      const Rr = RT[k] + (RT[k + 1] - RT[k]) * u, dR = DT[k] + (DT[k + 1] - DT[k]) * u;
      const d = (rr - Rr) / Math.sqrt(1 + (dR / Rr) ** 2);   // 경계까지 거리 (근사, 밖 +) / distance to the outline (approx., outside +)
      const win = 1 / (1 + Math.exp(d / 0.7));
      let v = win * (112 + TEX[y * W + x]) + (1 - win) * 150;
      v += 75 * Math.exp(-((d - 1.2) ** 2) / 4.5) - 30 * Math.exp(-((d + 2) ** 2) / 5.1);   // 밝은 halo, 안쪽 어두운 띠 / bright halo, dark inner rim
      A[y * W + x] = v + 5 * gaussRnd(r);
    }
    IMG[t] = A; return A;
  }

  /* ---------- 색과 그리기 / colours and drawing ---------- */
  function rgbOf(c) {
    c = (c || "").trim();
    if (c[0] === "#") { if (c.length === 4) c = "#" + c[1] + c[1] + c[2] + c[2] + c[3] + c[3]; return [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)); }
    const m = c.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
  }
  // 지금 theme의 색 (그릴 때마다 읽음) / colours of the current theme (read at draw time)
  function pal() { const c = (v) => rgbOf(CS.css(v)); return { pro: c("--warn"), ret: c("--seg"), mid: c("--wash"), acc: c("--ctr"), accw: c("--ctrw"), ink: c("--ink"), sub: c("--sub"), muted: c("--muted"), line: c("--line"), card: c("--card"), bad: c("--bad"), ok: c("--ok") }; }
  const rgba = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const mix = (a, b, f) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * f);
  // diverging 색: − 파랑 (retraction) · 0 회색 · + 주황 (protrusion) / diverging: − blue · 0 grey · + orange
  const divRGB = (v, P, mid) => { v = clamp(v, -1, 1); return mix(mid || P.mid, v >= 0 ? P.pro : P.ret, Math.abs(v)); };
  // 그림 좌표 → canvas 좌표 / image coords → canvas coords
  function fit(w, h, box, pad = 8) {
    const [x0, y0, x1, y1] = box, s = Math.min((w - 2 * pad) / (x1 - x0), (h - 2 * pad) / (y1 - y0));
    const ox = (w - s * (x1 - x0)) / 2 - s * x0, oy = (h - s * (y1 - y0)) / 2 - s * y0;
    return { s, X: (x) => ox + s * x, Y: (y) => oy + s * y, inv: (cx, cy) => [(cx - ox) / s, (cy - oy) / s] };
  }
  function pathPoly(ctx, P, V, closed = true) { const n = P.length / 2; ctx.beginPath(); for (let i = 0; i < n; i++) { const x = V.X(P[2 * i]), y = V.Y(P[2 * i + 1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); } if (closed) ctx.closePath(); }
  const BOX = [42, 38, 186, 168];   // 모든 frame의 셀이 들어가는 곳 / region that holds the cell in every frame

  // 공간–시간 속도 지도: 세로 = 경계 위 위치 (시작 ■에서 시계 방향), 가로 = 시간 (frame). 돌려주는 값 = 지도 칸 (누르기 계산용)
  // Space–time velocity map: vertical = position along the outline (clockwise from start ■), horizontal = time (frame). Returns the plot rect (for taps)
  function drawMap(ctx, w, h, V, M, o = {}) {
    const P = pal(), vmax = o.vmax || 3.5;
    const L = 30, R = 8, Tp = 6, B = 84, rect = { x: L, y: Tp, w: w - L - R, h: h - Tp - B };
    const bmp = CS.bitmap(T - 1, M, (i) => divRGB(V[(i % (T - 1)) * M + ((i / (T - 1)) | 0)] / vmax, P));
    CS.blit(ctx, bmp, rect.x, rect.y, rect.w, rect.h, false);
    ctx.strokeStyle = rgba(P.line); ctx.lineWidth = 1; ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);
    // 특징 이름 (t = 0 위치) / feature names (position at t = 0)
    if (o.feat !== false) [["pro", "protrusion"], ["bump", "bump"], ["ret", "retraction"], ["slide", CS.t("slide (색 없음)", "slide (no colour)")]].forEach(([k, name]) => {
      const y = rect.y + rect.h * (sFeat(k) + 0.5 / M);
      CS.label(ctx, name, rect.x + 6, y + 4, { size: 11.5, weight: 700, color: rgba(P.ink), haloColor: rgba(P.card) });
    });
    if (o.col != null) { const cw = rect.w / (T - 1); ctx.strokeStyle = rgba(P.ink); ctx.lineWidth = 2; ctx.strokeRect(rect.x + o.col * cw, rect.y, cw, rect.h); }
    if (o.row != null) { const y = rect.y + rect.h * (o.row + 0.5) / M; ctx.strokeStyle = rgba(P.ink); ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(rect.x, y); ctx.lineTo(rect.x + rect.w, y); ctx.stroke(); ctx.setLineDash([]); }
    // 축 / axes
    for (let f = 0; f <= T - 1; f += 5) CS.label(ctx, String(f), rect.x + rect.w * f / (T - 1), rect.y + rect.h + 14, { size: 11.5, weight: 500, align: "center", color: rgba(P.sub), halo: false });
    CS.label(ctx, CS.t("시간 (frame) →", "time (frame) →"), rect.x + rect.w / 2, rect.y + rect.h + 28, { size: 12, align: "center", color: rgba(P.sub), halo: false });
    ctx.save(); ctx.translate(13, rect.y + rect.h / 2); ctx.rotate(-Math.PI / 2);
    ctx.font = `600 11.5px ${CS.css("--sans") || "sans-serif"}`;
    let yl = CS.t("경계 위 위치 (■에서 시계 방향) →", "position along the outline (from ■, clockwise) →");
    if (ctx.measureText(yl).width > rect.h - 6) yl = CS.t("경계 위 위치 →", "position along the edge →");
    CS.label(ctx, yl, 0, 4, { size: 11.5, align: "center", color: rgba(P.sub), halo: false });
    ctx.restore();
    CS.label(ctx, "■", rect.x - 5, rect.y + 9, { size: 11, align: "right", color: rgba(P.ink), halo: false });
    // 색 막대 / colour bar
    const by = rect.y + rect.h + 46, bw = Math.min(rect.w, 280), bx = rect.x + (rect.w - bw) / 2;
    for (let k = 0; k < bw; k++) { ctx.fillStyle = rgba(divRGB((k / (bw - 1)) * 2 - 1, P)); ctx.fillRect(bx + k, by, 1.2, 9); }
    CS.label(ctx, "−" + vmax, bx, by - 4, { size: 11, weight: 500, align: "left", color: rgba(P.sub), halo: false });
    CS.label(ctx, "0", bx + bw / 2, by - 4, { size: 11, weight: 500, align: "center", color: rgba(P.sub), halo: false });
    CS.label(ctx, "+" + vmax + " px/frame", bx + bw, by - 4, { size: 11, weight: 500, align: "right", color: rgba(P.sub), halo: false });
    CS.label(ctx, "← retraction", bx, by + 22, { size: 11.5, weight: 700, align: "left", color: rgba(P.ret), halo: false });
    CS.label(ctx, "protrusion →", bx + bw, by + 22, { size: 11.5, weight: 700, align: "right", color: rgba(P.pro), halo: false });
    return rect;
  }

  return { T, W, H, CX, CY, TAU, PHI0, BOX, FEAT, clamp, wrap01, wrapPi, mulberry32, gaussRnd, radius, pt, normalAt, tangentAt, phiOf,
    theta, pos, sOf, sFeat, slideD, poly, cumLen, resample, lineHit, nearestIdx, centroid, sdf, sampleF, zeroLines, velTrue, mech, image,
    rgbOf, pal, rgba, mix, divRGB, fit, pathPoly, drawMap };
})();
