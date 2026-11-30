/*
 * Bouquet: Pink Lily
 * One big stargazer-style lily (deep pink to white edges, freckles) on a
 * stem with four leaves, growing from a scaly bulb with roots.
 * Design space 1600 × 1000.
 */
(function () {
  "use strict";
  const BOUQUETS = (window.BOUQUETS = window.BOUQUETS || {});
  const F = window.Flora;
  const rgb = F.rgb;

  const STYLE = {
    outerW: 0.21, innerW: 0.29, innerL: 0.95, cup: 0.85, curl: 0.72, shapeP: 0.8, throatR: 0.17,
    light: [0.6, 0.4],
    throat: [rgb(150, 182, 86), rgb(225, 120, 165)],
    front: (br) => [
      [0, rgb(150, 185, 90, br)], [0.1, rgb(214, 222, 150, br)], [0.2, rgb(205, 42, 112, br)],
      [0.5, rgb(236, 92, 154, br)], [0.8, rgb(250, 172, 204, br)], [1, rgb(255, 234, 242, br)],
    ],
    back: (br) => [[0, rgb(120, 150, 80, br)], [0.4, rgb(222, 150, 182, br)], [1, rgb(246, 215, 228, br)]],
    edge: { col: "rgba(255,240,246,0.78)", w: 0.075 },
    spots: { n: 16, u: [0.16, 0.5], v: 0.55, r: [0.006, 0.013], col: "rgba(130,8,58,0.85)" },
    midrib: { front: "rgba(175,20,85,0.55)", back: "rgba(90,120,60,0.4)", w: 0.02 },
    outline: 0.75, outlineW: 0.014,
    stamen: { r: 0.42, z: 0.6, fil: rgb(225, 232, 190), anther: rgb(150, 70, 30), aw: 0.07, ah: 0.024 },
    pistil: { fil: rgb(200, 216, 150), stigma: rgb(140, 168, 82) },
  };

  const FLOWER = { x: 800, y: 445, R: 570, tilt: 0.5, rot: 0.0, spin: 0.1, t: 0.36 };
  const STEM_TOP = { x: 800, y: 560 }, STEM_BOT = { x: 795, y: 835 };
  const BULB = { x: 795, y: 868 };
  const stemTime = (y) => 0.08 + 0.22 * Math.max(0, Math.min(1, (835 - y) / 275));

  function build(rng) {
    const R = (a, b) => a + rng() * (b - a);
    const f = Object.assign(F.bloomParts(rng, STYLE), FLOWER);
    const leaves = [
      { x: 806, y: 660, ang: 0.05, L: 300, W: 60, bend: 0.2 },
      { x: 790, y: 708, ang: Math.PI - 0.05, L: 310, W: 62, bend: -0.22 },
      { x: 800, y: 772, ang: 0.32, L: 240, W: 50, bend: 0.22 },
      { x: 792, y: 812, ang: Math.PI - 0.3, L: 220, W: 46, bend: -0.2 },
    ].map((l) => Object.assign(l, { shade: R(0.85, 1.05), t: stemTime(l.y) + 0.03 }));
    const roots = [];
    const grow = (x, y, ang, len, w, depth) => {
      const ex = x + Math.cos(ang) * len, ey = Math.min(995, y + Math.sin(ang) * len);
      const bend = R(-0.35, 0.35);
      roots.push({
        x, y, ex, ey, w, depth,
        cx: (x + ex) / 2 + Math.cos(ang + Math.PI / 2) * len * bend * 0.4,
        cy: (y + ey) / 2 + Math.sin(ang + Math.PI / 2) * len * bend * 0.4,
      });
      if (depth < 3) {
        const n = depth === 0 ? 2 : 2 + (rng() < 0.4 ? 1 : 0);
        for (let i = 0; i < n; i++) grow(ex, ey, ang + R(-0.7, 0.7), len * R(0.6, 0.78), w * 0.62, depth + 1);
      }
    };
    for (let i = 0; i < 7; i++) {
      grow(BULB.x + (i - 3) * 12, BULB.y + 30, Math.PI / 2 + (i - 3) * 0.36 + R(-0.1, 0.1), R(42, 60), 6, 0);
    }
    return { f, leaves, roots };
  }

  function draw(P, S) {
    const ctx = P.ctx;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const r of S.roots) {
      ctx.beginPath();
      ctx.moveTo(r.x, r.y);
      ctx.quadraticCurveTo(r.cx, r.cy, r.ex, r.ey);
      P.stroke(rgb(208, 184, 140, 1 - r.depth * 0.12), 0.01 + r.depth * 0.025, Math.max(1.2, r.w));
    }
    // bulb: overlapping scales
    for (const [dx, dy, rx, ry] of [[-34, 6, 30, 40], [34, 6, 30, 40], [-14, -4, 30, 46], [14, -4, 30, 46], [0, 4, 34, 44]]) {
      ctx.beginPath();
      ctx.ellipse(BULB.x + dx, BULB.y + dy, rx, ry, dx * 0.012, 0, Math.PI * 2);
      P.fill(
        F.lin(BULB.x + dx - rx, 0, BULB.x + dx + rx, 0, [[0, rgb(170, 150, 112)], [0.5, rgb(240, 228, 200)], [1, rgb(165, 145, 108)]]),
        0.05
      );
      P.detail(() => {
        ctx.beginPath();
        ctx.ellipse(BULB.x + dx, BULB.y + dy, rx, ry, dx * 0.012, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(0,0,0,0.45)";
        ctx.lineWidth = 2.5;
        ctx.stroke();
      });
    }
    ctx.beginPath();
    ctx.moveTo(STEM_BOT.x, STEM_BOT.y);
    ctx.bezierCurveTo(772, 770, 828, 670, STEM_TOP.x, STEM_TOP.y);
    P.stroke(F.lin(0, 835, 0, 560, [[0, rgb(56, 92, 40)], [1, rgb(92, 140, 62)]]), [0, 835, 0.08, 0, 560, 0.3], 26);
    S.leaves.forEach((l) => F.leaf(P, l));
    F.bloom(P, S.f, STYLE);
  }

  BOUQUETS["pink-lily"] = {
    id: "pink-lily",
    name: "Pink Lily",
    blurb: "one stargazer lily, bulb and roots",
    width: 1600,
    height: 1000,
    seed: 7,
    duration: 7.5,
    envelopeAnchor: { x: 860, y: 820, w: 100 },
    build,
    draw,
  };
})();
