/*
 * Bouquet: Tulips
 * Eleven cup-shaped tulips in pink, white and yellow, broad leaves, a twine tie.
 * Design space 1000 × 1250.
 */
(function () {
  "use strict";
  const BOUQUETS = (window.BOUQUETS = window.BOUQUETS || {});
  const F = window.Flora;

  const C = { x: 500, y: 460 };
  const BIND = { x: 500, y: 1000 };
  const COLORS = { pink: [240, 118, 160], white: [246, 242, 232], yellow: [250, 210, 78] };
  const TULIPS = [
    [500, 250, "pink"], [355, 300, "yellow"], [645, 295, "white"],
    [235, 420, "white"], [425, 395, "pink"], [585, 400, "yellow"], [765, 420, "pink"],
    [320, 535, "pink"], [500, 520, "white"], [680, 540, "yellow"], [500, 650, "pink"],
  ];
  const stemTime = (y) => 0.3 * Math.max(0, Math.min(1, (1230 - y) / 1000));

  function build(rng) {
    const R = (a, b) => a + rng() * (b - a);
    const tulips = TULIPS.map(([x, y, c], i) => {
      const dx = x - C.x;
      return {
        x: C.x + dx * 1.18 + R(-10, 10), y: C.y + (y - C.y) * 1.12 + R(-8, 8) + 110, R: R(112, 124), color: COLORS[c],
        ang: Math.atan2(dx, 640) * 1.1 + R(-0.08, 0.08), depth: y + R(-20, 20), key: Math.hypot(dx, y - C.y) + R(-60, 60),
      };
    });
    tulips.slice().sort((a, b) => a.key - b.key).forEach((t, i, arr) => (t.t = 0.32 + (0.4 * i) / (arr.length - 1)));
    tulips.sort((a, b) => a.depth - b.depth);
    const stems = tulips.map((t) => {
      const x0 = BIND.x + R(-24, 24);
      return { x0, y0: BIND.y, cx: x0 + (t.x - x0) * 0.3, cy: BIND.y - (BIND.y - t.y) * 0.55, x1: t.x, y1: t.y, w: R(8, 10) };
    });
    const leaves = [];
    for (let i = 0; i < 10; i++) {
      const side = i % 2 ? 1 : -1;
      const y = R(720, 960);
      leaves.push({
        x: BIND.x + side * R(10, 40), y, ang: -Math.PI / 2 + side * R(0.35, 1.05), L: R(260, 380), W: R(66, 88),
        bend: side * R(0.05, 0.25), shade: R(0.75, 1.0), t: stemTime(y) + 0.04,
      });
    }
    const low = Array.from({ length: 11 }, (_, i) => ({ x0: BIND.x - 30 + i * 6, x1: BIND.x - 55 + i * 11 + R(-3, 3), y1: R(1205, 1235) }));
    return { tulips, stems, leaves, low };
  }

  function draw(P, S) {
    const ctx = P.ctx;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const stemColor = F.lin(0, 1230, 0, 300, [[0, F.rgb(56, 96, 52)], [1, F.rgb(98, 146, 84)]]);
    for (const s of S.low) {
      ctx.beginPath();
      ctx.moveTo(s.x0, BIND.y - 10);
      ctx.lineTo(s.x1, s.y1);
      P.stroke(stemColor, [0, 1230, 0, 0, 300, 0.3], 10);
    }
    S.leaves.filter((_, i) => i < 4).forEach((l) => F.leaf(P, l));
    for (const s of S.stems) {
      ctx.beginPath();
      ctx.moveTo(s.x0, s.y0);
      ctx.quadraticCurveTo(s.cx, s.cy, s.x1, s.y1);
      P.stroke(stemColor, [0, 1230, 0, 0, 300, 0.3], s.w);
    }
    S.leaves.filter((_, i) => i >= 4).forEach((l) => F.leaf(P, l));
    S.tulips.forEach((t) => F.tulip(P, t));
    F.twine(P, { x: BIND.x, y: BIND.y, w: 90, t: 0.1 });
  }

  BOUQUETS.tulips = {
    id: "tulips",
    name: "Tulips",
    blurb: "pink, white and yellow tulips",
    width: 1000,
    height: 1250,
    seed: 314,
    duration: 7.5,
    envelopeAnchor: { x: 545, y: 1040, w: 90 },
    build,
    draw,
  };
})();
