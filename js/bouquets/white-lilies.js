/*
 * Bouquet: White Lilies
 * 19 open lilies, 8 buds, a crown of leaves and an ivory satin ribbon.
 *
 * Everything is drawn in a 1000 × 1250 design space. Time values (0 → 1)
 * decide when each part grows: stems rise first, leaves and buds follow,
 * then the lilies unfurl from the centre of the bouquet outward.
 */
(function () {
  "use strict";
  const BOUQUETS = (window.BOUQUETS = window.BOUQUETS || {});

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

  // ---------- helpers ----------
  const rgb = (r, g, b, k = 1) =>
    `rgb(${Math.round(Math.min(255, r * k))},${Math.round(Math.min(255, g * k))},${Math.round(Math.min(255, b * k))})`;
  const rgbA = (c, k = 1) => rgb(c[0], c[1], c[2], k);
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const lin = (x0, y0, x1, y1, stops) => (ctx) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (const [o, c] of stops) g.addColorStop(o, c);
    return g;
  };
  function path(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
  }
  function line(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  }
  const stemTime = (y) => 0.3 * Math.max(0, Math.min(1, (1220 - y) / 1070));

  // ---------- scene layout (deterministic from the seed) ----------
  function build(rng) {
    const R = (a, b) => a + rng() * (b - a);

    const lilies = LILY_POS.map(([x, y]) => {
      const dx = x - C.x, dyUp = C.y - y;
      const dist = Math.hypot(dx, dyUp);
      const rot = dist < 40 ? R(-0.6, 0.6) : Math.atan2(-dx, dyUp) + R(-0.25, 0.25);
      let tilt = Math.min(1, dist / 380) + R(-0.12, 0.18);
      if (dyUp < 0) tilt *= 0.72;
      return {
        x: x + R(-12, 12),
        y: y + R(-12, 12),
        R: R(122, 142),
        rot,
        tilt: Math.max(0.05, Math.min(1.15, tilt)),
        spin: R(0, Math.PI * 2),
        petalL: Array.from({ length: 6 }, () => R(0.9, 1.05)),
        petalJ: Array.from({ length: 6 }, () => R(-0.12, 0.12)),
        stamenJ: Array.from({ length: 6 }, () => R(-0.15, 0.15)),
        phase: R(0, 6),
        warm: R(0, 1),
        depth: -dist + R(-60, 60),
        key: dist + R(-90, 90),
      };
    });
    // bloom order: centre first, rippling outward
    lilies.slice().sort((a, b) => a.key - b.key)
      .forEach((l, i, arr) => (l.t = 0.3 + (0.42 * i) / (arr.length - 1)));
    // paint order: outer flowers behind, centre in front
    lilies.sort((a, b) => a.depth - b.depth);

    const buds = BUD_POS.map(([x, y]) => ({
      x, y,
      ang: Math.atan2(y - C.y, x - C.x) + R(-0.25, 0.25),
      L: R(115, 145),
      W: R(30, 38),
      bend: R(-0.15, 0.15),
    }));

    const backLeaves = [];
    for (let i = 0; i < 30; i++) {
      const a = -Math.PI - 0.55 + ((Math.PI + 1.1) * (i + R(-0.3, 0.3))) / 29;
      backLeaves.push({
        x: C.x + Math.cos(a) * R(280, 330),
        y: C.y + Math.sin(a) * R(240, 290),
        ang: a + R(-0.35, 0.35),
        L: R(140, 200),
        W: R(24, 34),
        bend: R(-0.2, 0.2),
        shade: R(0.75, 1.1),
      });
    }

    for (let i = 0; i < 26; i++) {
      const a = R(0, Math.PI * 2);
      backLeaves.push({
        x: C.x + R(-140, 140),
        y: C.y + R(-120, 160),
        ang: a,
        L: R(160, 260),
        W: R(26, 38),
        bend: R(-0.25, 0.25),
        shade: R(0.45, 0.75),
      });
    }

    const lowLeaves = [];
    for (let i = 0; i < 8; i++) {
      const side = i % 2 ? 1 : -1;
      const a = R(-0.3, 0.65);
      lowLeaves.push({
        x: BIND.x + side * R(8, 40),
        y: R(840, 955),
        ang: side > 0 ? a : Math.PI - a,
        L: R(120, 180),
        W: R(22, 30),
        bend: R(-0.2, 0.2) * side,
        shade: R(0.8, 1.1),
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

  // ---------- parts ----------
  function leaf(P, l) {
    const ctx = P.ctx;
    const dx = Math.cos(l.ang), dy = Math.sin(l.ang), px = -dy, py = dx;
    const pt = (u, v) => {
      const s = l.L * u, b = l.bend * l.L * u * u;
      const w = l.W * 0.5 * Math.sin(Math.PI * Math.pow(u, 0.6)) * v;
      return { x: l.x + dx * s + px * (b + w), y: l.y + dy * s + py * (b + w) };
    };
    const N = 16, pts = [];
    for (let i = 0; i <= N; i++) pts.push(pt(i / N, -1));
    for (let i = N; i >= 0; i--) pts.push(pt(i / N, 1));
    path(ctx, pts);
    const a = pt(0, 0), b = pt(1, 0), k = l.shade;
    const t0 = stemTime(l.y) + 0.03;
    P.fill(
      lin(a.x, a.y, b.x, b.y, [[0, rgb(38, 72, 30, k)], [0.5, rgb(74, 124, 50, k)], [1, rgb(108, 158, 70, k)]]),
      [a.x, a.y, t0, b.x, b.y, t0 + 0.08]
    );
    P.detail(() => {
      const half = [];
      for (let i = 0; i <= N; i++) half.push(pt(i / N, 0));
      for (let i = N; i >= 0; i--) half.push(pt(i / N, 1));
      path(ctx, half);
      ctx.fillStyle = "rgba(0,0,0,0.25)";
      ctx.fill();
      const rib = [];
      for (let i = 0; i <= N * 0.9; i++) rib.push(pt(i / N, 0));
      line(ctx, rib);
      ctx.strokeStyle = "rgba(175,215,125,0.4)";
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  }

  function bud(P, b) {
    const ctx = P.ctx;
    const dx = Math.cos(b.ang), dy = Math.sin(b.ang), px = -dy, py = dx;
    const pt = (u, v) => {
      const s = b.L * u, bend = b.bend * b.L * u * u;
      const w = ((b.W * 0.5 * Math.pow(u, 0.55) * Math.pow(1 - u, 0.5)) / 0.483) * v;
      return { x: b.x + dx * s + px * (bend + w), y: b.y + dy * s + py * (bend + w) };
    };
    const N = 18, pts = [];
    for (let i = 0; i <= N; i++) pts.push(pt(i / N, -1));
    for (let i = N; i >= 0; i--) pts.push(pt(i / N, 1));
    path(ctx, pts);
    const a = pt(0, 0), tip = pt(1, 0);
    const t0 = stemTime(b.y) + 0.05;
    P.fill(
      lin(a.x, a.y, tip.x, tip.y, [
        [0, rgb(68, 112, 44)], [0.35, rgb(140, 182, 96)], [0.75, rgb(218, 230, 184)], [1, rgb(238, 242, 220)],
      ]),
      [a.x, a.y, t0, tip.x, tip.y, t0 + 0.1]
    );
    P.detail(() => {
      const half = [];
      for (let i = 0; i <= N; i++) half.push(pt(i / N, 0.1));
      for (let i = N; i >= 0; i--) half.push(pt(i / N, 1));
      path(ctx, half);
      ctx.fillStyle = "rgba(0,0,0,0.2)";
      ctx.fill();
      ctx.strokeStyle = "rgba(85,125,55,0.5)";
      ctx.lineWidth = 1.6;
      for (const v of [-0.5, 0.1, 0.6]) {
        const r = [];
        for (let i = 2; i <= N - 1; i++) r.push(pt(i / N, v));
        line(ctx, r);
        ctx.stroke();
      }
    });
  }

  const LIGHT = (() => {
    const v = [-0.35, 0.55, 0.76], m = Math.hypot(...v);
    return v.map((x) => x / m);
  })();

  function lily(P, f) {
    const ctx = P.ctx;
    const Rr = f.R;
    const ct = Math.cos(f.tilt), st = Math.sin(f.tilt);
    const cr = Math.cos(f.rot), sr = Math.sin(f.rot);
    // local flower space (x, y in the petal plane, z toward viewer) → screen
    const T = (x, y, z) => {
      const y1 = y * ct + z * st;
      const z1 = -y * st + z * ct;
      const X = x * cr - y1 * sr;
      const Y = x * sr + y1 * cr;
      return { x: f.x + X, y: f.y - Y, X, Y, z: z1 };
    };
    const white = mix([255, 255, 255], [255, 247, 228], f.warm * 0.7);
    const parts = [];

    // throat — the fused green tube at the heart of the flower
    parts.push({
      depth: -1e9,
      draw() {
        const pts = [];
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2;
          pts.push(T(Math.cos(a) * Rr * 0.2, Math.sin(a) * Rr * 0.2, Rr * 0.06));
        }
        path(ctx, pts);
        const c = T(0, 0, Rr * 0.06);
        P.fill((cx) => {
          const g = cx.createRadialGradient(c.x, c.y, 0, c.x, c.y, Rr * 0.22);
          g.addColorStop(0, rgb(140, 178, 82));
          g.addColorStop(1, rgb(212, 228, 168));
          return g;
        }, f.t);
      },
    });

    // six tepals: three narrower outer sepals, three broader inner petals
    for (let k = 0; k < 6; k++) {
      const inner = k % 2 === 1;
      const th = f.spin + (k * Math.PI) / 3 + f.petalJ[k];
      const len = Rr * (inner ? 0.96 : 1.0) * f.petalL[k];
      const wid = Rr * (inner ? 0.3 : 0.22);
      const c = Math.cos(th), s = Math.sin(th);
      const ph = f.phase + k;
      const P3 = (u, v) => {
        const r = len * u;
        const z = len * (0.85 * u - 0.72 * u * u) - Math.abs(v) * wid * 0.3 * u;
        let w = Math.sin(Math.PI * Math.pow(u, 0.8)) * (0.3 + 0.7 * Math.min(1, u / 0.3));
        if (inner) w *= 1 + 0.07 * Math.sin(u * 22 + ph) * u;
        w *= wid * v;
        return T(r * c - w * s, r * s + w * c, z);
      };
      const N = 20, pts = [];
      for (let i = 0; i <= N; i++) pts.push(P3(i / N, -1));
      for (let i = N; i >= 0; i--) pts.push(P3(i / N, 1));

      // lighting from the surface normal
      const a = P3(0.45, 0), b = P3(0.55, 0), l = P3(0.5, -0.5), r = P3(0.5, 0.5);
      const tx = b.X - a.X, ty = b.Y - a.Y, tz = b.z - a.z;
      const lx = r.X - l.X, ly = r.Y - l.Y, lz = r.z - l.z;
      let nx = ty * lz - tz * ly, ny = tz * lx - tx * lz, nz = tx * ly - ty * lx;
      const nm = Math.hypot(nx, ny, nz) || 1;
      nx /= nm; ny /= nm; nz /= nm;
      const back = nz < 0;
      if (back) { nx = -nx; ny = -ny; nz = -nz; }
      const lam = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
      const br = 0.5 + 0.5 * lam;

      parts.push({
        depth: P3(0.5, 0).z,
        draw() {
          path(ctx, pts);
          const base = P3(0, 0), tip = P3(1, 0);
          const stops = back
            ? [[0, rgb(105, 140, 66, br)], [0.35, rgb(182, 204, 146, br)], [1, rgb(222, 230, 202, br)]]
            : [
                [0, rgb(132, 168, 82, br)],
                [0.18, rgb(204, 220, 158, br)],
                [0.4, rgbA(white, br * 0.96)],
                [0.82, rgbA(white, br)],
                [1, rgbA(white, br * 0.88)],
              ];
          P.fill(lin(base.x, base.y, tip.x, tip.y, stops), [base.x, base.y, f.t, tip.x, tip.y, f.t + 0.17]);
          P.detail(() => {
            path(ctx, pts);
            ctx.strokeStyle = "rgba(0,0,0,0.85)";
            ctx.lineWidth = Rr * 0.06;
            ctx.stroke();
            const rib = [];
            for (let i = 1; i <= 16; i++) rib.push(P3(i / 20, 0));
            line(ctx, rib);
            ctx.strokeStyle = back ? "rgba(80,115,55,0.45)" : "rgba(150,182,108,0.5)";
            ctx.lineWidth = Rr * 0.03;
            ctx.stroke();
          });
        },
      });
    }

    // stamens with rust-coloured anthers, and the pistil
    parts.push({
      depth: T(0, 0, Rr * 0.35).z,
      draw() {
        ctx.lineCap = "round";
        for (let k = 0; k < 6; k++) {
          const a = f.spin + (k * Math.PI) / 3 + Math.PI / 6 + f.stamenJ[k];
          const c = Math.cos(a), s = Math.sin(a);
          const b0 = T(0, 0, Rr * 0.04), m = T(c * Rr * 0.22, s * Rr * 0.22, Rr * 0.4);
          const tip = T(c * Rr * 0.42, s * Rr * 0.42, Rr * 0.6);
          ctx.beginPath();
          ctx.moveTo(b0.x, b0.y);
          ctx.quadraticCurveTo(m.x, m.y, tip.x, tip.y);
          P.stroke(rgb(206, 220, 160), f.t + 0.14, Rr * 0.022);
          const ang = Math.atan2(tip.y - m.y, tip.x - m.x) + Math.PI / 2;
          ctx.beginPath();
          ctx.ellipse(tip.x, tip.y, Rr * 0.08, Rr * 0.032, ang, 0, Math.PI * 2);
          P.fill(rgb(176, 88, 34), f.t + 0.16);
        }
        const c = Math.cos(f.spin), s = Math.sin(f.spin);
        const b0 = T(0, 0, Rr * 0.04), m = T(c * Rr * 0.05, s * Rr * 0.05, Rr * 0.45);
        const tip = T(c * Rr * 0.1, s * Rr * 0.1, Rr * 0.78);
        ctx.beginPath();
        ctx.moveTo(b0.x, b0.y);
        ctx.quadraticCurveTo(m.x, m.y, tip.x, tip.y);
        P.stroke(rgb(190, 210, 140), f.t + 0.15, Rr * 0.03);
        ctx.beginPath();
        ctx.arc(tip.x, tip.y, Rr * 0.045, 0, Math.PI * 2);
        P.fill(rgb(148, 176, 88), f.t + 0.17);
      },
    });

    parts.sort((a, b) => a.depth - b.depth).forEach((p) => p.draw());
  }

  function ribbon(P) {
    const ctx = P.ctx;
    const t = 0.12;
    const satin = (x0, x1) =>
      lin(x0, 0, x1, 0, [
        [0, rgb(140, 130, 110)], [0.25, rgb(228, 220, 198)], [0.5, rgb(250, 246, 232)],
        [0.75, rgb(222, 212, 190)], [1, rgb(132, 122, 104)],
      ]);
    // tails
    path(ctx, [{ x: 488, y: 1004 }, { x: 506, y: 1012 }, { x: 468, y: 1126 }, { x: 458, y: 1110 }, { x: 444, y: 1116 }]);
    P.fill(satin(444, 506), t);
    path(ctx, [{ x: 494, y: 1012 }, { x: 512, y: 1004 }, { x: 562, y: 1118 }, { x: 548, y: 1106 }, { x: 538, y: 1124 }]);
    P.fill(satin(494, 562), t);
    // band
    ctx.beginPath();
    ctx.moveTo(442, 976);
    ctx.quadraticCurveTo(500, 990, 558, 976);
    ctx.lineTo(561, 1030);
    ctx.quadraticCurveTo(500, 1044, 439, 1030);
    ctx.closePath();
    P.fill(satin(439, 561), t);
    // bow loops
    for (const sgn of [-1, 1]) {
      const X = (x) => 500 + sgn * (x - 500);
      ctx.beginPath();
      ctx.moveTo(500, 1002);
      ctx.bezierCurveTo(X(470), 955, X(398), 935, X(388), 972);
      ctx.bezierCurveTo(X(382), 1008, X(455), 1018, 500, 1002);
      ctx.closePath();
      P.fill(sgn < 0 ? satin(388, 500) : satin(500, 612), t);
      P.detail(() => {
        ctx.beginPath();
        ctx.moveTo(X(492), 998);
        ctx.quadraticCurveTo(X(440), 968, X(405), 975);
        ctx.strokeStyle = "rgba(0,0,0,0.22)";
        ctx.lineWidth = 3;
        ctx.stroke();
      });
    }
    // knot
    ctx.beginPath();
    ctx.ellipse(500, 1003, 16, 14, 0, 0, Math.PI * 2);
    P.fill(satin(484, 516), t);
  }

  function draw(P, S) {
    const ctx = P.ctx;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    S.backLeaves.forEach((l) => leaf(P, l));

    const stemColor = lin(0, 1220, 0, 150, [[0, rgb(48, 82, 36)], [1, rgb(84, 130, 58)]]);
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
      P.fill(rgb(165, 198, 118), 0.01);
    }

    S.lowLeaves.forEach((l) => leaf(P, l));
    S.buds.forEach((b) => bud(P, b));
    S.lilies.forEach((f) => lily(P, f));
    ribbon(P);
  }

  BOUQUETS["white-lilies"] = {
    id: "white-lilies",
    name: "White Lilies",
    blurb: "19 open lilies, 8 buds, ivory ribbon",
    width: 1000,
    height: 1250,
    seed: 20261201,
    duration: 7.5,
    build,
    draw,
  };
})();
