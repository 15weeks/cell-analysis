/* 셀 분석 model 그림책: 공통 도구 (그림 상자, 단추, slider, 합성 장면, Cellpose 계산)
   Cell-analysis models, drawn: shared helpers (figure boxes, buttons, sliders, the synthetic scene, Cellpose computations)
   쓰는 법 / usage: 원본의 <div class="fig-body" data-fig="name"></div> → page script에서 CS.reg("name", (el) => {...}) */
"use strict";
const CS = (() => {
  const ko = document.documentElement.lang === "ko";
  const t = (k, e) => (ko ? k : e);
  const regs = {};
  const reg = (name, fn) => { regs[name] = fn; };
  const css = (v) => getComputedStyle(document.body).getPropertyValue(v).trim();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- 합성 장면 / synthetic scene ---------- */
  let SC = null;
  function b64(s) { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  function scene() {
    if (SC) return SC;
    const S = window.SCENE, N = S.H * S.W;
    const f8 = new Int8Array(b64(S.flow).buffer);
    const fy = new Float32Array(N), fx = new Float32Array(N);
    for (let i = 0; i < N; i++) { fy[i] = f8[i] / 127; fx[i] = f8[N + i] / 127; }
    SC = { H: S.H, W: S.W, N, n: S.n, niter: S.niter, img: b64(S.img), lab: b64(S.lab), P: b64(S.P), fy, fx,
      centers: S.centers, pairs: S.touching_pairs };
    return SC;
  }

  /* ---------- 색 / colours ---------- */
  // 셀 번호별 색 (붙은 쌍은 대비가 큰 색) / per-cell colours (touching pairs get contrasting colours)
  const CELLC = [[0, 0, 0], [230, 96, 50], [47, 120, 222], [22, 160, 120], [222, 170, 20], [150, 80, 200], [200, 60, 110], [40, 170, 200], [120, 150, 40], [240, 130, 170]];
  const cellRGB = (k) => CELLC[((k - 1) % (CELLC.length - 1)) + 1];
  // Cellpose GUI와 같은 flow 색 (방향 = 색, 크기 = 밝기) / flow colours as in the Cellpose GUI (direction = hue, size = brightness)
  function flowRGB(dy, dx, mag = 1) {
    const a = Math.atan2(dy, dx) + Math.PI;
    const r = (Math.cos(a) + 1) / 2, g = (Math.cos(a + 2 * Math.PI / 3) + 1) / 2, b = (Math.cos(a + 4 * Math.PI / 3) + 1) / 2;
    const m = clamp(mag, 0, 1);
    return [r * 255 * m, g * 255 * m, b * 255 * m];
  }

  /* ---------- 비트맵 / bitmaps ---------- */
  // W × H 짜리 offscreen canvas를 pixel 함수로 채운다 / fill a W × H offscreen canvas from a pixel function
  function bitmap(W, H, fn) {
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d"), im = g.createImageData(W, H), d = im.data;
    for (let i = 0; i < W * H; i++) { const v = fn(i); if (!v) continue; d[4 * i] = v[0]; d[4 * i + 1] = v[1]; d[4 * i + 2] = v[2]; d[4 * i + 3] = v.length > 3 ? v[3] : 255; }
    g.putImageData(im, 0, 0); return c;
  }
  const grayBitmap = (arr, W, H) => bitmap(W, H, (i) => [arr[i], arr[i], arr[i]]);

  /* ---------- 그림판 / drawing stage ---------- */
  // 부모 폭에 맞춘 canvas. aspect = 높이/폭. draw(ctx, w, h)는 크기가 바뀌거나 redraw() 때 불린다
  // A canvas that fits its parent's width. aspect = height/width. draw(ctx, w, h) runs on resize or redraw()
  function stage(parent, opt = {}) {
    const c = document.createElement("canvas"); parent.appendChild(c);
    const st = { canvas: c, ctx: c.getContext("2d"), w: 0, h: 0, draw: null, aspect: opt.aspect || 1, max: opt.max || 760, minH: opt.minH || 0 };
    st.fit = () => {
      const w = Math.min(parent.clientWidth || 600, st.max), h = Math.max(st.minH, Math.round(w * (typeof st.aspect === "function" ? st.aspect(w) : st.aspect)));
      const d = window.devicePixelRatio || 1;
      if (w !== st.w || h !== st.h) { c.width = Math.round(w * d); c.height = Math.round(h * d); c.style.width = w + "px"; c.style.height = h + "px"; st.w = w; st.h = h; }
      st.ctx.setTransform(d, 0, 0, d, 0, 0);
    };
    st.redraw = () => { st.fit(); st.ctx.clearRect(0, 0, st.w, st.h); if (st.draw) st.draw(st.ctx, st.w, st.h); };
    new ResizeObserver(() => st.redraw()).observe(parent);
    // canvas 좌표 (CSS px) / pointer position in CSS px
    st.pos = (ev) => { const r = c.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
    return st;
  }
  // 비트맵을 (x, y, size)에 또렷하게 / draw a bitmap crisply at (x, y, size)
  function blit(ctx, bmp, x, y, w, h, smooth = false) { ctx.imageSmoothingEnabled = smooth; ctx.drawImage(bmp, x, y, w, h); ctx.imageSmoothingEnabled = true; }

  /* ---------- 조작 / controls ---------- */
  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function row(parent) { const r = el("div", "ctl"); parent.appendChild(r); return r; }
  // 단추 묶음 / segmented buttons: items = [[key, label], ...]
  function buttons(parent, items, onChange, initial) {
    const g = el("div", "seg"); parent.appendChild(g);
    const bs = items.map(([k, lab]) => { const b = el("button", "", lab); b.type = "button"; b.onclick = () => set(k, true); g.appendChild(b); return [k, b]; });
    function set(k, fire) { bs.forEach(([kk, b]) => b.classList.toggle("on", kk === k)); if (fire) onChange(k); }
    set(initial != null ? initial : items[0][0], false);
    return { set };
  }
  function slider(parent, o, onInput) {
    const w = el("label", "sl"); parent.appendChild(w);
    w.appendChild(el("span", "", o.label || ""));
    const i = el("input"); i.type = "range"; i.min = o.min; i.max = o.max; i.step = o.step || 1; i.value = o.value; w.appendChild(i);
    const b = el("b"); w.appendChild(b);
    const fmt = o.fmt || ((v) => v);
    const upd = (fire) => { b.textContent = fmt(+i.value); if (fire) onInput(+i.value); };
    i.oninput = () => upd(true); upd(false);
    return { input: i, set: (v, fire) => { i.value = v; upd(fire); }, get: () => +i.value };
  }
  function button(parent, label, onClick, ghost) { const b = el("button", "btn" + (ghost ? " ghost" : ""), label); b.type = "button"; b.onclick = onClick; parent.appendChild(b); return b; }
  function readout(parent) { const r = el("span", "readout"); parent.appendChild(r); return r; }

  // 보일 때만 도는 animation / an animation loop that runs only while visible
  function loop(target, step) {
    let on = false, vis = false, raf = 0, last = 0;
    const tick = (ts) => { raf = 0; if (!on || !vis) return; const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts; if (step(dt) === false) { on = false; ctl.onstop && ctl.onstop(); return; } raf = requestAnimationFrame(tick); };
    const kick = () => { if (on && vis && !raf) { last = 0; raf = requestAnimationFrame(tick); } };
    new IntersectionObserver((es) => { vis = es[0].isIntersecting; kick(); }).observe(target);
    const ctl = { start() { on = true; kick(); }, stop() { on = false; }, get running() { return on; }, onstop: null };
    return ctl;
  }

  /* ---------- 계산 / computations ---------- */
  // Cellpose 4의 flow 정답 만들기 (dynamics._extend_centers_gpu와 같은 규칙):
  // 매 반복 중심에 +1, 그다음 모든 셀 pixel = 같은 셀인 3 × 3 이웃 값의 합 ÷ 9 (동시에). snapshots: 저장할 반복 번호들
  // Cellpose 4 flow target (same rule as dynamics._extend_centers_gpu): every iteration +1 at the centre, then every cell
  // pixel = (sum of its same-cell 3 × 3 neighbours) / 9, updated together. snapshots: iteration numbers to keep
  function diffuse(lab, W, H, centers, niter, snapshots = []) {
    const N = W * H, pix = [];
    for (let i = 0; i < N; i++) if (lab[i]) pix.push(i);
    const off = [0, -W, W, -1, 1, -W - 1, -W + 1, W - 1, W + 1];
    const nb = new Int32Array(pix.length * 9);
    pix.forEach((p, k) => { for (let j = 0; j < 9; j++) { const q = p + off[j]; nb[9 * k + j] = (q >= 0 && q < N && lab[q] === lab[p]) ? q : -1; } });
    let T = new Float64Array(N), T2 = new Float64Array(N);
    const cs = centers.map(([y, x]) => y * W + x);
    const snaps = {};
    for (let it = 1; it <= niter; it++) {
      for (const c of cs) T[c] += 1;
      for (let k = 0; k < pix.length; k++) { let s = 0; for (let j = 0; j < 9; j++) { const q = nb[9 * k + j]; if (q >= 0) s += T[q]; } T2[pix[k]] = s / 9; }
      const tmp = T; T = T2; T2 = tmp;
      if (snapshots.includes(it)) snaps[it] = Float64Array.from(T);
    }
    return { T, snaps };
  }
  // T의 기울기 → 길이 1 flow (dy = 아래 − 위, dx = 오른쪽 − 왼쪽) / gradient of T → unit flow
  function gradFlow(T, lab, W, H) {
    const N = W * H, fy = new Float32Array(N), fx = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      if (!lab[i]) continue;
      const dy = (T[i + W] || 0) - (T[i - W] || 0), dx = (T[i + 1] || 0) - (T[i - 1] || 0);
      const m = Math.hypot(dy, dx) + 1e-60; fy[i] = dy / m; fx[i] = dx / m;
    }
    return { fy, fx };
  }
  // flow 값을 위치 (y, x)에서 쌍선형 보간 / bilinear interpolation of a flow field at (y, x)
  function interp(f, W, H, y, x) {
    const y0 = clamp(Math.floor(y), 0, H - 1), x0 = clamp(Math.floor(x), 0, W - 1), y1 = Math.min(y0 + 1, H - 1), x1 = Math.min(x0 + 1, W - 1);
    const ay = y - y0, ax = x - x0;
    return (f[y0 * W + x0] * (1 - ay) + f[y1 * W + x0] * ay) * (1 - ax) + (f[y0 * W + x1] * (1 - ay) + f[y1 * W + x1] * ay) * ax;
  }
  // 점들이 flow를 따라 걷는다 (Cellpose steps_interp처럼 위치에 flow를 더함) / points walk along the flow
  function walk(ys, xs, fy, fx, W, H, steps) {
    for (let s = 0; s < steps; s++) for (let k = 0; k < ys.length; k++) {
      const dy = interp(fy, W, H, ys[k], xs[k]), dx = interp(fx, W, H, ys[k], xs[k]);
      ys[k] = clamp(ys[k] + dy, 0, H - 1); xs[k] = clamp(xs[k] + dx, 0, W - 1);
    }
  }
  // 끝점 histogram의 peak (5 × 5에서 가장 높고 10개 넘게)마다 셀 하나, 각 점은 3 px 안의 peak에 / one cell per end-point peak
  function groupEnds(ys, xs, W, H) {
    const hist = new Float32Array(W * H);
    for (let k = 0; k < ys.length; k++) hist[Math.round(ys[k]) * W + Math.round(xs[k])]++;
    const peaks = [];
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      const v = hist[y * W + x]; if (v <= 10) continue;
      let mx = true; for (let dy = -2; dy <= 2 && mx; dy++) for (let dx = -2; dx <= 2; dx++) if (hist[(y + dy) * W + x + dx] > v) { mx = false; break; }
      if (mx && !peaks.some(([py, px]) => Math.abs(py - y) <= 2 && Math.abs(px - x) <= 2)) peaks.push([y, x]);
    }
    const id = new Int16Array(ys.length);
    for (let k = 0; k < ys.length; k++) {
      let best = 0, bd = 9.5;
      peaks.forEach(([py, px], j) => { const d = (ys[k] - py) ** 2 + (xs[k] - px) ** 2; if (d < bd) { bd = d; best = j + 1; } });
      id[k] = best;
    }
    return { id, peaks };
  }
  // 4-이웃 연결 덩어리 / 4-connected components of a boolean mask
  function components(mask, W, H) {
    const lab = new Int32Array(W * H); let n = 0; const st = [];
    for (let i = 0; i < W * H; i++) {
      if (!mask[i] || lab[i]) continue;
      n++; lab[i] = n; st.push(i);
      while (st.length) { const p = st.pop(), y = (p / W) | 0, x = p - y * W;
        const q = [y > 0 ? p - W : -1, y < H - 1 ? p + W : -1, x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1];
        for (const r of q) if (r >= 0 && mask[r] && !lab[r]) { lab[r] = n; st.push(r); } }
    }
    return { lab, n };
  }
  // 셀 경계 pixel (4-이웃이 다른 값) / boundary pixels (a 4-neighbour differs)
  function edges(lab, W, H) {
    const e = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, v = lab[i]; if (!v) continue;
      if ((y > 0 && lab[i - W] !== v) || (y < H - 1 && lab[i + W] !== v) || (x > 0 && lab[i - 1] !== v) || (x < W - 1 && lab[i + 1] !== v)) e[i] = 1; }
    return e;
  }

  // 화살표 / arrow
  function arrow(ctx, x0, y0, x1, y1, head = 5) {
    const a = Math.atan2(y1 - y0, x1 - x0);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
    ctx.moveTo(x1, y1); ctx.lineTo(x1 - head * Math.cos(a - 0.45), y1 - head * Math.sin(a - 0.45));
    ctx.moveTo(x1, y1); ctx.lineTo(x1 - head * Math.cos(a + 0.45), y1 - head * Math.sin(a + 0.45)); ctx.stroke();
  }
  function label(ctx, txt, x, y, o = {}) {
    ctx.save(); ctx.font = `${o.weight || 600} ${o.size || 13}px ${css("--sans") || "sans-serif"}`; ctx.textAlign = o.align || "left"; ctx.textBaseline = o.base || "alphabetic";
    if (o.halo !== false) { ctx.lineWidth = 3.5; ctx.lineJoin = "round"; ctx.strokeStyle = o.haloColor || css("--card"); ctx.strokeText(txt, x, y); }
    ctx.fillStyle = o.color || css("--ink"); ctx.fillText(txt, x, y); ctx.restore();
  }

  function run() {
    document.querySelectorAll("[data-fig]").forEach((el) => {
      const fn = regs[el.dataset.fig];
      if (!fn) { el.textContent = "(figure " + el.dataset.fig + " missing)"; return; }
      try { fn(el); } catch (e) { console.error(e); el.textContent = "Figure error: " + e.message; }
    });
  }
  document.addEventListener("DOMContentLoaded", run);
  return { ko, t, reg, css, clamp, scene, cellRGB, flowRGB, bitmap, grayBitmap, stage, blit, el, row, buttons, slider, button, readout, loop,
    diffuse, gradFlow, interp, walk, groupEnds, components, edges, arrow, label };
})();
