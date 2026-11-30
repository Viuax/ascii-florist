/*
 * Bouquet: Garden Mix
 * Recreated from the owner's reference photo (736×552): pink lilies,
 * white and pink alstroemeria, purple spider mums, lily buds, leaves.
 * Reference coords (rx, ry) map to design space: X = rx*K, Y = (ry-90)*K.
 */
(function () {
  "use strict";
  const BOUQUETS = (window.BOUQUETS = window.BOUQUETS || {});
  const F = window.Flora;
  const K = 2.174;
  const X = (rx) => rx * K, Y = (ry) => (ry - 90) * K, S = (r) => r * K;
  const D = Math.PI / 180;

  // [style, rx, ry, rR(petal length, ref px), tilt, rot(deg), spin(deg), z, t]
  const FLOWERS = [
    ["lilyPink", 283, 352, 96, 0.22, 4, 99, 90, 0.62],                // the big front lily
    ["lilyPinkDeep", 128, 292, 112, 1.05, 82, 20, 40, 0.5],          // side lily, facing left
    ["alstroPink", 425, 162, 42, 0.45, -8, 15, 30, 0.3],
    ["alstroPink", 604, 385, 46, 0.9, -135, 40, 60, 0.42],
    ["alstroPink", 437, 518, 44, 0.35, 10, 5, 80, 0.36],
    ["alstroPink", 603, 512, 46, 0.4, -20, 30, 75, 0.4],
    ["alstroPink", 632, 188, 36, 1.0, -88, 0, 25, 0.34],
    ["alstroPink", 368, 503, 32, 0.5, 20, 50, 82, 0.38],
    ["alstroWhite", 560, 202, 46, 0.35, -10, 10, 55, 0.4],
    ["alstroWhite", 494, 266, 44, 0.3, 10, 40, 65, 0.44],
    ["alstroWhite", 525, 335, 46, 0.4, -25, 25, 70, 0.46],
    ["alstroWhite", 340, 302, 40, 0.3, -15, 5, 95, 0.66],             // overlaps the big lily
    ["alstroWhite", 452, 382, 36, 0.45, 15, 30, 72, 0.48],
    ["alstroWhite", 398, 422, 38, 0.5, 30, 15, 85, 0.5],
    ["alstroWhite", 466, 452, 36, 0.5, -10, 45, 78, 0.5],
    ["alstroWhite", 418, 218, 32, 0.6, 20, 20, 35, 0.32],
    ["alstroWhite", 186, 268, 26, 0.6, 40, 0, 20, 0.3],
    ["alstroWhite", 78, 302, 22, 0.7, 60, 10, 15, 0.28],
  ];
  // spider mums: [rx, ry, rR, color, squash, z, t]
  const MUMS = [
    [482, 202, 34, [222, 118, 186], 0.8, 45, 0.36],
    [566, 272, 30, [196, 104, 172], 0.85, 50, 0.4],
    [662, 246, 40, [152, 82, 150], 0.8, 22, 0.34],
    [704, 302, 34, [142, 76, 144], 0.85, 24, 0.36],
    [232, 240, 30, [150, 96, 130], 0.85, 10, 0.28],
    [682, 380, 26, [130, 70, 128], 0.85, 18, 0.32],
  ];
  // buds: [base rx, ry, angle deg, L, W (ref px), pinkTip, z, t]
  const BUDS = [
    [300, 240, -92, 82, 26, false, 28, 0.24],
    [276, 200, -128, 56, 22, false, 26, 0.22],
    [341, 168, -90, 38, 14, false, 24, 0.2],
    [322, 175, -105, 30, 12, true, 23, 0.2],
  ];
  // leaves: [base rx, ry, angle deg, L, W (ref px), shade]
  const LEAVES = [
    [330, 250, -40, 70, 18, 0.9], [300, 272, -110, 60, 14, 0.8], [420, 255, -95, 80, 16, 0.85],
    [380, 330, 10, 70, 20, 0.75], [430, 312, 20, 60, 18, 0.8], [470, 420, 60, 90, 22, 0.8],
    [520, 420, 82, 100, 20, 0.7], [565, 440, 18, 120, 22, 0.85], [600, 312, -8, 90, 18, 0.8],
    [180, 400, 120, 80, 18, 0.8], [205, 430, 100, 70, 16, 0.75], [250, 420, 140, 70, 16, 0.7],
    [140, 300, -150, 50, 14, 0.7], [360, 420, 120, 60, 18, 0.75], [650, 335, 18, 70, 14, 0.8],
    [640, 362, 14, 80, 10, 0.7], [470, 250, -60, 60, 14, 0.8], [530, 152, -60, 40, 10, 0.8],
    [400, 470, 100, 70, 16, 0.7], [560, 490, 50, 80, 18, 0.75], [690, 420, 10, 60, 12, 0.7],
  ];

  function build(rng) {
    const R = (a, b) => a + rng() * (b - a);
    const items = [];
    for (const [style, rx, ry, rR0, tilt, rot, spin, z, t] of FLOWERS) {
      const rR = rR0 * (style.startsWith("alstro") ? 1.28 : 1.08);
      items.push(Object.assign(F.bloomParts(rng, F.STYLES[style]), {
        kind: "flower", style, x: X(rx), y: Y(ry), R: S(rR), tilt, rot: rot * D, spin: spin * D, z, t,
      }));
    }
    for (const [rx, ry, rR0, col, sq, z, t] of MUMS) {
      const r = S(rR0 * 1.3);
      items.push({ kind: "mum", x: X(rx), y: Y(ry), R: r, col, sq, rot: R(-0.4, 0.4), z, t, petals: F.mumPetals(rng, r) });
    }
    for (const [rx, ry, ang, L, W, pink, z, t] of BUDS) {
      items.push({
        kind: "bud", x: X(rx), y: Y(ry), ang: ang * D, L: S(L), W: S(W), bend: R(-0.1, 0.1), z, t,
        tip: pink ? F.rgb(232, 170, 190) : F.rgb(214, 226, 150),
      });
    }
    const leaves = LEAVES.map(([rx, ry, ang, L, W, shade]) => ({
      x: X(rx), y: Y(ry), ang: ang * D, L: S(L), W: S(W), shade, bend: R(-0.2, 0.2), t: 0.1 + rng() * 0.12,
    }));
    const back = [];
    for (let i = 0; i < 70; i++) {
      const a = R(0, Math.PI * 2);
      const d = R(30, 260);
      back.push({
        x: X(430 + Math.cos(a) * d), y: Y(370 + Math.sin(a) * d * 0.8), ang: a + R(-0.6, 0.6),
        L: S(R(60, 120)), W: S(R(14, 24)), shade: R(0.45, 0.8), bend: R(-0.25, 0.25), t: R(0.02, 0.15),
      });
    }
    items.sort((a, b) => a.z - b.z);
    return { items, leaves, back };
  }

  function draw(P, S) {
    P.ctx.lineCap = "round";
    P.ctx.lineJoin = "round";
    S.back.forEach((l) => F.leaf(P, l));
    S.leaves.forEach((l) => F.leaf(P, l));
    for (const it of S.items) {
      if (it.kind === "flower") F.bloom(P, it, F.STYLES[it.style]);
      else if (it.kind === "mum") F.mum(P, it);
      else F.bud(P, it);
    }
  }

  BOUQUETS["garden-mix"] = {
    id: "garden-mix",
    name: "Garden Mix",
    blurb: "pink lilies, alstroemeria, spider mums",
    width: 1600,
    height: 1000,
    seed: 11,
    duration: 7.5,
    envelopeAnchor: { x: 900, y: 930, w: 110 },
    build,
    draw,
  };
})();
