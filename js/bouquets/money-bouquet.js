/*
 * Bouquet: Money Bouquet (from the owner's sister's graduation bouquet)
 * Seen from above: a round black pleated wrap holding rings of folded
 * bills, each rolled into a pointed loop, between rings of dark red roses,
 * with one rose at the heart. A glittery graduation cap with a gold tassel
 * rests on the upper left and a diploma tied with black ribbon on the lower
 * right. It grows out from the centre rose. Design space 1000 × 1000.
 */
(function () {
  "use strict";
  const BOUQUETS = (window.BOUQUETS = window.BOUQUETS || {});
  const F = window.Flora;
  const TAU = Math.PI * 2;
  const C = { x: 500, y: 500 };
  const DARK_ROSE = { deep: [30, 0, 6], mid: [112, 8, 24], lip: [170, 38, 52] };

  // rings from the heart outwards: bills [radius, count, length, width] and roses [radius, count, size]
  const BILLS = [[118, 9, 104, 70], [262, 21, 112, 72], [400, 32, 112, 70]];
  const ROSES = [[188, 14, 40], [334, 26, 38]];

  function build(rng) {
    const R = (a, b) => a + rng() * (b - a);
    const bills = [];
    BILLS.forEach(([r, n, L, W], ring) => {
      const off = R(0, TAU);
      for (let i = 0; i < n; i++) {
        const a = off + (i / n) * TAU + R(-0.03, 0.03);
        bills.push({ x: C.x + Math.cos(a) * r, y: C.y + Math.sin(a) * r, ang: a + R(-0.08, 0.08), L: L * R(0.94, 1.06), W: W * R(0.94, 1.06), shade: R(0.88, 1.04), t: 0.22 + ring * 0.16 + R(0, 0.04) });
      }
    });
    const roses = [{ x: C.x, y: C.y, R: 50, tilt: 0.12, rot: R(-0.5, 0.5), petals: F.rosePetals(rng), col: DARK_ROSE, t: 0.12 }];
    ROSES.forEach(([r, n, size], ring) => {
      const off = R(0, TAU);
      for (let i = 0; i < n; i++) {
        const a = off + ((i + 0.5) / n) * TAU + R(-0.05, 0.05);
        const d = r + R(-10, 10);
        roses.push({ x: C.x + Math.cos(a) * d, y: C.y + Math.sin(a) * d, R: size * R(0.92, 1.08), tilt: R(0.1, 0.3), rot: a + Math.PI / 2, petals: F.rosePetals(rng), col: DARK_ROSE, t: 0.28 + ring * 0.16 + R(0, 0.04) });
      }
    });
    const pleats = 44, rim = [];
    for (let i = 0; i < pleats; i++) rim.push({ a: (i / pleats) * TAU + R(-0.01, 0.01), out: R(482, 498), shade: R(0.75, 1.25) });
    const glitter = Array.from({ length: 40 }, () => ({ u: R(-0.46, 0.46), v: R(-0.46, 0.46), s: R(1.2, 2.6) }));
    return { bills, roses, rim, glitter };
  }

  // a bill rolled into a pointed loop, its tip pointing out from the centre
  function bill(P, b) {
    const ctx = P.ctx;
    const ca = Math.cos(b.ang), sa = Math.sin(b.ang);
    const at = (u, v) => ({ x: b.x + u * ca - v * sa, y: b.y + u * sa + v * ca });
    const L = b.L, W = b.W, k = b.shade;
    const base = at(-L / 2, 0), tip = at(L / 2, 0);
    ctx.beginPath();
    let p = at(-L / 2, -W * 0.2);
    ctx.moveTo(p.x, p.y);
    let c = at(-L * 0.02, -W * 0.66);
    p = at(L * 0.44, -W * 0.16);
    ctx.quadraticCurveTo(c.x, c.y, p.x, p.y);
    c = at(L * 0.52, 0);
    p = at(L * 0.44, W * 0.16);
    ctx.quadraticCurveTo(c.x, c.y, p.x, p.y);
    c = at(-L * 0.02, W * 0.66);
    p = at(-L / 2, W * 0.2);
    ctx.quadraticCurveTo(c.x, c.y, p.x, p.y);
    ctx.closePath();
    P.fill(
      F.lin(base.x, base.y, tip.x, tip.y, [[0, F.rgb(128, 136, 104, k)], [0.3, F.rgb(206, 196, 168, k)], [0.55, F.rgb(212, 216, 180, k)], [1, F.rgb(230, 232, 202, k)]]),
      [base.x, base.y, b.t, tip.x, tip.y, b.t + 0.08]
    );
    // the inside of the loop, seen down its opening
    const hole = at(-L * 0.16, 0);
    ctx.beginPath();
    ctx.ellipse(hole.x, hole.y, L * 0.2, W * 0.16, b.ang, 0, TAU);
    P.fill(F.rgb(84, 98, 72, k), b.t + 0.02);
    // the portrait's oval and the green corner number show from across the room
    const o = at(L * 0.14, -W * 0.06);
    ctx.beginPath();
    ctx.ellipse(o.x, o.y, L * 0.1, W * 0.14, b.ang, 0, TAU);
    P.fill(F.rgb(128, 140, 108, k), b.t + 0.05);
    const nm = at(L * 0.34, W * 0.12);
    ctx.beginPath();
    ctx.ellipse(nm.x, nm.y, L * 0.07, W * 0.06, b.ang, 0, TAU);
    P.fill(F.rgb(70, 110, 76, k), b.t + 0.07);
    P.detail(() => {
      // the fold down the middle
      ctx.beginPath();
      const f0 = at(-L * 0.36, 0), f1 = at(L * 0.4, 0);
      ctx.moveTo(f0.x, f0.y);
      ctx.lineTo(f1.x, f1.y);
      ctx.strokeStyle = "rgba(90,92,70,0.45)";
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  }

  function wrap(P, S) {
    const ctx = P.ctx;
    // pleated black satin: a fan of folds, alternately catching the light
    const n = S.rim.length;
    for (let i = 0; i < n; i++) {
      const r0 = S.rim[i], r1 = S.rim[(i + 1) % n];
      const a0 = r0.a, a1 = i + 1 < n ? r1.a : r1.a + TAU, am = (a0 + a1) / 2;
      F.path(ctx, [
        { x: C.x, y: C.y },
        { x: C.x + Math.cos(a0) * 452, y: C.y + Math.sin(a0) * 452 },
        { x: C.x + Math.cos(am) * r0.out, y: C.y + Math.sin(am) * r0.out },
        { x: C.x + Math.cos(a1) * 452, y: C.y + Math.sin(a1) * 452 },
      ]);
      const v = (i % 2 ? 44 : 78) * r0.shade;
      P.fill(F.rgb(v, v, v + 6), 0.04);
    }
    ctx.beginPath();
    ctx.arc(C.x, C.y, 430, 0, TAU);
    P.fill(F.rgb(26, 26, 30), 0.03);
  }

  // a glittery graduation cap, seen from above, with a gold tassel
  function cap(P, S) {
    const ctx = P.ctx, x = 252, y = 318, s = 196, a = -0.42;
    const ca = Math.cos(a), sa = Math.sin(a);
    const at = (u, v) => ({ x: x + (u * ca - v * sa) * s, y: y + (u * sa + v * ca) * s * 0.78 });
    F.path(ctx, [at(-0.5, -0.5), at(0.5, -0.5), at(0.5, 0.5), at(-0.5, 0.5)].map((p) => ({ x: p.x, y: p.y + 14 })));
    P.fill(F.rgb(4, 4, 6), 0.68);
    const board = [at(-0.5, -0.5), at(0.5, -0.5), at(0.5, 0.5), at(-0.5, 0.5)];
    F.path(ctx, board);
    P.fill(F.lin(board[0].x, board[0].y, board[2].x, board[2].y, [[0, F.rgb(84, 84, 96)], [0.5, F.rgb(46, 46, 54)], [1, F.rgb(70, 70, 82)]]), 0.7);
    P.detail(() => {
      for (const g of S.glitter) {
        const p = at(g.u, g.v);
        ctx.fillStyle = "rgba(235,235,245,0.8)";
        ctx.fillRect(p.x, p.y, g.s, g.s);
      }
    });
    // the button with a little gem, the cord across the board and the tassel hanging off the edge
    const mid = at(0, 0), edge = at(0.5, 0.18), end = { x: edge.x + 22, y: edge.y + 92 };
    ctx.lineCap = "round";
    F.line(ctx, [mid, edge, { x: edge.x + 10, y: edge.y + 40 }]);
    P.stroke(F.rgb(214, 172, 64), 0.72, 6);
    F.path(ctx, [{ x: edge.x + 2, y: edge.y + 36 }, { x: edge.x + 20, y: edge.y + 34 }, { x: end.x + 10, y: end.y }, { x: end.x - 12, y: end.y + 4 }]);
    P.fill(F.lin(edge.x, edge.y, end.x, end.y, [[0, F.rgb(236, 196, 84)], [1, F.rgb(176, 132, 40)]]), 0.74);
    ctx.beginPath();
    ctx.arc(mid.x, mid.y, 13, 0, TAU);
    P.fill(F.rgb(236, 240, 250), 0.72);
  }

  // a rolled diploma tied with black ribbon
  function diploma(P) {
    const ctx = P.ctx, x0 = 552, y0 = 802, x1 = 788, y1 = 612, w = 62;
    const L = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0);
    ctx.save();
    ctx.translate(x0, y0);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.rect(0, -w / 2, L, w);
    P.fill(F.lin(0, -w / 2, 0, w / 2, [[0, F.rgb(250, 250, 246)], [0.55, F.rgb(236, 234, 228)], [1, F.rgb(170, 168, 164)]]), 0.72);
    for (const e of [0, L]) {
      ctx.beginPath();
      ctx.ellipse(e, 0, 12, w / 2, 0, 0, TAU);
      P.fill(F.rgb(e ? 222 : 206, e ? 220 : 204, e ? 214 : 198), 0.73);
    }
    P.detail(() => {
      ctx.beginPath();
      for (let i = 0; i <= 30; i++) {
        const q = i * 0.6, r = (w / 2) * (i / 30);
        const px = L + Math.cos(q) * r * 0.35, py = Math.sin(q) * r;
        if (i) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      }
      ctx.strokeStyle = "rgba(120,118,110,0.7)";
      ctx.lineWidth = 2;
      ctx.stroke();
    });
    // ribbon band, bow and tails
    const m = L * 0.47;
    ctx.beginPath();
    ctx.rect(m - 7, -w / 2 - 2, 14, w + 4);
    P.fill(F.rgb(10, 10, 12), 0.76);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(m + s * 22, -w / 2 - 6, 22, 11, s * 0.5, 0, TAU);
      P.fill(F.rgb(16, 16, 18), 0.77);
      ctx.lineCap = "round";
      F.line(ctx, [{ x: m, y: -w / 2 }, { x: m + s * 16, y: -w / 2 - 30 }, { x: m + s * 34, y: -w / 2 - 70 }]);
      P.stroke(F.rgb(12, 12, 14), 0.78, 7);
    }
    ctx.restore();
  }

  function draw(P, S) {
    const ctx = P.ctx;
    ctx.lineJoin = "round";
    wrap(P, S);
    // outer rings first so inner ones overlap them, like the real thing
    const byRadius = (o) => -Math.hypot(o.x - C.x, o.y - C.y);
    const items = S.bills.map((b) => ({ b, d: byRadius(b) + 30 })).concat(S.roses.map((r) => ({ r, d: byRadius(r) })));
    items.sort((a, b) => a.d - b.d);
    for (const it of items) {
      if (it.b) bill(P, it.b);
      else F.rose(P, it.r);
    }
    cap(P, S);
    diploma(P);
  }

  BOUQUETS["money-bouquet"] = {
    id: "money-bouquet",
    name: "Money Bouquet",
    blurb: "folded bills, dark red roses, cap and diploma",
    width: 1000,
    height: 1000,
    seed: 3107,
    duration: 7.5,
    growFrom: { x: 0.5, y: 0.5 }, // grows out of the rose at its heart
    envelopeAnchor: { x: 840, y: 880, w: 110 },
    build,
    draw,
  };
})();
