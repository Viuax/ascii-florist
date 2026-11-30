/*
 * Bouquet: White Lilies
 * 19 open lilies, 8 buds, a crown of leaves and an ivory satin ribbon.
 * Design space 1000 × 1250. Stems rise first, leaves and buds follow,
 * then the lilies unfurl from the centre of the bouquet outward.
 */
(function () {
  "use strict";
  const BOUQUETS = (window.BOUQUETS = window.BOUQUETS || {});
  const F = window.Flora;

  const C = { x: 500, y: 470 }; // centre of the flower dome
  const BIND = { x: 500, y: 1000 }; // where the stems are tied

  const LILY_POS = [
    [500, 190], [335, 235], [665, 235],
    [205, 370], [395, 335], [605, 330], [795, 370],
    [140, 530], [315, 490], [500, 460], [690, 490], [865, 530],
    [230, 670], [405, 640], [595, 640], [770, 670],
    [330, 790], [500, 790], [670, 790],
  ];
  const BUD_POS = [
    [100, 330], [900, 330], [430, 150], [580, 140],
    [70, 690], [930, 700], [250, 190], [760, 185],
  ];
  const stemTime = (y) => 0.3 * Math.max(0, Math.min(1, (1220 - y) / 1070));

  function build(rng) {
    const R = (a, b) => a + rng() * (b - a);
    const style = F.STYLES.lilyWhite;

    const lilies = LILY_POS.map(([x, y]) => {
      const dx = x - C.x, dyUp = C.y - y;
      const dist = Math.hypot(dx, dyUp);
      const rot = dist < 40 ? R(-0.6, 0.6) : Math.atan2(-dx, dyUp) + R(-0.25, 0.25);
      let tilt = Math.min(1, dist / 380) + R(-0.12, 0.18);
      if (dyUp < 0) tilt *= 0.72;
      return Object.assign(F.bloomParts(rng, style), {
        x: x + R(-12, 12),
        y: y + R(-12, 12),
        R: R(122, 142),
        rot,
        tilt: Math.max(0.05, Math.min(1.15, tilt)),
        spin: R(0, Math.PI * 2),
        depth: -dist + R(-60, 60),
        key: dist + R(-90, 90),
      });
    });
    // bloom order: centre first, rippling outward
    lilies.slice().sort((a, b) => a.key - b.key)
      .forEach((l, i, arr) => (l.t = 0.3 + (0.42 * i) / (arr.length - 1)));
    // paint order: outer flowers behind, centre in front
    lilies.sort((a, b) => a.depth - b.depth);

    const buds = BUD_POS.map(([x, y]) => ({
      x, y,
      ang: Math.atan2(y - C.y, x - C.x) + R(-0.25, 0.25),
      L: R(115, 145), W: R(30, 38), bend: R(-0.15, 0.15),
      t: stemTime(y) + 0.05,
    }));

    const backLeaves = [];
    for (let i = 0; i < 30; i++) {
      const a = -Math.PI - 0.55 + ((Math.PI + 1.1) * (i + R(-0.3, 0.3))) / 29;
      const y = C.y + Math.sin(a) * R(240, 290);
      backLeaves.push({
        x: C.x + Math.cos(a) * R(280, 330), y,
        ang: a + R(-0.35, 0.35), L: R(140, 200), W: R(24, 34), bend: R(-0.2, 0.2), shade: R(0.75, 1.1),
        t: stemTime(y) + 0.03,
      });
    }
    for (let i = 0; i < 26; i++) {
      const y = C.y + R(-120, 160);
      backLeaves.push({
        x: C.x + R(-140, 140), y,
        ang: R(0, Math.PI * 2), L: R(160, 260), W: R(26, 38), bend: R(-0.25, 0.25), shade: R(0.45, 0.75),
        t: stemTime(y) + 0.03,
      });
    }

    const lowLeaves = [];
    for (let i = 0; i < 8; i++) {
      const side = i % 2 ? 1 : -1;
      const a = R(-0.3, 0.65);
      const y = R(840, 955);
      lowLeaves.push({
        x: BIND.x + side * R(8, 40), y,
        ang: side > 0 ? a : Math.PI - a, L: R(120, 180), W: R(22, 30), bend: R(-0.2, 0.2) * side, shade: R(0.8, 1.1),
        t: stemTime(y) + 0.03,
      });
    }

    const stems = [];
    const stemTo = (x, y) => {
      const x0 = BIND.x + R(-22, 22), y0 = BIND.y + 10;
      stems.push({ x0, y0, cx: x0 + (x - x0) * 0.2, cy: y0 - (y0 - y) * 0.62, x1: x, y1: y, w: R(7, 10) });
    };
    lilies.forEach((l) => stemTo(l.x, l.y));
    buds.forEach((b) => stemTo(b.x, b.y));

    const lowStems = [];
    for (let i = 0; i < 14; i++) {
      const off = -70 + (140 * i) / 13 + R(-6, 6);
      lowStems.push({ x0: BIND.x + off * 0.25, y0: BIND.y - 15, x1: BIND.x + off, y1: R(1200, 1225), w: R(8, 11) });
    }

    return { lilies, buds, backLeaves, lowLeaves, stems, lowStems };
  }

  function draw(P, S) {
    const ctx = P.ctx;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    S.backLeaves.forEach((l) => F.leaf(P, l));

    const stemColor = F.lin(0, 1220, 0, 150, [[0, F.rgb(48, 82, 36)], [1, F.rgb(84, 130, 58)]]);
    for (const s of S.stems) {
      ctx.beginPath();
      ctx.moveTo(s.x0, s.y0);
      ctx.quadraticCurveTo(s.cx, s.cy, s.x1, s.y1);
      P.stroke(stemColor, [0, 1220, 0, 0, 150, 0.3], s.w);
    }
    for (const s of S.lowStems) {
      ctx.beginPath();
      ctx.moveTo(s.x0, s.y0);
      ctx.lineTo(s.x1, s.y1);
      P.stroke(stemColor, [0, 1220, 0, 0, 150, 0.3], s.w);
      ctx.beginPath();
      ctx.ellipse(s.x1, s.y1, s.w * 0.55, s.w * 0.28, 0, 0, Math.PI * 2);
      P.fill(F.rgb(165, 198, 118), 0.01);
    }

    S.lowLeaves.forEach((l) => F.leaf(P, l));
    S.buds.forEach((b) => F.bud(P, b));
    S.lilies.forEach((f) => F.bloom(P, f, F.STYLES.lilyWhite));
    F.ribbon(P, { x: BIND.x, y: BIND.y + 3, t: 0.12 });
  }

  BOUQUETS["white-lilies"] = {
    id: "white-lilies",
    name: "White Lilies",
    blurb: "19 white lilies, buds, ivory ribbon",
    width: 1000,
    height: 1250,
    seed: 20261201,
    duration: 7.5,
    envelopeAnchor: { x: 545, y: 1040, w: 90 },
    build,
    draw,
  };
})();
