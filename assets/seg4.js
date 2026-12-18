/* Segmentation 4 · Cellpose-SAM 그림 / figures
   patch: 8 × 8 조각과 token, attn: global vs window attention (그림용), rf: 보는 범위, unfold: 공식 출력이 조각으로 모임,
   drop: layer drop, params: parameter 수
   patch: 8 × 8 pieces and tokens, attn: global vs window attention (illustration), rf: receptive field,
   unfold: the official output assembling piece by piece, drop: layer drop, params: parameter counts */
"use strict";
(() => {
  const { t, css } = CS;
  let B = null;
  function bm() {
    if (B) return B;
    const S = CS.scene(), { W, H, lab, img } = S, SC = window.SCENE;
    const dec = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
    const N = W * H, d8 = new Int8Array(dec(SC.cp_dP).buffer), prob = dec(SC.cp_prob), cm = dec(SC.cp_mask);
    const dy = new Float32Array(N), dx = new Float32Array(N);
    for (let i = 0; i < N; i++) { dy[i] = d8[i] / 100; dx[i] = d8[N + i] / 100; }
    const gtE = CS.edges(lab, W, H), cmE = CS.edges(cm, W, H);
    B = { img: CS.grayBitmap(img, W, H), dy, dx, prob, cm, n: SC.cp_n,
      flow: CS.bitmap(W, H, (i) => CS.flowRGB(dy[i], dx[i], Math.hypot(dy[i], dx[i]))),
      probB: CS.bitmap(W, H, (i) => [prob[i], prob[i], prob[i]]),
      maskB: CS.bitmap(W, H, (i) => cm[i] ? [...CS.cellRGB(cm[i]), 150] : null),
      gtE: CS.bitmap(W, H, (i) => gtE[i] ? [255, 255, 255, 255] : null),
      cmE: CS.bitmap(W, H, (i) => cmE[i] ? [255, 220, 0, 255] : null) };
    return B;
  }
  const grid = (ctx, w, n, color) => { ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.beginPath(); for (let k = 0; k <= n; k++) { const p = Math.round(k * w / n) + 0.5; ctx.moveTo(p, 0); ctx.lineTo(p, w); ctx.moveTo(0, p); ctx.lineTo(w, p); } ctx.stroke(); ctx.restore(); };

  /* ---------- patch ---------- */
  CS.reg("patch", (el) => {
    const S = CS.scene(), b = bm();
    let ps = 8, sel = [9, 8];   // (행, 열) / (row, col) of the chosen piece
    const g = CS.el("div", "grid2"); el.appendChild(g);
    const L = CS.el("div"), R = CS.el("div"); g.appendChild(L); g.appendChild(R);
    const left = CS.stage(L, { aspect: 1, max: 520 }), right = CS.stage(R, { aspect: 1.05, max: 520 });
    left.draw = (ctx, w) => {
      const n = S.W / ps, s = w / n;
      CS.blit(ctx, b.img, 0, 0, w, w, true); grid(ctx, w, n, "rgba(255,255,255,.35)");
      ctx.strokeStyle = "#e11d48"; ctx.lineWidth = 3; ctx.strokeRect(sel[1] * s, sel[0] * s, s, s);
    };
    right.draw = (ctx, w, h) => {
      const n = ps, z = Math.min(w * 0.46, 220), x0 = 8, y0 = 26;
      CS.label(ctx, t(`조각 ${ps} × ${ps} pixel`, `piece ${ps} × ${ps} pixels`), x0, 16, { size: 14 });
      for (let a = 0; a < n; a++) for (let c = 0; c < n; c++) { const v = S.img[(sel[0] * ps + a) * S.W + sel[1] * ps + c];
        ctx.fillStyle = `rgb(${v},${v},${v})`; ctx.fillRect(x0 + c * z / n, y0 + a * z / n, z / n - (n > 8 ? 0 : 1), z / n - (n > 8 ? 0 : 1)); }
      // 숫자 줄: 3 channel × ps² / the number row: 3 channels × ps²
      const nums = 3 * ps * ps, xs = x0 + z + 18, wv = w - xs - 8;
      CS.label(ctx, t(`→ 숫자 ${nums}개`, `→ ${nums} numbers`), xs, 16, { size: 13 });
      CS.label(ctx, `3 channel × ${ps * ps}`, xs, y0 + z + 16, { size: 11.5, weight: 500, color: css("--muted") });
      const cols = ps === 8 ? 12 : 24, rows = Math.ceil(nums / cols), cw = wv / cols, ch = Math.min(cw, (z) / rows);
      for (let k = 0; k < nums; k++) { const p = k % (ps * ps), a = (p / ps) | 0, c = p % ps; const v = S.img[(sel[0] * ps + a) * S.W + sel[1] * ps + c];
        const ch3 = (k / (ps * ps)) | 0, tint = [[1, .8, .8], [.8, 1, .8], [.8, .8, 1]][ch3];
        ctx.fillStyle = `rgb(${v * tint[0] | 0},${v * tint[1] | 0},${v * tint[2] | 0})`; ctx.fillRect(xs + (k % cols) * cw, y0 + ((k / cols) | 0) * ch, cw - 0.5, ch - 0.5); }
      // token: 1,024개 (그림용 값) / the token: 1,024 numbers (illustrative values)
      const ty = y0 + z + 52;
      ctx.strokeStyle = css("--muted"); ctx.lineWidth = 1.5; CS.arrow(ctx, w / 2, y0 + z + 20, w / 2, ty - 8, 7);
      CS.label(ctx, t("× W_E (학습된 matrix 하나)", "× W_E (one learned matrix)"), w / 2 + 10, y0 + z + 38, { size: 12, color: css("--sub") });
      CS.label(ctx, t("token = 숫자 1,024개 (값은 그림용)", "token = 1,024 numbers (values illustrative)"), x0, ty + 8, { size: 13 });
      const tc = 64, tw = (w - 2 * x0) / tc, th = Math.max(3, Math.min(tw, (h - ty - 20) / 16));
      let seed = sel[0] * 131 + sel[1] * 7 + ps;
      const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
      for (let k = 0; k < 1024; k++) { const v = rnd() * 2 - 1; ctx.fillStyle = v > 0 ? `rgba(230,96,50,${v})` : `rgba(47,120,222,${-v})`;
        ctx.fillRect(x0 + (k % tc) * tw, ty + 16 + ((k / tc) | 0) * th, tw - 0.4, th - 0.4); }
    };
    left.canvas.addEventListener("pointerdown", (ev) => { const [x, y] = left.pos(ev), n = S.W / ps, s = left.w / n;
      sel = [CS.clamp(Math.floor(y / s), 0, n - 1), CS.clamp(Math.floor(x / s), 0, n - 1)]; left.redraw(); right.redraw(); });
    const r = CS.row(el);
    CS.buttons(r, [[8, t("8 × 8 (Cellpose-SAM)", "8 × 8 (Cellpose-SAM)")], [16, t("16 × 16 (SAM 원본)", "16 × 16 (original SAM)")]], (k) => {
      sel = [Math.floor(sel[0] * ps / k), Math.floor(sel[1] * ps / k)]; ps = k; upd(); }, 8);
    const ro = CS.readout(r);
    function upd() { const n = S.W / ps; ro.textContent = t(`token ${(n * n).toLocaleString("en-US")}개 (${n} × ${n})`, `${(n * n).toLocaleString("en-US")} tokens (${n} × ${n})`); left.redraw(); right.redraw(); }
    upd();
  });

  /* ---------- attn ---------- */
  CS.reg("attn", (el) => {
    const S = CS.scene(), b = bm(), n = 32, ps = 8;
    // 조각마다 밝기 평균 · 표준편차 · 기울기 크기 (그림용 '비슷함') / per piece: mean, std, gradient size (illustrative 'similarity')
    const F = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { let s = 0, s2 = 0, gsum = 0;
      for (let a = 0; a < ps; a++) for (let q = 0; q < ps; q++) { const i = (r * ps + a) * S.W + c * ps + q, v = S.img[i] / 255; s += v; s2 += v * v; if (q < ps - 1) gsum += Math.abs(S.img[i + 1] - S.img[i]) / 255; }
      const m = s / 64; F.push([m * 3, Math.sqrt(Math.max(0, s2 / 64 - m * m)) * 12, gsum / 56 * 10]); }
    let mode = "global", sel = 9 * n + 7;
    const st = CS.stage(el, { aspect: 1, max: 620 });
    st.draw = (ctx, w) => {
      const s = w / n, sr = (sel / n) | 0, sc = sel % n;
      CS.blit(ctx, b.img, 0, 0, w, w, true); grid(ctx, w, n, "rgba(255,255,255,.18)");
      const win = (k) => [Math.floor(((k / n) | 0) / 14), Math.floor((k % n) / 14)];
      const [wr, wc] = win(sel);
      if (mode === "window") {
        ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(0, 0, w, w);
        ctx.save(); ctx.beginPath(); ctx.rect(wc * 14 * s, wr * 14 * s, Math.min(14, n - wc * 14) * s, Math.min(14, n - wr * 14) * s); ctx.clip(); CS.blit(ctx, b.img, 0, 0, w, w, true); ctx.restore();
        ctx.strokeStyle = "#facc15"; ctx.lineWidth = 2; for (let a = 0; a < 3; a++) for (let c = 0; c < 3; c++) ctx.strokeRect(c * 14 * s, a * 14 * s, 14 * s, 14 * s);
      }
      const sim = [];
      for (let k = 0; k < n * n; k++) { if (k === sel) continue; if (mode === "window") { const [a, c] = win(k); if (a !== wr || c !== wc) continue; }
        const d = F[k].reduce((acc, v, j) => acc + (v - F[sel][j]) ** 2, 0); sim.push([Math.exp(-d / 0.08), k]); }
      sim.sort((x, y) => y[0] - x[0]);
      const top = sim.slice(0, 40), mx = top.length ? top[0][0] : 1;
      ctx.lineWidth = 1.6;
      top.forEach(([v, k]) => { ctx.strokeStyle = `rgba(250,204,21,${0.15 + 0.8 * v / mx})`; ctx.beginPath(); ctx.moveTo((sc + .5) * s, (sr + .5) * s); ctx.lineTo((k % n + .5) * s, (((k / n) | 0) + .5) * s); ctx.stroke(); });
      ctx.strokeStyle = "#e11d48"; ctx.lineWidth = 3; ctx.strokeRect(sc * s, sr * s, s, s);
    };
    st.canvas.addEventListener("pointerdown", (ev) => { const [x, y] = st.pos(ev), s = st.w / n; sel = CS.clamp(Math.floor(y / s), 0, n - 1) * n + CS.clamp(Math.floor(x / s), 0, n - 1); st.redraw(); });
    const r = CS.row(el);
    CS.buttons(r, [["global", t("Cellpose-SAM: global (24 layer 모두)", "Cellpose-SAM: global (all 24 layers)")], ["window", t("SAM 원본: 14 × 14 window (24 중 20 layer)", "Original SAM: 14 × 14 window (20 of 24 layers)")]], (k) => { mode = k; st.redraw(); });
    st.redraw();
  });

  /* ---------- rf ---------- */
  CS.reg("rf", (el) => {
    const S = CS.scene(), b = bm();
    // Cellpose CNN (CPnet)의 단계별 receptive field (px) / receptive field per stage of the Cellpose CNN
    const STG = [["input", 1], ["down 1", 9], ["pool", 10], ["down 2", 26], ["pool", 28], ["down 3", 60], ["pool", 64], ["down 4", 128]];
    let k = STG.length - 1, pt = [96, 120], vit = false;
    const st = CS.stage(el, { aspect: 1, max: 620 });
    st.draw = (ctx, w) => {
      const s = w / S.W; CS.blit(ctx, b.img, 0, 0, w, w, true);
      if (vit) { ctx.fillStyle = "rgba(47,111,219,.22)"; ctx.fillRect(0, 0, w, w); ctx.strokeStyle = css("--seg"); ctx.lineWidth = 5; ctx.strokeRect(2.5, 2.5, w - 5, w - 5);
        CS.label(ctx, t("ViT: 첫 layer부터 tile 전체 256 px", "ViT: the whole 256 px tile from layer 1"), 12, 26, { size: 15 }); }
      else { const r = STG[k][1]; ctx.fillStyle = "rgba(230,96,50,.25)"; ctx.strokeStyle = "#e6602f"; ctx.lineWidth = 3;
        ctx.fillRect((pt[1] - r / 2) * s, (pt[0] - r / 2) * s, r * s, r * s); ctx.strokeRect((pt[1] - r / 2) * s, (pt[0] - r / 2) * s, r * s, r * s);
        CS.label(ctx, t(`CNN ${STG[k][0]}: ${r} × ${r} px`, `CNN ${STG[k][0]}: ${r} × ${r} px`), 12, 26, { size: 15 }); }
      ctx.fillStyle = "#e11d48"; ctx.beginPath(); ctx.arc(pt[1] * s, pt[0] * s, 5, 0, 7); ctx.fill();
    };
    st.canvas.addEventListener("pointerdown", (ev) => { const [x, y] = st.pos(ev), s = st.w / S.W; pt = [y / s, x / s]; st.redraw(); });
    const r = CS.row(el);
    CS.buttons(r, [["cnn", t("Cellpose CNN", "Cellpose CNN")], ["vit", "Cellpose-SAM ViT"]], (q) => { vit = q === "vit"; st.redraw(); });
    const sl = CS.slider(CS.row(el), { label: t("CNN 단계", "CNN stage"), min: 0, max: STG.length - 1, value: k, fmt: (v) => `${STG[v][1]} px` }, (v) => { k = v; vit = false; st.redraw(); });
    st.redraw();
  });

  /* ---------- unfold ---------- */
  CS.reg("unfold", (el) => {
    const S = CS.scene(), b = bm(), n = 32;
    let k = 0, mode = "flow";
    const st = CS.stage(el, { aspect: 1, max: 620 });
    st.draw = (ctx, w) => {
      const s = w / n;
      CS.blit(ctx, b.img, 0, 0, w, w, true); ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(0, 0, w, w);
      if (mode === "cells") { CS.blit(ctx, b.maskB, 0, 0, w, w); CS.blit(ctx, b.gtE, 0, 0, w, w); CS.blit(ctx, b.cmE, 0, 0, w, w); return; }
      const src = mode === "flow" ? b.flow : b.probB;
      ctx.imageSmoothingEnabled = false;
      // 다 채운 줄은 한 번에, 마지막 줄은 조각씩 / full rows at once, the last row piece by piece
      const fullRows = (k / n) | 0, rest = k % n;
      if (fullRows) ctx.drawImage(src, 0, 0, S.W, fullRows * 8, 0, 0, w, fullRows * s);
      if (rest) ctx.drawImage(src, 0, fullRows * 8, rest * 8, 8, 0, fullRows * s, rest * s, s);
      ctx.imageSmoothingEnabled = true;
      if (k < n * n) { ctx.strokeStyle = "#facc15"; ctx.lineWidth = 2.5; ctx.strokeRect((k % n) * s, ((k / n) | 0) * s, s, s); }
    };
    const r1 = CS.row(el);
    const sl = CS.slider(r1, { label: "token", min: 0, max: n * n, value: 0, fmt: (v) => v }, (v) => { lp.stop(); k = v; if (mode === "cells") mode = "flow", seg.set("flow"); upd(); });
    const r2 = CS.row(el);
    const lp = CS.loop(el, (dt) => { k = Math.min(n * n, k + Math.max(4, Math.round(dt * 420))); sl.set(k); upd(); return k < n * n; });
    CS.button(r2, t("▶ 펼치기", "▶ Unfold"), () => { if (mode === "cells") { mode = "flow"; seg.set("flow"); } if (k >= n * n) k = 0; lp.start(); });
    const seg = CS.buttons(r2, [["flow", t("flow 색", "flow colours")], ["prob", "cellprob"], ["cells", t("찾은 셀", "found cells")]], (q) => { mode = q; if (q === "cells") k = n * n; sl.set(k); upd(); });
    const ro = CS.readout(r2);
    function upd() { ro.textContent = mode === "cells" ? t(`공식 weight: 셀 ${b.n}개 (노랑 = 찾은 경계, 흰색 = 정답)`, `official weights: ${b.n} cells (yellow = found edge, white = GT)`) : t(`${k} / 1,024 token`, `${k} / 1,024 tokens`); st.redraw(); }
    k = n * n; sl.set(k); upd();
  });

  /* ---------- drop ---------- */
  CS.reg("drop", (el) => {
    const NL = 24, p = Array.from({ length: NL }, (_, i) => 0.4 * i / (NL - 1));
    let skip = new Array(NL).fill(false), inf = false;
    const st = CS.stage(el, { aspect: (w) => (w < 600 ? 250 : 130) / w, max: 980 });
    st.draw = (ctx, w, h) => {
      const per = w < 600 ? 12 : 24, rows = NL / per, bw = (w - 20) / per, bh = Math.min(56, (h - 30 - 40 * rows) / rows);
      for (let i = 0; i < NL; i++) { const x = 10 + (i % per) * bw, y = 30 + ((i / per) | 0) * (bh + 40);
        const off = !inf && skip[i];
        ctx.fillStyle = off ? css("--wash") : css("--segw"); ctx.strokeStyle = off ? css("--muted") : css("--seg"); ctx.lineWidth = 2;
        ctx.setLineDash(off ? [4, 4] : []); ctx.fillRect(x + 3, y, bw - 6, bh); ctx.strokeRect(x + 3, y, bw - 6, bh); ctx.setLineDash([]);
        CS.label(ctx, String(i + 1), x + bw / 2, y + bh / 2 + 5, { align: "center", size: 13, color: off ? css("--muted") : css("--ink"), halo: false });
        CS.label(ctx, p[i].toFixed(2), x + bw / 2, y + bh + 16, { align: "center", size: 10.5, weight: 500, color: css("--muted"), halo: false });
        if (off) { ctx.strokeStyle = "#e6602f"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 2, y - 8); ctx.quadraticCurveTo(x + bw / 2, y - 22, x + bw + 2, y - 8); ctx.stroke(); } }
      CS.label(ctx, t("layer 번호 · 아래 숫자 = 건너뛸 확률", "layer number · number below = skip probability"), 10, 16, { size: 12.5, weight: 500, color: css("--sub") });
    };
    const r = CS.row(el);
    CS.button(r, t("학습 step 하나 뽑기", "Draw one training step"), () => { inf = false; skip = p.map((q) => Math.random() < q); upd(); });
    CS.button(r, t("inference (모두 사용)", "Inference (use all)"), () => { inf = true; upd(); }, true);
    const ro = CS.readout(r);
    function upd() { const c = skip.filter((v) => v).length; ro.textContent = inf ? t("24 layer 모두", "all 24 layers") : t(`이번 step: ${c}개 건너뜀 (평균 4.8개)`, `this step: ${c} skipped (4.8 on average)`); st.redraw(); }
    skip = p.map((q, i) => [7, 15, 19, 22].includes(i)); upd();
  });

  /* ---------- params ---------- */
  CS.reg("params", (el) => {
    const D = [["Cellpose CNN (CPnet)", 6600843, css("--muted")], ["MARS-Net (VGG19 + U-Net decoder)", 30200833, "#e6602f"], ["Cellpose-SAM (ViT-L)", 304592064, css("--seg")]];
    const st = CS.stage(el, { aspect: (w) => 230 / w, max: 980 });
    st.draw = (ctx, w, h) => {
      const top = 10, rowH = (h - top) / D.length, mx = D[2][1];
      D.forEach(([name, v, col], i) => { const y = top + i * rowH;
        CS.label(ctx, name, 10, y + 18, { size: 14 });
        const bw = Math.max(3, (w - 20) * v / mx); ctx.fillStyle = col; ctx.fillRect(10, y + 26, bw, Math.min(26, rowH - 40));
        const txt = `${(v / 1e6).toFixed(1)} M  (${v.toLocaleString("en-US")})`;
        CS.label(ctx, txt, bw + 18 < w - 230 ? 18 + bw : 18, y + 26 + Math.min(26, rowH - 40) / 2 + 5, { size: 13, weight: 600, color: bw + 18 < w - 230 ? css("--ink") : "#fff", halo: bw + 18 < w - 230 }); });
    };
    st.redraw();
  });
})();
