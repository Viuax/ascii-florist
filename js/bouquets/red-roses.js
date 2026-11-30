/*
 * Bouquet: Red Roses
 * A dozen red roses with silver-dollar eucalyptus in a kraft-paper wrap.
 * Design space 1000 × 1250.
 */
(function () {
  "use strict";
  const BOUQUETS = (window.BOUQUETS = window.BOUQUETS || {});
  const F = window.Flora;

  const C = { x: 500, y: 450 };
  const ROSES = [
    [500, 300], [360, 345], [640, 345], [245, 460], [420, 450], [585, 450], [755, 460],
    [325, 575], [500, 570], [675, 575], [410, 680], [590, 680],
  ];
  const WRAP = { x: 500, y: 700, w: 600, h: 490, color: [196, 160, 112] };

  function build(rng) {
    const R = (a, b) => a + rng() * (b - a);
    const roses = ROSES.map(([x, y]) => {
      const dx = x - C.x, dyUp = C.y - y, dist = Math.hypot(dx, dyUp);
      return {
        x: C.x + (x - C.x) * 1.12 + R(-10, 10), y: C.y + (y - C.y) * 1.12 + R(-10, 10), R: R(108, 122),
        tilt: Math.min(0.75, 0.15 + dist / 520), rot: dist < 40 ? R(-0.5, 0.5) : Math.atan2(-dx, dyUp),
        petals: F.rosePetals(rng), depth: -dist + R(-40, 40), key: dist + R(-60, 60),
      };
    });
    roses.slice().sort((a, b) => a.key - b.key).forEach((r, i, arr) => (r.t = 0.3 + (0.42 * i) / (arr.length - 1)));
    roses.sort((a, b) => a.depth - b.depth);

    const euc = [];
    for (let i = 0; i < 11; i++) {
      const a = -Math.PI - 0.35 + ((Math.PI + 0.7) * (i + R(-0.3, 0.3))) / 10;
      const L = R(300, 380);
      euc.push({ x: C.x + Math.cos(a) * 190, y: C.y + 140 + Math.sin(a) * 160, ang: a, L, t: R(0.12, 0.22), leaves: F.eucalyptusLeaves(rng, 9) });
    }
    const leaves = [];
    for (let i = 0; i < 16; i++) {
      const a = R(-Math.PI * 1.05, 0.05);
      leaves.push({
        x: C.x + Math.cos(a) * R(150, 260), y: C.y + 80 + Math.sin(a) * R(130, 230), ang: a + R(-0.4, 0.4),
        L: R(110, 160), W: R(46, 62), bend: R(-0.15, 0.15), shade: R(0.55, 0.85), t: R(0.12, 0.2),
      });
    }
    const stems = Array.from({ length: 9 }, (_, i) => ({ x: 470 + i * 8 + R(-3, 3), y0: 1150, y1: R(1215, 1240) }));
    return { roses, euc, leaves, stems };
  }

  function draw(P, S) {
    const ctx = P.ctx;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const s of S.stems) {
      ctx.beginPath();
      ctx.moveTo(s.x, s.y0);
      ctx.lineTo(s.x, s.y1);
      P.stroke(F.rgb(60, 96, 44), 0.02, 9);
    }
    F.wrap(P, Object.assign({ part: "back", t: 0.05 }, WRAP));
    S.euc.forEach((e) => F.eucalyptus(P, e));
    S.leaves.forEach((l) => F.leaf(P, l));
    S.roses.forEach((r) => F.rose(P, r));
    F.wrap(P, Object.assign({ part: "front", t: 0.08 }, WRAP));
  }

  BOUQUETS["red-roses"] = {
    id: "red-roses",
    name: "Red Roses",
    blurb: "a dozen red roses, eucalyptus",
    width: 1000,
    height: 1250,
    seed: 1402,
    duration: 7.5,
    envelopeAnchor: { x: 560, y: 900, w: 100 },
    build,
    draw,
  };
})();
