/* Cell tracking 1 · 문제 그림 / figures
   movie: 합성 movie (영상 · detection · 정답 track) + 자라는 lineage tree, events: 사건마다 frame 띠, ways: 두 가지 방식 그림
   movie: the synthetic movie (image · detections · true tracks) + a growing lineage tree, events: a frame strip per event, ways: the two approaches */
"use strict";
(() => {
  const { t } = CS, D = TRK;
  const ORDER = [1, 2, 3, 9, 6, 4, 5];   // lineage tree 뿌리 순서 / root order in the lineage tree

  // 정답 track 겹쳐 그리기: 꼬리 (지난 4 frame), 윤곽, 번호 / true tracks: tail (last 4 frames), outline, number
  function tracksLayer(ctx, v, tt) {
    D.ids.forEach((id) => {
      if (!D.alive(id, tt)) return;
      const c = D.cells[id], pts = [];
      for (let k = Math.max(0, tt - 4); k <= tt; k++) {
        if (D.alive(id, k)) pts.push(c.pos[k]); else if (c.parent && D.alive(c.parent, k)) pts.push(D.cells[c.parent].pos[k]);
      }
      ctx.strokeStyle = D.col(id, 0.95); ctx.lineWidth = 2.5; ctx.lineJoin = "round"; ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(v.X(x), v.Y(y)) : ctx.moveTo(v.X(x), v.Y(y)))); ctx.stroke();
      const [x, y] = c.pos[tt], r = c.r[tt] * v.s;
      ctx.save(); ctx.translate(v.X(x), v.Y(y)); ctx.rotate(c.ang); ctx.scale(1.15, 0.88); ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.restore();
      ctx.strokeStyle = D.col(id); ctx.lineWidth = 2.2; ctx.stroke();
      CS.label(ctx, String(id), v.X(x) + r * 0.95, v.Y(y) - r * 0.75, { size: v.s > 3 ? 14 : 12, weight: 800, color: D.col(id), haloColor: "#000" });
    });
  }
  // detection 표시: 지난 frame은 빈 동그라미, 지금 frame은 + / detections: hollow circles for the previous frame, + for this frame
  function detLayer(ctx, v, tt, prev = true) {
    if (prev && tt > 0) D.frames[tt - 1].forEach((d) => { ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(v.X(d.x), v.Y(d.y), Math.max(3, 1.4 * v.s), 0, 7); ctx.stroke(); });
    D.frames[tt].forEach((d) => D.cross(ctx, v.X(d.x), v.Y(d.y), Math.max(4, 1.8 * v.s), "#fff", 2.2));
  }
  // 정답 lineage tree 설정 / settings of the true lineage tree
  const treeOpt = () => ({
    order: ORDER,
    bands: [{ keys: [4, 5], t0: 10, t1: 11, text: t("합쳐짐", "merged") }],
    marks: [{ key: 9, t: 3, kind: "enter", text: t("들어옴", "enters") }, { key: 6, t: 14, kind: "leave", text: t("나감", "leaves") }],
  });
  const gtWithGap = () => D.gtTracks().map((tr) => (tr.key === 6 ? { ...tr, gaps: [5] } : tr));

  /* ---------- movie: 합성 movie + lineage tree ---------- */
  CS.reg("movie", (el) => {
    let tt = 0, mode = "trk", acc = 0;
    const wide = (w) => w >= 640;
    const st = CS.stage(el, { aspect: (w) => (wide(w) ? 0.6 * 0.625 : (0.625 * w + 12 + Math.max(250, 0.7 * w)) / w), max: 980 });
    st.draw = (ctx, w, h) => {
      const mw = wide(w) ? Math.round(w * 0.6) : w, mh = mw * 0.625;
      const v = D.view([0, 0, D.W, D.H], [0, 0, mw, mh]);
      D.image(ctx, tt, v);
      if (mode === "det") { ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(0, 0, mw, mh); detLayer(ctx, v, tt); }
      if (mode === "trk") tracksLayer(ctx, v, tt);
      CS.label(ctx, `frame ${tt} / ${D.T - 1}`, 10, 22, { size: 14, weight: 700, color: "#fff", haloColor: "#000" });
      const ev = D.EVENTS.find((e) => e.t === tt);
      if (ev) { const txt = t(ev.ko, ev.en), s = D.fitSize(ctx, txt, mw - 30, 14, 700);
        ctx.font = D.font(s, 700); const tw = ctx.measureText(txt).width;
        ctx.fillStyle = "rgba(0,0,0,.72)"; D.rrect(ctx, 8, mh - 34, tw + 18, 26, 8); ctx.fill();
        CS.label(ctx, txt, 17, mh - 16, { size: s, weight: 700, color: "#ffd166", halo: false }); }
      const tr = wide(w) ? [mw + 14, 0, w - mw - 14, mh] : [0, mh + 12, w, h - mh - 12];
      CS.label(ctx, t("lineage tree (정답)", "lineage tree (the answer)"), tr[0] + 4, tr[1] + 14, { size: 13, weight: 700, color: CS.css("--sub") });
      D.tree(ctx, [tr[0], tr[1] + 18, tr[2], tr[3] - 18], gtWithGap(), { ...treeOpt(), cur: tt });
    };
    const r1 = CS.row(el);
    const sl = CS.slider(r1, { label: "frame", min: 0, max: D.T - 1, value: 0 }, (v) => { lp.stop(); playB.textContent = t("▶ 재생", "▶ Play"); tt = v; st.redraw(); });
    const r2 = CS.row(el);
    const lp = CS.loop(el, (dt) => { acc += dt; if (acc > 0.55) { acc = 0; tt++; sl.set(tt); st.redraw(); } if (tt >= D.T - 1) { playB.textContent = t("▶ 재생", "▶ Play"); return false; } return true; });
    const playB = CS.button(r2, t("▶ 재생", "▶ Play"), () => {
      if (lp.running) { lp.stop(); playB.textContent = t("▶ 재생", "▶ Play"); return; }
      if (tt >= D.T - 1) { tt = 0; sl.set(0); st.redraw(); }
      acc = 0; lp.start(); playB.textContent = t("❚❚ 멈춤", "❚❚ Pause");
    });
    CS.buttons(r2, [["img", t("영상", "Image")], ["det", t("detection만", "Detections only")], ["trk", t("정답 track", "True tracks")]], (k) => { mode = k; st.redraw(); }, mode);
    st.redraw();
  });

  /* ---------- events: 사건 일곱 가지 / seven events ---------- */
  const EV = [
    { k: "move", lab: ["이동", "Move"], frames: [2, 3, 4], box: [12, 48, 64, 76],
      ko: "빠른 셀 2는 frame마다 약 8 단위 (셀 지름의 두 배)를 간다. 이동이 클수록 '가장 가까운 점끼리 잇기'가 틀리기 쉽다.",
      en: "Fast cell 2 moves about 8 units per frame (two cell diameters). The bigger the step, the easier it is for 'link the nearest dots' to go wrong." },
    { k: "pass", lab: ["가까이 지나감", "Close pass"], frames: [5, 6, 7], box: [42, 44, 84, 72],
      ko: "셀 2가 셀 3이 방금 있던 자리를 지나간다. frame 7의 셀 2는 frame 6의 셀 3 자리에 가장 가깝다.",
      en: "Cell 2 passes the spot cell 3 has just left. In frame 7, cell 2 sits closest to where cell 3 was in frame 6." },
    { k: "divide", lab: ["분열", "Division"], frames: [7, 8, 9], box: [28, 16, 58, 42],
      ko: "셀 1이 둥글게 커진 뒤 둘 (7, 8)로 나뉜다. 짝이 1 대 1이 아니라 1 대 2가 되고, lineage에 부모 → 딸을 적는다.",
      en: "Cell 1 rounds up and splits into two (7, 8). The link is one-to-two instead of one-to-one, and the lineage records parent → daughters." },
    { k: "enter", lab: ["들어옴", "Enters"], frames: [2, 3, 4], box: [-8, 70, 28, 94],
      ko: "셀 9가 화면 밖에서 들어온다. 앞 frame에 짝이 없는 것이 맞는 답이다.",
      en: "Cell 9 comes in from outside the field. Having no partner in the previous frame is the right answer here." },
    { k: "gap", lab: ["빠짐 (gap)", "Missed (gap)"], frames: [4, 5, 6], box: [112, 10, 140, 34],
      ko: "detector가 frame 5에서 셀 6을 놓쳤다. 셀은 그대로 있는데 track이 둘로 끊길 수 있다.",
      en: "The detector missed cell 6 in frame 5. The cell is still there, but its track can break in two." },
    { k: "merge", lab: ["붙어서 합쳐짐", "Touching, merged"], frames: [9, 10, 11, 12], box: [114, 74, 142, 96],
      ko: "붙은 셀 4와 5를 segmentation이 frame 10–11에서 한 덩어리로 잡았다. 한 셀이 사라졌다 나타난 것처럼 보이고, 다시 나뉠 때 이름이 바뀔 수 있다.",
      en: "Segmentation took the touching cells 4 and 5 as one blob in frames 10–11. It looks like one cell vanishing and coming back, and the names can swap when they separate." },
    { k: "leave", lab: ["나감", "Leaves"], frames: [13, 14, 15], box: [134, 0, 168, 22],
      ko: "셀 6이 오른쪽 끝으로 나간다. 뒤 frame에 짝이 없는 것이 맞는 답이다.",
      en: "Cell 6 leaves at the right edge. Having no partner in the next frame is the right answer here." },
  ];
  CS.reg("events", (el) => {
    let ev = EV[1];
    // 좁으면 한 줄에 2장 / two panels per row when narrow
    const geo = (w) => { const n = ev.frames.length, gap = 8, bw = ev.box[2] - ev.box[0], bh = ev.box[3] - ev.box[1];
      let cols = n; if ((w - gap * (n - 1)) / n < 150) cols = 2;
      const pw = (w - gap * (cols - 1)) / cols, ph = Math.min(pw * bh / bw, 300); return { n, gap, cols, rows: Math.ceil(n / cols), pw, ph }; };
    const st = CS.stage(el, { aspect: (w) => { const g = geo(w); return (g.rows * (g.ph + 30) - 6) / w; }, max: 980 });
    st.draw = (ctx, w) => {
      const g = geo(w), mut = CS.css("--muted");
      ev.frames.forEach((tt, i) => {
        const X = (i % g.cols) * (g.pw + g.gap), Y0 = Math.floor(i / g.cols) * (g.ph + 30), v = D.view(ev.box, [X, Y0, g.pw, g.ph]);
        ctx.fillStyle = CS.css("--wash"); ctx.fillRect(v.ox, v.oy, v.w, v.h);
        D.image(ctx, tt, v);
        // 지난 frame의 detection (빈 동그라미) / previous-frame detections (hollow circles)
        if (tt > 0) D.frames[tt - 1].forEach((d) => { ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(v.X(d.x), v.Y(d.y), Math.max(2.5, 1.1 * v.s), 0, 7); ctx.stroke(); });
        ctx.save(); ctx.beginPath(); ctx.rect(v.ox, v.oy, v.w, v.h); ctx.clip();
        D.frames[tt].forEach((d) => {
          D.cross(ctx, v.X(d.x), v.Y(d.y), Math.max(4, 1.6 * v.s), "#fff", 2);
          const txt = d.ids.join("+"), c = d.ids.length > 1 ? "#ffd166" : D.col(d.ids[0]);
          CS.label(ctx, txt, v.X(d.x) + 5, v.Y(d.y) - 6, { size: g.pw > 170 ? 14 : 12, weight: 800, color: c, haloColor: "#000" });
        });
        // 빠진 detection: 점선 빨간 고리 / missed detection: dashed red ring
        D.ids.forEach((id) => { if ((D.MISS[id] || []).includes(tt)) { const [x, y] = D.cells[id].pos[tt];
          ctx.strokeStyle = "#ff6b6b"; ctx.setLineDash([4, 3]); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(v.X(x), v.Y(y), D.cells[id].r[tt] * v.s * 1.35, 0, 7); ctx.stroke(); ctx.setLineDash([]);
          CS.label(ctx, t("detection 없음", "no detection"), v.X(x), v.Y(y) + D.cells[id].r[tt] * v.s * 1.35 + 14, { align: "center", size: 12, weight: 700, color: "#ff8a8a", haloColor: "#000" }); } });
        ctx.restore();
        // 화면 밖 / outside the field
        if (ev.box[0] < 0 || ev.box[2] > D.W) { const xa = ev.box[0] < 0 ? v.ox : v.X(D.W), xb = ev.box[0] < 0 ? v.X(0) : v.ox + v.w;
          ctx.fillStyle = CS.css("--wash"); ctx.fillRect(xa, v.oy, xb - xa, v.h);
          ctx.save(); ctx.translate((xa + xb) / 2, v.oy + v.h / 2); ctx.rotate(-Math.PI / 2); CS.label(ctx, t("화면 밖", "outside"), 0, 4, { align: "center", size: 11, color: mut }); ctx.restore(); }
        ctx.strokeStyle = CS.css("--line"); ctx.lineWidth = 1; ctx.strokeRect(v.ox + 0.5, v.oy + 0.5, v.w - 1, v.h - 1);
        CS.label(ctx, `frame ${tt}`, X + g.pw / 2, Y0 + g.ph + 18, { align: "center", size: 13, weight: 700, color: CS.css("--sub") });
      });
    };
    const r = CS.row(el);
    CS.buttons(r, EV.map((e) => [e.k, t(e.lab[0], e.lab[1])]), (k) => { ev = EV.find((e) => e.k === k); upd(); }, ev.k);
    const note = CS.el("p", "fig-note trk-evnote"); el.appendChild(note);
    const upd = () => { note.textContent = t(ev.ko, ev.en); st.redraw(); };
    upd();
  });

  /* ---------- ways: 두 가지 방식 / the two approaches ---------- */
  // 작은 그림 세 가지: 영상 frame, detection 점, track / three small icons: image frames, detection dots, tracks
  const MINI = [[[0.25, 0.35], [0.38, 0.4], [0.52, 0.42]], [[0.7, 0.72], [0.66, 0.6], [0.6, 0.5]], [[0.3, 0.75], [0.3, 0.75], [0.3, 0.75]]];
  function icon(ctx, kind, x, y, w, h) {
    const n = 3, pw = Math.min((w - 12) / 2.2, h - 8), ph = pw * 0.8, dx = (w - pw - 8) / (n - 1), dy = Math.min(8, (h - ph - 4) / (n - 1));
    for (let f = 0; f < n; f++) {
      const X = x + 4 + f * dx, Y = y + (h - ph) / 2 + (n - 1 - f) * dy - dy;
      ctx.fillStyle = "#0d1015"; ctx.strokeStyle = CS.css("--line"); ctx.lineWidth = 1; ctx.fillRect(X, Y, pw, ph); ctx.strokeRect(X, Y, pw, ph);
      MINI.forEach((p, c) => {
        const [u, vv] = p[f], cx = X + u * pw, cy = Y + vv * ph;
        if (kind === "frames") { ctx.fillStyle = "rgba(220,224,230,.9)"; ctx.beginPath(); ctx.arc(cx, cy, Math.max(2.5, pw * 0.08), 0, 7); ctx.fill(); }
        if (kind === "dots") D.cross(ctx, cx, cy, Math.max(3, pw * 0.07), "#fff", 1.6);
        if (kind === "tracks") { ctx.fillStyle = D.col(c + 1); ctx.beginPath(); ctx.arc(cx, cy, Math.max(2.5, pw * 0.07), 0, 7); ctx.fill();
          if (f > 0) { const [u0, v0] = p[f - 1]; ctx.strokeStyle = D.col(c + 1); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(X - dx + u0 * pw, Y + dy + v0 * ph); ctx.lineTo(cx, cy); ctx.stroke(); } }
      });
    }
  }
  CS.reg("ways", (el) => {
    const wide = (w) => w >= 600;
    const st = CS.stage(el, { aspect: (w) => (wide(w) ? 300 / w : 560 / w), max: 980 });
    st.draw = (ctx, w) => {
      const acc = CS.css("--acc"), accw = CS.css("--accw"), sub = CS.css("--sub"), mut = CS.css("--muted");
      const rows = [
        { title: t("tracking-by-detection (표준)", "tracking-by-detection (the standard)"), note: t("이 단계의 4개 model 모두 이 틀", "all four models of this stage use this frame"),
          items: [["icon", "frames"], ["proc", t("frame마다 detection · segmentation", "detect / segment each frame")], ["icon", "dots"], ["proc", t("frame 사이 linking", "link between frames")], ["icon", "tracks"]] },
        { title: t("detection과 linking을 함께", "detection and linking together"), note: t("한 network가 둘 다 (이 단계에서는 다루지 않음)", "one network does both (not covered in this stage)"),
          items: [["icon", "frames"], ["proc", t("한 model이 찾기와 잇기를 함께", "one model finds and links together"), 3], ["icon", "tracks"]] },
      ];
      const lab = (k) => ({ frames: t("영상 frame들", "image frames"), dots: t("이름 없는 점", "unnamed dots"), tracks: t("track + lineage", "tracks + lineage") }[k]);
      const drawItem = (it, x, y, iw, ih) => {
        if (it[0] === "icon") { icon(ctx, it[1], x, y, iw, ih - 18); CS.label(ctx, lab(it[1]), x + iw / 2, y + ih - 3, { align: "center", size: 12.5, weight: 600, color: sub }); }
        else D.box(ctx, x, y + 4, iw, ih - 14, it[1], { fill: accw, stroke: acc, color: CS.css("--ink"), size: 14 });
      };
      if (wide(w)) {
        const cols = 5, ag = 30, iw = (w - ag * (cols - 1)) / cols, ih = 100;
        rows.forEach((r, ri) => {
          const Y = ri * 150;
          CS.label(ctx, r.title, 0, Y + 16, { size: 15, weight: 800, color: acc });
          CS.label(ctx, r.note, w, Y + 16, { size: 12.5, weight: 500, color: mut, align: "right" });
          let c = 0, prevR = null;
          r.items.forEach((it) => {
            const span = it[2] || 1, x = c * (iw + ag), wi = span * iw + (span - 1) * ag;
            if (prevR != null) D.arrow(ctx, prevR + 4, Y + 28 + ih / 2 - 6, x - 4, Y + 28 + ih / 2 - 6, mut, 2);
            drawItem(it, x, Y + 28, wi, ih); prevR = x + wi; c += span;
          });
        });
      } else {
        const cw = (w - 12) / 2, ih = 70, ag = 22;
        rows.forEach((r, ri) => {
          const X = ri * (cw + 12);
          ctx.font = D.font(13, 800); const tl = D.wrap(ctx, r.title, cw);
          tl.forEach((l, i) => CS.label(ctx, l, X, 14 + i * 16, { size: 13, weight: 800, color: acc }));
          let Y = 22 + tl.length * 16, slots = 0;
          r.items.forEach((it) => {
            const span = it[2] || 1, hi = span * ih + (span - 1) * ag;
            if (slots) D.arrow(ctx, X + cw / 2, Y - ag + 2, X + cw / 2, Y - 3, mut, 2);
            drawItem(it, X, Y, cw, hi); Y += hi + ag; slots += span;
          });
          ctx.font = D.font(11.5, 500); D.wrap(ctx, r.note, cw).forEach((l, i) => CS.label(ctx, l, X, Y - 4 + i * 14, { size: 11.5, weight: 500, color: mut }));
        });
      }
    };
    st.redraw();
  });
})();
