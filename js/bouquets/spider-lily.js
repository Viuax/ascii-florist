/*
 * Bouquet: Spider Lily
 * Seven red spider lily heads (Lycoris radiata) on bare stems. Each head is
 * an umbel of florets with narrow recurved tepals and long upcurving stamens.
 * Design space 1000 × 1250.
 */
(function () {
  "use strict";
  const BOUQUETS = (window.BOUQUETS = window.BOUQUETS || {});
  const F = window.Flora;

  const HEADS = [[500, 300], [315, 410], [690, 400], [410, 560], [605, 555], [225, 620], [780, 630]];
  const BIND = { x: 500, y: 1060 };

  function build(rng) {
    const R = (a, b) => a + rng() * (b - a);
    const style = F.STYLES.spiderLily;
    const heads = HEADS.map(([x, y], i) => {
      const n = 5 + (rng() < 0.5 ? 1 : 0);
      const off = R(0, Math.PI * 2);
      const florets = [];
      for (let k = 0; k < n; k++) {
        const a = off + (k / n) * Math.PI * 2;
        const r = R(34, 46);
        const fx = x + Math.cos(a) * r, fy = y + Math.sin(a) * r * 0.7;
        florets.push(Object.assign(F.bloomParts(rng, style), {
          x: fx, y: fy, R: R(84, 98),
          tilt: R(0.75, 1.0), rot: Math.atan2(-(fx - x), y - fy) + R(-0.2, 0.2), spin: R(0, Math.PI * 2),
          depth: Math.sin(a), // florets nearer the viewer (bottom of the ring) drawn last
        }));
      }
      florets.push(Object.assign(F.bloomParts(rng, style), { x, y: y - 10, R: R(80, 92), tilt: R(0.1, 0.3), rot: R(-0.4, 0.4), spin: R(0, Math.PI * 2), depth: 0.2 }));
      florets.sort((a, b) => a.depth - b.depth);
      const t = 0.34 + (0.38 * i) / (HEADS.length - 1);
      florets.forEach((f, j) => (f.t = t + j * 0.012));
      return { x, y, florets };
    });
    const stems = heads.map((h) => {
      const x0 = BIND.x + R(-20, 20);
      return { x0, y0: R(1215, 1235), cx: x0 + (h.x - x0) * 0.25, cy: BIND.y - (BIND.y - h.y) * 0.5, x1: h.x, y1: h.y + 20, w: R(6, 8) };
    });
    return { heads, stems };
  }

  function draw(P, S) {
    const ctx = P.ctx;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const stemColor = F.lin(0, 1230, 0, 300, [[0, F.rgb(52, 88, 40)], [1, F.rgb(96, 142, 66)]]);
    for (const s of S.stems) {
      ctx.beginPath();
      ctx.moveTo(s.x0, s.y0);
      ctx.quadraticCurveTo(s.cx, s.cy, s.x1, s.y1);
      P.stroke(stemColor, [0, 1230, 0, 0, 300, 0.3], s.w);
    }
    for (const h of S.heads) for (const f of h.florets) F.bloom(P, f, F.STYLES.spiderLily);
  }

  BOUQUETS["spider-lily"] = {
    id: "spider-lily",
    name: "Spider Lily",
    blurb: "red spider lilies, long stamens",
    width: 1000,
    height: 1250,
    seed: 909,
    duration: 7.5,
    envelopeAnchor: { x: 540, y: 1000, w: 90 },
    build,
    draw,
  };
})();
