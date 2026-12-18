/* Segmentation 5 · 비교 그림 / comparison figure
   two: 확률 0.5 덩어리 (그림용) vs 공식 Cellpose-SAM 셀 (실제 출력) / blobs at probability 0.5 (illustrative) vs official Cellpose-SAM cells (real output) */
"use strict";
(() => {
  const { t } = CS;
  CS.reg("two", (el) => {
    const S = CS.scene(), { W, H, P, lab } = S, SC = window.SCENE;
    const dec = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
    const cm = dec(SC.cp_mask), img = CS.grayBitmap(S.img, W, H);
    const m = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) m[i] = P[i] >= 128 ? 1 : 0;
    const c = CS.components(m, W, H), cover = Array.from({ length: c.n + 1 }, () => new Set());
    for (let i = 0; i < W * H; i++) if (c.lab[i] && lab[i]) cover[c.lab[i]].add(lab[i]);
    const pal = [[22, 160, 120], [150, 80, 200], [40, 170, 200], [222, 170, 20], [47, 120, 222], [120, 150, 40]];
    const left = CS.bitmap(W, H, (i) => c.lab[i] ? (cover[c.lab[i]].size > 1 ? [225, 29, 72, 170] : [...pal[c.lab[i] % 6], 150]) : null);
    const right = CS.bitmap(W, H, (i) => cm[i] ? [...CS.cellRGB(cm[i]), 150] : null);
    const re = CS.edges(cm, W, H), rightE = CS.bitmap(W, H, (i) => re[i] ? [255, 255, 255, 230] : null);
    const g = CS.el("div", "grid2"); el.appendChild(g);
    [[left, null, t(`확률 ≥ 0.5 → 덩어리 ${c.n}개 (MARS-Net 방식)`, `probability ≥ 0.5 → ${c.n} blobs (MARS-Net style)`)],
     [right, rightE, t(`flow → 셀 ${SC.cp_n}개 (공식 Cellpose-SAM)`, `flow → ${SC.cp_n} cells (official Cellpose-SAM)`)]].forEach(([bmp, e, cap]) => {
      const box = CS.el("div"); g.appendChild(box);
      const st = CS.stage(box, { aspect: 1, max: 460 });
      st.draw = (ctx, w) => { CS.blit(ctx, img, 0, 0, w, w, true); CS.blit(ctx, bmp, 0, 0, w, w); if (e) CS.blit(ctx, e, 0, 0, w, w); };
      box.appendChild(CS.el("p", "cap", cap)); st.redraw();
    });
    el.appendChild(CS.el("div", "legend", `<span><i style="background:#e11d48"></i>${t("셀 둘이 합쳐진 덩어리", "blob covering two cells")}</span>`));
  });
})();
