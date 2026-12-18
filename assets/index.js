/* 처음 page 그림 / home page figures
   stages: 세 단계 그림 (누르면 이동), timeline: 발표 연도 (누르면 이동)
   stages: the three stages (tap to open), timeline: years of publication (tap to open) */
"use strict";
(() => {
  const { t, css } = CS;
  const href = (slug) => slug + (CS.ko ? "-KR.html" : ".html");

  CS.reg("stages", (el) => {
    const S = CS.scene(), { W, H, lab } = S;
    const img = CS.grayBitmap(S.img, W, H), e = CS.edges(lab, W, H);
    const cells = CS.bitmap(W, H, (i) => e[i] ? [255, 255, 255, 255] : lab[i] ? [...CS.cellRGB(lab[i]), 150] : null);
    // 셀 경계 점 (셀 1) / boundary points of cell 1
    const pts = []; for (let i = 0; i < W * H; i++) if (e[i] && lab[i] === 1) pts.push([i / W | 0, i % W]);
    const [c1y, c1x] = S.centers[0];
    pts.sort((a, b) => Math.atan2(a[0] - c1y, a[1] - c1x) - Math.atan2(b[0] - c1y, b[1] - c1x));
    const g = CS.el("div", "grid3"); el.appendChild(g);
    const panels = [
      ["seg-1-problem", "Segmentation", t("영상 → 셀마다 번호", "image → a number per cell"), css("--seg")],
      ["trk-1-problem", "Cell tracking", t("frame마다 같은 셀 잇기", "link the same cell across frames"), css("--trk")],
      ["ctr-1-problem", "Contour tracking", t("경계 위 점 잇기 → 경계 속도", "link edge points → edge speed"), css("--ctr")],
    ];
    const stages = [];
    let tm = 0;
    panels.forEach(([slug, name, sub, col], k) => {
      const a = CS.el("a", "card"); a.href = href(slug); a.style.padding = "10px"; g.appendChild(a);
      a.appendChild(CS.el("h3", "", `<span style="color:${col}">${k + 1}.</span> ${name}`));
      const box = CS.el("div"); a.appendChild(box);
      const st = CS.stage(box, { aspect: 1, max: 360 }); stages.push(st);
      a.appendChild(CS.el("p", "", sub));
      st.draw = (ctx, w) => {
        const s = w / W;
        if (k === 0) { CS.blit(ctx, img, 0, 0, w, w, true); CS.blit(ctx, cells, 0, 0, w, w); return; }
        CS.blit(ctx, img, 0, 0, w, w, true); ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(0, 0, w, w);
        if (k === 1) {
          // 셀 중심이 그리는 길 (그림용) / paths of the cell centres (illustration)
          S.centers.forEach(([y, x], j) => {
            const path = []; for (let q = 0; q <= 30; q++) { const u = q / 30 - 1 + (tm % 1) * 0; path.push([y + 14 * Math.sin(u * 2.2 + j) - 6 * u, x + 18 * Math.cos(u * 1.7 + j * 2) + 10 * u]); }
            const [R, G, B] = CS.cellRGB(j + 1); ctx.strokeStyle = `rgb(${R},${G},${B})`; ctx.lineWidth = 2.5; ctx.beginPath();
            path.forEach(([py, px], q) => q ? ctx.lineTo(px * s, py * s) : ctx.moveTo(px * s, py * s)); ctx.stroke();
            const [ey, ex] = path[path.length - 1]; ctx.fillStyle = `rgb(${R},${G},${B})`; ctx.beginPath(); ctx.arc(ex * s, ey * s, 6, 0, 7); ctx.fill();
            ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke();
          });
        } else {
          // 셀 1의 경계 점과 바깥 / 안쪽 화살표 (그림용) / cell 1 edge points with outward / inward arrows (illustration)
          const z = 2.2, cx = w / 2, cy = w / 2;
          const P = (py, px) => [cx + (px - c1x) * s * z, cy + (py - c1y) * s * z];
          ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.beginPath(); pts.forEach(([py, px], q) => { const [X, Y] = P(py, px); q ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.closePath(); ctx.stroke();
          for (let q = 0; q < pts.length; q += Math.max(1, Math.floor(pts.length / 18))) {
            const [py, px] = pts[q], [X, Y] = P(py, px), ang = Math.atan2(py - c1y, px - c1x), v = Math.sin(ang * 2 + tm * 2) * 14;
            ctx.strokeStyle = v > 0 ? "#f87171" : "#60a5fa"; ctx.lineWidth = 2.5; CS.arrow(ctx, X, Y, X + Math.cos(ang) * v, Y + Math.sin(ang) * v, 5);
            ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(X, Y, 2.5, 0, 7); ctx.fill();
          }
        }
      };
      st.redraw();
    });
    const lp = CS.loop(el, (dt) => { tm += dt * 0.5; stages[2].redraw(); });
    lp.start();
  });

  CS.reg("timeline", (el) => {
    const I = [
      ["seg", "U-Net", 2015, null], ["seg", "MARS-Net", 2021, "seg-2-mars-net"], ["seg", "Cellpose", 2021, "seg-3-cellpose"], ["seg", "SAM", 2023, null], ["seg", "Cellpose-SAM", 2025, "seg-4-cellpose-sam"],
      ["trk", "u-track", 2008, "trk-2-utrack"], ["trk", "btrack", 2021, "trk-3-btrack"], ["trk", "TrackMate 7", 2022, "trk-2-utrack"], ["trk", "Trackastra", 2024, "trk-4-trackastra"], ["trk", "Ultrack", 2025, "trk-5-ultrack"],
      ["ctr", "Mechanical", 2006, "ctr-2-mechanical"], ["ctr", "RAFT", 2020, "ctr-4-point-tracking"], ["ctr", "PIPs", 2022, "ctr-4-point-tracking"], ["ctr", "TAP-Vid", 2022, "ctr-4-point-tracking"],
      ["ctr", "Jang et al.", 2023, "ctr-3-jang2023"], ["ctr", "TAPIR", 2023, "ctr-4-point-tracking"], ["ctr", "CoTracker3", 2024, "ctr-4-point-tracking"],
    ];
    const lanes = { seg: ["Segmentation", "--seg"], trk: ["Cell tracking", "--trk"], ctr: ["Contour tracking", "--ctr"] };
    const hits = [];
    const st = CS.stage(el, { aspect: (w) => (w < 600 ? 640 : 460) / w, max: 980 });
    st.draw = (ctx, w, h) => {
      hits.length = 0;
      const y0 = 2005, y1 = 2029, padL = w < 600 ? 10 : 130, X = (y) => padL + (w - padL - 20) * (y - y0) / (y1 - y0), laneH = (h - 40) / 3;
      ctx.strokeStyle = css("--line"); ctx.lineWidth = 1;
      for (let y = 2005; y <= 2025; y += 5) { ctx.beginPath(); ctx.moveTo(X(y), 0); ctx.lineTo(X(y), h - 24); ctx.stroke(); CS.label(ctx, String(y), X(y), h - 6, { align: "center", size: 12, weight: 500, color: css("--muted"), halo: false }); }
      Object.entries(lanes).forEach(([k, [name, v]], li) => {
        const ly = 10 + li * laneH, col = css(v);
        ctx.fillStyle = css("--wash"); ctx.globalAlpha = 0.5; ctx.fillRect(0, ly, w, laneH - 8); ctx.globalAlpha = 1;
        CS.label(ctx, name, w < 600 ? 8 : 10, ly + 18, { size: 13, color: col });
        // 글자가 겹치지 않게 줄을 나눠 놓는다 / place labels in rows so that they never overlap
        const items = I.filter((it) => it[0] === k).sort((p, q) => p[2] - q[2]), rowEnd = [];
        ctx.font = `600 ${w < 600 ? 11.5 : 13}px ${css("--sans")}`;
        items.forEach(([, label, yr, slug]) => {
          const x = X(yr), tw = ctx.measureText(label).width + 22;
          let r = rowEnd.findIndex((e) => e < x - 10); if (r < 0) { r = rowEnd.length; rowEnd.push(0); }
          rowEnd[r] = x + tw;
          const y = ly + 26 + r * 24 + (w < 600 ? 14 : 2);
          ctx.fillStyle = slug ? col : css("--muted"); ctx.beginPath(); ctx.arc(x, y + 6, 7, 0, 7); ctx.fill();
          CS.label(ctx, label, x + 11, y + 11, { size: w < 600 ? 11.5 : 13, color: slug ? css("--ink") : css("--muted") });
          if (slug) hits.push([x, y + 6, slug]);
        });
      });
    };
    st.canvas.addEventListener("pointerdown", (ev) => { const [x, y] = st.pos(ev); const h = hits.find(([hx, hy]) => Math.hypot(hx - x, hy - y) < 18); if (h) location.href = href(h[2]); });
    st.redraw();
  });
})();
