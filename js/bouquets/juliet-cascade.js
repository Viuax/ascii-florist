/*
 * Bouquet: Moonlit Lily Crescent
 * Seven giant white lilies in the shape of a crescent moon, made for the
 * starry painting behind them: the largest at the heart, smaller ones and
 * closed buds toward the two tips. Silver grass curls through the hollow of the
 * moon like one of the painting's swirls, set with small gold stars. Star
 * jasmine trails from the tie, bound in gold silk.
 *
 * Each lily is modelled in 3D (six petals that flare and roll back) and lit
 * from the upper left, so every one can face its own way.
 * Its id stays "juliet-cascade", the bouquet it replaced, so sent links work.
 * Shown over the owner's painting with drifting white dots and two blue
 * morphos (see painting / motes / critters below, read by js/alive.js).
 */
(function () {
  "use strict";
  const BOUQUETS = (window.BOUQUETS = window.BOUQUETS || {});
  const TAU = Math.PI * 2, D = Math.PI / 180;

  // ------------------------------------------------------------ helpers --
  function rng(seed) {
    let a = seed | 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const css = (c, a) => `rgba(${clamp(Math.round(c[0]), 0, 255)},${clamp(Math.round(c[1]), 0, 255)},${clamp(Math.round(c[2]), 0, 255)},${a == null ? 1 : a})`;
  const k3 = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  // gradients for P.fill, made in the coordinates in force when filling
  const radial = (x, y, r0, r1, stops, fx, fy) => (c) => {
    const g = c.createRadialGradient(fx == null ? x : fx, fy == null ? y : fy, r0, x, y, r1);
    for (const s of stops) g.addColorStop(s[0], css(s[1], s[2]));
    return g;
  };
  const linear = (x0, y0, x1, y1, stops) => (c) => {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    for (const s of stops) g.addColorStop(s[0], css(s[1], s[2]));
    return g;
  };
  // a smooth closed outline through pts
  function blob(c, pts) {
    const n = pts.length;
    const m = (i) => [(pts[i % n][0] + pts[(i + 1) % n][0]) / 2, (pts[i % n][1] + pts[(i + 1) % n][1]) / 2];
    const s = m(n - 1);
    c.beginPath();
    c.moveTo(s[0], s[1]);
    for (let i = 0; i < n; i++) {
      const q = m(i);
      c.quadraticCurveTo(pts[i][0], pts[i][1], q[0], q[1]);
    }
    c.closePath();
  }
  // a smooth open curve through pts
  function curve(c, pts) {
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) {
      c.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
    }
    const l = pts[pts.length - 1];
    c.lineTo(l[0], l[1]);
  }
  // points along a Catmull-Rom spline through pts, with tangents
  function spline(pts, n) {
    const out = [];
    const P = (i) => pts[clamp(i, 0, pts.length - 1)];
    const segs = pts.length - 1;
    for (let k = 0; k <= n; k++) {
      const u = (k / n) * segs, i = Math.min(segs - 1, Math.floor(u)), t = u - i;
      const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
      const t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      const df = (a, b, c, d) => 0.5 * (-a + c + 2 * (2 * a - 5 * b + 4 * c - d) * t + 3 * (-a + 3 * b - 3 * c + d) * t2);
      const x = f(p0[0], p1[0], p2[0], p3[0]), y = f(p0[1], p1[1], p2[1], p3[1]);
      let tx = df(p0[0], p1[0], p2[0], p3[0]), ty = df(p0[1], p1[1], p2[1], p3[1]);
      const m = Math.hypot(tx, ty) || 1;
      out.push({ x, y, tx: tx / m, ty: ty / m, u: k / n });
    }
    return out;
  }
  // Each flower is its own swaying group for js/alive.js (mode: how its
  // threads run: 0 fan out, 1 swirl round like rose petals, 2 scatter).
  function asFlower(P, mode, fn) {
    if (P.part === "flower") return fn();
    const part = P.part, fid = P.fid, fmode = P.fmode;
    P.part = "flower";
    P.fid = P.nextId = (P.nextId || 0) + 1;
    P.fmode = mode;
    try {
      fn();
    } finally {
      P.part = part;
      P.fid = fid;
      P.fmode = fmode;
    }
  }
  // a soft light over what's already painted in this area (colour pass only)
  function light(P, x, y, r, col, a) {
    P.detail(() => {
      const c = P.ctx;
      c.globalCompositeOperation = "source-atop";
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, css(col, a));
      g.addColorStop(1, css(col, 0));
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    });
  }
  // a stroke in the colour pass only (fine details)
  function line(P, w, col, a) {
    P.detail(() => {
      P.ctx.lineWidth = w;
      P.ctx.strokeStyle = css(col, a);
      P.ctx.stroke();
    });
  }
  const openArc = (c, pts) => {
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  };

  // --------------------------------------------------------------- lily --
  // Flower space: the axis is z (toward the viewer), one unit is a petal's
  // length. A petal is a grid of points: u runs base to tip, v edge to edge.
  const NU = 24, NV = 12;
  const SUN = (() => {
    const v = [-0.4, -0.52, 0.76], l = Math.hypot(...v);
    return v.map((n) => n / l);
  })();
  // turn a flower-space point so the axis leans by f.tilt toward f.dir on screen
  function turner(f) {
    const ct = Math.cos(f.tilt), st = Math.sin(f.tilt), cd = Math.cos(f.dir), sd = Math.sin(f.dir);
    return ([x, y, z]) => {
      const a = x * cd + y * sd, b = -x * sd + y * cd; // a: along the lean
      const a2 = a * ct + z * st, z2 = -a * st + z * ct;
      const k = f.R / (1 - z2 * 0.16); // a little perspective
      return [f.x + (a2 * cd - b * sd) * k, f.y + (a2 * sd + b * cd) * k, z2];
    };
  }
  function petal(f, turn, r, az, inner) {
    const er = [Math.cos(az), Math.sin(az)], et = [-er[1], er[0]];
    const W = (inner ? 0.35 : 0.225) * (0.94 + r() * 0.12), len = (inner ? 1 : 1.03) * (0.95 + r() * 0.1);
    const curl = (inner ? 1.1 : 1.26) + r() * 0.24, ph = r() * TAU, ph2 = r() * TAU, twist = (r() - 0.5) * 0.22;
    const geo = { az, inner, W, len, curl, ph, ph2, twist }; // js/live-bouquet.js bends the same petal
    const pts = [];
    let rho = 0.05, z = -0.42;
    for (let i = 0; i <= NU; i++) {
      const u = i / NU;
      // the petal's angle from the axis: up the trumpet, out, then rolled back
      const th = (0.2 + 1.5 * Math.pow(u, 0.8) * curl) * f.open;
      if (i) {
        rho += (Math.sin(th) * 1.22 * len) / NU;
        z += (Math.cos(th) * 1.22 * len) / NU;
      }
      const w = W * Math.pow(Math.sin(Math.PI * Math.pow(0.05 + u * 0.95, 0.82)), 0.78) * (0.55 + 0.45 * f.open);
      const row = [];
      for (let j = 0; j <= NV; j++) {
        const v = (j / NV) * 2 - 1, av = Math.abs(v);
        const ruffle = (inner ? 0.075 : 0.035) * av * av * Math.sin(u * 13 + ph + v * 1.2) * Math.sin(Math.PI * u) + (inner ? 0.03 : 0.012) * av ** 4 * Math.sin(u * 31 + ph2 + v * 3) * Math.sin(Math.PI * u);
        const lift = 0.3 * w * v * v * (1 - 1.7 * u) + ruffle - 0.018 * Math.exp(-v * v * 30) * Math.sin(Math.PI * u) + twist * v * w * u;
        const edge = 1 + (inner ? 0.05 : 0.02) * Math.sin(u * 17 + (v > 0 ? ph : ph2)) * av;
        const pr = rho - Math.cos(th) * lift, pz = z + Math.sin(th) * lift, pt = v * w * edge;
        row.push(turn([er[0] * pr + et[0] * pt, er[1] * pr + et[1] * pt, pz]));
      }
      pts.push(row);
    }
    // the way every cell of the grid faces, smoothed over its neighbours
    const raw = [];
    for (let i = 0; i < NU; i++) {
      for (let j = 0; j < NV; j++) {
        const a = pts[i][j], b = pts[i + 1][j], c = pts[i + 1][j + 1], d = pts[i][j + 1];
        const p = [(c[0] - a[0]) / f.R, (c[1] - a[1]) / f.R, c[2] - a[2]], q = [(d[0] - b[0]) / f.R, (d[1] - b[1]) / f.R, d[2] - b[2]];
        const n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], l = Math.hypot(...n) || 1;
        raw.push([n[0] / l, n[1] / l, n[2] / l, l]);
      }
    }
    const cells = [];
    let depth = 0, facing = 0;
    for (let i = 0; i < NU; i++) {
      for (let j = 0; j < NV; j++) {
        const a = pts[i][j], b = pts[i + 1][j], c = pts[i + 1][j + 1], d = pts[i][j + 1];
        const own = raw[i * NV + j], front = own[2] > 0, n = [0, 0, 0];
        for (let di = -2; di <= 2; di++) {
          for (let dj = -2; dj <= 2; dj++) {
            const m = raw[clamp(i + di, 0, NU - 1) * NV + clamp(j + dj, 0, NV - 1)];
            for (let k = 0; k < 3; k++) n[k] += m[k];
          }
        }
        const l = (Math.hypot(...n) || 1) * (front ? 1 : -1);
        const zz = (a[2] + b[2] + c[2] + d[2]) / 4, u = (i + 0.5) / NU, v = ((j + 0.5) / NV) * 2 - 1;
        depth += zz;
        facing += own[2] * own[3];
        cells.push({ q: front ? [a, b, c, d] : [d, c, b, a], z: zz, col: petalColour(n.map((k) => k / l), u, v, front, inner) });
      }
    }
    cells.sort((m, n) => m.z - n.z);
    const edges = [pts.map((row) => row[0]), pts.map((row) => row[NV])];
    const rib = pts.slice(2, NU - 1).map((row) => row[NV / 2]);
    const veins = [2, 4, 8, 10].map((j) => pts.slice(3, NU - 2).map((row) => row[j]));
    const dots = [];
    if (inner) {
      for (let k = 0; k < 16; k++) {
        const i = 4 + Math.floor(r() * 8), j = 3 + Math.floor(r() * 5);
        dots.push(pts[i][j].slice(0, 2));
      }
    }
    return { geo, cells, edges, rib, veins, dots, inside: facing > 0, depth: depth / cells.length + (inner ? 0.12 : 0) };
  }
  // moonlit white: blue in the shade, warm in the light, green in the throat
  const WHITE = { shade: [150, 162, 194], mid: [216, 222, 234], light: [238, 241, 245], hi: [255, 254, 248] };
  function petalColour(n, u, v, front, inner) {
    const d = clamp(n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2], 0, 1);
    const k = clamp((d - 0.06) / 0.94, 0, 1) * (front ? 1 : 0.86);
    let c = k < 0.45 ? mix(WHITE.shade, WHITE.mid, k / 0.45) : k < 0.8 ? mix(WHITE.mid, WHITE.light, (k - 0.45) / 0.35) : mix(WHITE.light, WHITE.hi, (k - 0.8) / 0.2);
    // deep in the trumpet: darker, then a glow of green
    if (front) {
      const throat = clamp(1 - u / 0.34, 0, 1);
      c = mix(c, [112, 146, 62], throat * 0.85);
      c = k3(c, 1 - 0.3 * throat * throat);
      c = mix(c, [186, 206, 128], Math.exp(-v * v * 40) * clamp(1 - u / 0.75, 0, 1) * 0.55);
    } else c = mix(c, [168, 190, 130], Math.exp(-v * v * 14) * (inner ? 0.3 : 0.45) * (1 - u * 0.6));
    return c;
  }
  // everything a lily needs, worked out once
  function lilyParts(f, seed) {
    const r = rng(seed), turn = turner(f), petals = [];
    for (let i = 0; i < 6; i++) petals.push(petal(f, turn, r, f.spin + (i * TAU) / 6 + (r() - 0.5) * 0.12, i % 2 === 1));
    petals.sort((a, b) => a.depth - b.depth);
    // six stamens and the pistil, arching out of the throat
    const stamens = [], bases = [];
    const reach = 0.35 + 0.65 * f.open;
    for (let i = 0; i < 6; i++) {
      const az = f.spin + ((i + 0.5) * TAU) / 6 + (r() - 0.5) * 0.25, out = (0.34 + r() * 0.08) * reach, up = 0.42 + r() * 0.1;
      const at = (u) => turn([Math.cos(az) * (0.04 + out * Math.pow(u, 1.5)), Math.sin(az) * (0.04 + out * Math.pow(u, 1.5)), -0.36 + (up + 0.36) * u]);
      const path = [];
      for (let k = 0; k <= 8; k++) path.push(at(k / 8));
      const e = path[8], t = az + Math.PI / 2 + (r() - 0.5) * 0.9;
      const tip = [Math.cos(az) * (0.04 + out), Math.sin(az) * (0.04 + out), up];
      const h = turn([tip[0] + Math.cos(t) * 0.1, tip[1] + Math.sin(t) * 0.1, tip[2] + 0.03]);
      bases.push({ az, out, up, t });
      stamens.push({ path, x: e[0], y: e[1], a: Math.atan2(h[1] - e[1], h[0] - e[0]), L: Math.max(0.055 * f.R, Math.hypot(h[0] - e[0], h[1] - e[1])), z: e[2] });
    }
    stamens.sort((a, b) => a.z - b.z);
    const pa = f.spin + r() * TAU, pistil = [];
    for (let k = 0; k <= 8; k++) {
      const u = k / 8;
      pistil.push(turn([Math.cos(pa) * 0.13 * u * u, Math.sin(pa) * 0.13 * u * u, -0.36 + 0.96 * u]));
    }
    return { petals, stamens, pistil, stem3: { stamens: bases, pa } };
  }
  function quads(c, cells) {
    c.beginPath();
    for (const { q } of cells) {
      c.moveTo(q[0][0], q[0][1]);
      for (let i = 1; i < 4; i++) c.lineTo(q[i][0], q[i][1]);
      c.closePath();
    }
  }
  function drawPetal(P, f, p, t) {
    const c = P.ctx;
    // a soft shadow on whatever lies behind this petal
    P.detail(() => {
      const s = c.getTransform().a;
      c.globalCompositeOperation = "source-atop";
      c.shadowColor = "rgba(8,16,48,0.62)";
      c.shadowBlur = f.R * 0.11 * s;
      c.shadowOffsetX = f.R * 0.025 * s;
      c.shadowOffsetY = f.R * 0.045 * s;
      quads(c, p.cells);
      c.fillStyle = "#8090b0";
      c.fill();
    });
    quads(c, p.cells);
    P.fill("rgb(200,208,222)", t);
    P.detail(() => {
      c.lineWidth = 0.9;
      for (const cell of p.cells) {
        const q = cell.q;
        c.beginPath();
        c.moveTo(q[0][0], q[0][1]);
        for (let i = 1; i < 4; i++) c.lineTo(q[i][0], q[i][1]);
        c.closePath();
        c.fillStyle = c.strokeStyle = css(cell.col);
        c.fill();
        c.stroke();
      }
      // fine veins running to the tip
      c.lineWidth = f.R * 0.009;
      c.strokeStyle = "rgba(120,138,182,0.34)";
      for (const v of p.veins) {
        openArc(c, v);
        c.stroke();
      }
      if (p.inside) {
        c.lineWidth = f.R * 0.012;
        c.strokeStyle = "rgba(96,122,120,0.42)";
        openArc(c, p.rib);
        c.stroke();
        c.fillStyle = "rgba(150,170,120,0.6)";
        for (const [x, y] of p.dots) {
          c.beginPath();
          c.arc(x, y, f.R * 0.009, 0, TAU);
          c.fill();
        }
      }
      // the thin edge catches the light
      c.lineWidth = f.R * 0.011;
      c.strokeStyle = "rgba(255,255,255,0.75)";
      for (const e of p.edges) {
        openArc(c, e);
        c.stroke();
      }
    });
  }
  function lily(P, f) {
    const c = P.ctx, R = f.R, t = f.t;
    for (const p of f.petals) if (p.inside) drawPetal(P, f, p, t);
    for (const s of f.stamens) {
      openArc(c, s.path);
      P.stroke("rgb(196,214,150)", t + 0.05, R * 0.026);
    }
    openArc(c, f.pistil);
    P.stroke("rgb(206,222,160)", t + 0.05, R * 0.04);
    const e = f.pistil[8];
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.arc(e[0] + Math.cos((i * TAU) / 3 + f.spin) * R * 0.026, e[1] + Math.sin((i * TAU) / 3 + f.spin) * R * 0.026, R * 0.03, 0, TAU);
      P.fill("rgb(150,172,92)", t + 0.06);
    }
    // anthers, heavy with amber pollen
    for (const s of f.stamens) {
      c.save();
      c.translate(s.x, s.y);
      c.rotate(s.a);
      c.beginPath();
      c.ellipse(0, 0, s.L, R * 0.034, 0, 0, TAU);
      P.fill(linear(0, -R * 0.034, 0, R * 0.034, [[0, [255, 186, 74]], [0.45, [222, 118, 28]], [1, [112, 44, 12]]]), t + 0.06);
      c.restore();
    }
    // petals seen from outside stand in front of the stamens
    for (const p of f.petals) if (!p.inside) drawPetal(P, f, p, t + 0.02);
  }

  // a closed bud on its stalk: long, ribbed, green at the base
  function bud(P, f) {
    const c = P.ctx, L = f.L, W = L * 0.17;
    c.save();
    c.translate(f.x, f.y);
    c.rotate(f.a);
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(L * 0.1, -W * 0.9, L * 0.5, -W * 1.35, L * 0.8, -W * 0.85);
    c.quadraticCurveTo(L * 0.96, -W * 0.5, L, 0);
    c.quadraticCurveTo(L * 0.96, W * 0.5, L * 0.8, W * 0.85);
    c.bezierCurveTo(L * 0.5, W * 1.35, L * 0.1, W * 0.9, 0, 0);
    c.closePath();
    P.fill(linear(0, 0, L, 0, [[0, [104, 140, 70]], [0.35, [176, 200, 138]], [0.75, [232, 238, 216]], [1, [206, 220, 170]]]), f.t);
    P.detail(() => {
      c.clip();
      // light one long side, shade the other, whichever way the bud points
      const up = Math.sin(f.a - 0.9) < 0 && Math.cos(f.a) < 0 ? 1 : -1;
      c.fillStyle = linear(0, W * 1.2 * up, 0, -W * 1.2 * up, [[0, [255, 255, 250], 0.6], [0.45, [255, 255, 250], 0], [0.55, [40, 62, 96], 0], [1, [40, 62, 96], 0.7]])(c);
      c.fillRect(0, -W * 2, L, W * 4);
      c.lineWidth = L * 0.016;
      c.strokeStyle = "rgba(82,112,72,0.75)";
      for (const k of [-0.5, 0.42]) {
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(L * 0.5, W * 1.7 * k, L * 0.98, 0);
        c.stroke();
      }
    });
    c.restore();
  }

  // ------------------------------------------------------------ foliage --
  // a long lily leaf, folded along its middle and arching to one side
  function leaf(P, f) {
    const c = P.ctx, L = f.L, W = f.W, b = f.bend * L;
    const T = f.silver ? [[158, 184, 186], [104, 138, 146], [56, 84, 98]] : [[112, 160, 96], [58, 108, 66], [24, 58, 44]];
    c.save();
    c.translate(f.x, f.y);
    c.rotate(f.a);
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(L * 0.25, -W, L * 0.65, -W + b * 0.6, L, b);
    c.bezierCurveTo(L * 0.62, W + b * 0.6, L * 0.25, W, 0, 0);
    c.closePath();
    P.fill(linear(0, 0, L, 0, [[0, T[2]], [0.4, T[1]], [1, mix(T[1], T[0], 0.5)]]), f.t);
    P.detail(() => {
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(L * 0.25, -W, L * 0.65, -W + b * 0.6, L, b);
      c.quadraticCurveTo(L * 0.5, b * 0.25, 0, 0);
      c.fillStyle = css(T[0], 0.62);
      c.fill();
      c.lineWidth = Math.max(1, W * 0.09);
      c.strokeStyle = css(mix(T[0], [240, 250, 220], 0.4), 0.8);
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(L * 0.5, b * 0.25, L, b);
      c.stroke();
    });
    c.restore();
  }
  function stem(P, f) {
    curve(P.ctx, f.pts);
    P.stroke("rgb(66,108,62)", f.t, f.w);
    line(P, f.w * 0.3, [150, 184, 116], 0.7);
  }
  // silver grass, thin and tapering, with gold stars along it
  function grass(P, f) {
    const c = P.ctx, path = spline(f.pts, 160);
    for (let i = 1; i < path.length; i++) {
      const u = path[i].u;
      c.beginPath();
      c.moveTo(path[i - 1].x, path[i - 1].y);
      c.lineTo(path[i].x, path[i].y);
      P.stroke(css(mix([112, 150, 140], [226, 238, 226], u)), f.t + 0.2 * u, f.w * (1 - 0.6 * u));
    }
    for (const s of f.stars) {
      const p = path[Math.round(s.u * (path.length - 1))];
      star(P, p.x, p.y, s.s, s.a, f.t + 0.22, true);
    }
  }
  // a small five-petalled star: white jasmine, or gold
  function star(P, x, y, s, a, t, gold) {
    const c = P.ctx;
    c.save();
    c.translate(x, y);
    c.rotate(a);
    for (let i = 0; i < 5; i++) {
      c.rotate(TAU / 5);
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(s * 0.42, -s * 0.3, s * 0.3, -s * 0.8, 0, -s);
      c.bezierCurveTo(-s * 0.3, -s * 0.8, -s * 0.42, -s * 0.3, 0, 0);
      P.fill(linear(0, 0, 0, -s, gold ? [[0, [226, 150, 40]], [1, [255, 226, 120]]] : [[0, [176, 194, 190]], [0.5, [240, 244, 246]], [1, [255, 255, 255]]]), t);
    }
    c.beginPath();
    c.arc(0, 0, s * 0.2, 0, TAU);
    P.fill(gold ? "rgb(255,246,200)" : "rgb(244,206,96)", t + 0.02);
    c.restore();
  }
  // a trail of star jasmine: vine, small leaves, blossoms getting smaller
  function jasmine(P, f) {
    const c = P.ctx, r = rng(f.seed), path = spline(f.pts, 60);
    openArc(c, path.map((p) => [p.x, p.y]));
    P.stroke("rgb(84,124,72)", f.t, 2.6);
    for (let i = 0; i < f.n; i++) {
      const u = 0.06 + (0.94 * i) / (f.n - 1), p = path[Math.min(path.length - 1, Math.round(u * (path.length - 1)))], side = i % 2 ? 1 : -1;
      const s = f.s * (1 - 0.5 * u), nx = -p.ty * side, ny = p.tx * side;
      leaf(P, { x: p.x, y: p.y, a: Math.atan2(ny + p.ty * 0.8, nx + p.tx * 0.8), L: s * 2, W: s * 0.55, bend: 0.1 * side, t: f.t + 0.02 });
      star(P, p.x - nx * s * 0.75, p.y - ny * s * 0.75, s, r() * TAU, f.t + 0.05, false);
    }
  }

  // --------------------------------------------------------------- gold --
  // the silk wound round the stems
  function wrap(P, f) {
    const c = P.ctx;
    for (let i = 0; i < 4; i++) {
      const y = f.y + i * 17, w = f.w * (1 - i * 0.045);
      c.beginPath();
      c.moveTo(f.x - w, y - 4);
      c.quadraticCurveTo(f.x, y + 9, f.x + w, y - 10);
      c.lineTo(f.x + w, y + 11);
      c.quadraticCurveTo(f.x, y + 30, f.x - w, y + 16);
      c.closePath();
      P.fill(linear(f.x - w, 0, f.x + w, 0, [[0, GOLD.lo], [0.28, GOLD.hi], [0.55, GOLD.base], [0.78, GOLD.back], [1, GOLD.lo]]), f.t);
      line(P, 1.4, [96, 58, 18], 0.7);
    }
  }
  // A satin ribbon along a curve, twisting as it falls: it narrows as it
  // turns edge-on and its sheen follows the twist.
  const GOLD = { base: [222, 172, 74], hi: [255, 236, 170], lo: [128, 84, 30], back: [186, 134, 52] };
  function ribbon(P, f) {
    const c = P.ctx, N = f.n || 60, path = spline(f.pts, N), CH = GOLD;
    let prev = null;
    for (const p of path) {
      const th = f.ph + f.turns * TAU * p.u + 0.35 * Math.sin(p.u * 7 + f.ph);
      const cw = Math.cos(th), hw = (f.w / 2) * Math.max(0.16, Math.abs(cw)) * (f.taper ? 1 - 0.25 * p.u : 1) * (f.point ? Math.min(1, (1 - p.u) / 0.14 + 0.04) : 1);
      const nx = -p.ty, ny = p.tx;
      const cur = { l: [p.x + nx * hw, p.y + ny * hw], r: [p.x - nx * hw, p.y - ny * hw], th, cw };
      if (prev) {
        // sheen: brightest when the face turns toward the light
        const shine = 0.5 + 0.5 * Math.sin(th + 0.9);
        const face = cw >= 0 ? CH.base : CH.back;
        const col = shine > 0.5 ? mix(face, CH.hi, (shine - 0.5) * 1.6) : mix(CH.lo, face, shine * 2);
        c.beginPath();
        c.moveTo(prev.l[0], prev.l[1]);
        c.lineTo(cur.l[0], cur.l[1]);
        c.lineTo(cur.r[0], cur.r[1]);
        c.lineTo(prev.r[0], prev.r[1]);
        c.closePath();
        P.fill(css(col), f.t);
        P.stroke(css(col), f.t, 0.8);
      }
      prev = cur;
    }
    // a thin bright edge down one side
    P.detail(() => {
      c.lineWidth = 1;
      c.strokeStyle = css(CH.hi, 0.5);
      c.beginPath();
      path.forEach((p, i) => {
        const th = f.ph + f.turns * TAU * p.u + 0.35 * Math.sin(p.u * 7 + f.ph);
        const hw = (f.w / 2) * Math.max(0.16, Math.abs(Math.cos(th))) * (f.taper ? 1 - 0.25 * p.u : 1) * (f.point ? Math.min(1, (1 - p.u) / 0.14 + 0.04) : 1);
        const x = p.x - p.ty * hw * 0.92, y = p.y + p.tx * hw * 0.92;
        if (i) c.lineTo(x, y);
        else c.moveTo(x, y);
      });
      c.stroke();
    });
  }

  // ------------------------------------------------------------- layout --
  // the moon, back to front: [x, y, R, tilt, leans toward, spin, open, t]
  const LILIES = [
    [520, 140, 172, 60, -58, 10, 0.88, 0.66],
    [752, 706, 186, 56, 4, 40, 0.92, 0.62],
    [338, 262, 222, 42, -132, 25, 0.96, 0.58],
    [196, 716, 196, 58, 158, 0, 0.94, 0.56],
    [232, 470, 244, 34, 192, 50, 1, 0.52],
    [634, 734, 230, 36, 40, 15, 1, 0.48],
    [408, 618, 296, 16, 120, 34, 1.03, 0.42],
  ];
  // [x, y, angle, length, stalk from]: buds at the moon's tips and along its outer edge
  const BUDS = [
    [672, 118, -22, 112, 540, 170], [628, 82, -54, 92, 540, 170], [690, 176, 8, 86, 540, 170],
    [812, 590, -58, 100, 750, 700],
    [120, 232, -138, 108, 300, 330], [92, 330, -160, 80, 240, 420],
  ];
  const TIE = { x: 470, y: 900 };
  // long leaves round the outside of the moon: [x, y, angle, length, silver]
  const LEAVES = [
    [470, 170, -112, 160, 0], [420, 170, -132, 170, 1], [630, 180, 30, 130, 1], [280, 200, -118, 180, 1],
    [180, 270, -158, 150, 0], [150, 380, 176, 140, 1], [130, 560, 178, 120, 0], [120, 600, 160, 110, 1],
    [170, 820, 146, 170, 1], [250, 840, 126, 180, 0], [350, 850, 116, 150, 1], [680, 880, 52, 170, 0], [590, 890, 74, 140, 1],
    [770, 820, 38, 140, 1], [780, 600, -80, 130, 1], [690, 640, -70, 150, 0],
    [470, 400, -56, 140, 0], [560, 500, -48, 130, 1], [470, 330, -30, 120, 1],
  ];

  function build(rngB) {
    const R = (a, b) => a + rngB() * (b - a);
    const seed = () => Math.floor(rngB() * 1e9);
    const items = [];
    // the swirl in the hollow of the moon
    const eye = [712, 352], lanes = [[186, 0.98], [162, 0.8], [136, 1.24], [110, 1.02], [82, 1.42]]; // [size, turns]
    lanes.forEach(([size, turns], k) => {
      const pts = [[470, 760], [560, 640]];
      for (let i = 0; i <= 26; i++) {
        // the blades leave the flowers as one sheaf, then each closes in on its own curl
        const go = (i / 26) * turns, a = 1.95 - go * TAU, lane = size * Math.pow(0.42, go);
        const rr = lane + (196 - lane) * Math.exp(-go * 7), x = Math.cos(a) * rr * 1.08, y = Math.sin(a) * rr * 0.92;
        pts.push([eye[0] + x * 0.95 - y * 0.2 + k * 3, eye[1] + x * -0.2 + y * 0.98]);
      }
      const stars = [{ u: 1, s: 12 - k, a: R(0, TAU) }]; // one at the very tip
      for (let i = 0; i < 3; i++) stars.push({ u: 0.34 + i * 0.2 + R(-0.07, 0.07), s: R(8, 15) * (1 - i * 0.1), a: R(0, TAU) });
      items.push({ kind: "grass", pts, w: 6.5 - k * 0.6, t: 0.24, stars });
    });
    // the two branches that carry the moon
    items.push({ kind: "stem", w: 9, t: 0.14, pts: [[466, 900], [420, 740], [300, 560], [240, 420], [320, 270], [440, 190], [530, 160]] });
    items.push({ kind: "stem", w: 8, t: 0.14, pts: [[474, 900], [540, 800], [650, 760], [760, 700]] });
    for (const [x, y, a, L, silver] of LEAVES) {
      items.push({ kind: "leaf", x, y, a: a * D, L: L * R(0.95, 1.12), W: L * 0.12, bend: R(-0.22, 0.22), silver: !!silver, t: 0.2 });
    }
    // the stems, gathered at the tie and fanning out below it
    for (let i = 0; i < 9; i++) {
      const k = i / 8 - 0.5;
      items.push({ kind: "stem", w: 9, t: 0.08, pts: [[TIE.x + k * 170, TIE.y - 130], [TIE.x + k * 62, TIE.y], [TIE.x + k * 58, TIE.y + 60], [TIE.x - k * 130 + 14, TIE.y + 212 + R(-14, 14)]] });
    }
    for (const [x, y, a, L, sx, sy] of BUDS) {
      items.push({ kind: "stem", w: 5, t: 0.26, pts: [[sx, sy], [x - Math.cos(a * D) * 45, y - Math.sin(a * D) * 45], [x + Math.cos(a * D) * 6, y + Math.sin(a * D) * 6]] });
      items.push({ kind: "bud", x, y, a: a * D, L, t: 0.36 });
    }
    const rib = (pts, w, turns, ph, n, t, taper, sway) => items.push({ kind: "ribbon", pts, w, turns, ph, n, t, taper, sway });
    // the long tails ripple down from the tie, like starlight on the water
    rib([[450, 940], [404, 1010], [420, 1100], [366, 1190]], 40, 1.2, 0.4, 100, 0.16, true, 3);
    rib([[490, 940], [552, 1010], [546, 1096], [612, 1182]], 38, 1.3, 2.2, 100, 0.16, true, 3);
    rib([[470, 940], [484, 1030], [462, 1115], [492, 1196]], 30, 1.5, 3.6, 100, 0.18, true, 3);
    items.push({ kind: "wrap", x: TIE.x, y: TIE.y, w: 50, t: 0.1 });
    // two loops and a knot
    rib([[470, 934], [386, 882], [314, 922], [352, 984], [470, 942]], 38, 0.5, 0.5, 70, 0.14, false, 4);
    rib([[470, 934], [560, 886], [634, 932], [586, 986], [470, 942]], 38, 0.5, 2.6, 70, 0.14, false, 4);
    rib([[454, 920], [474, 936], [484, 960]], 42, 0.05, 0.2, 16, 0.15);
    items.push({ kind: "jasmine", seed: seed(), n: 12, s: 19, t: 0.3, pts: [[446, 892], [330, 850], [252, 900], [246, 1000], [206, 1100]] });
    items.push({ kind: "jasmine", seed: seed(), n: 9, s: 18, t: 0.3, pts: [[494, 892], [640, 880], [740, 920], [748, 1000], [790, 1080]] });
    for (const [x, y, size, tilt, dir, spin, open, t] of LILIES) {
      const f = { kind: "lily", x, y, R: size, tilt: tilt * D, dir: dir * D, spin: spin * D, open, t };
      items.push(Object.assign(f, lilyParts(f, seed())));
    }
    return { items };
  }

  const FLOWER = { lily: 0, bud: 0, leaf: 0, jasmine: 3 }; // how each kind sways (asFlower)
  const DRAW = { lily, bud, leaf, stem, grass, jasmine, wrap, ribbon };
  function draw(P, S) {
    P.ctx.lineCap = "round";
    P.ctx.lineJoin = "round";
    for (const it of S.items) {
      const fn = DRAW[it.kind];
      if (it.kind in FLOWER) asFlower(P, FLOWER[it.kind], () => fn(P, it));
      else if (it.sway) asFlower(P, it.sway, () => fn(P, it)); // 3: a hanging tail, 4: a loop of the bow; both ripple (js/ascii-engine.js)
      else fn(P, it);
    }
    // the finished picture comes from the live bouquet at rest, laid over these
    // shapes, so nothing jumps when it starts to move
    P.detail(() => {
      const L = live(S), s = P.ctx.getTransform().a, pic = L && L.render({ scale: s });
      if (!pic) return;
      P.ctx.globalCompositeOperation = "source-atop";
      P.ctx.drawImage(pic, L.box.x, L.box.y, L.box.w, L.box.h);
    });
  }
  // the bouquet in moving 3D (js/live-bouquet.js); null where WebGL2 is missing
  function live(S) {
    if (S.live === undefined) S.live = window.LiveBouquet ? window.LiveBouquet.create({ items: S.items, spline, rng, w: 900, h: 1200 }) : null;
    return S.live;
  }

  BOUQUETS["juliet-cascade"] = {
    id: "juliet-cascade",
    name: "Moonlit Lily Crescent",
    blurb: "Giant white lilies in a crescent moon, star jasmine, gold silk",
    width: 900,
    height: 1200,
    seed: 517,
    duration: 9,
    envelopeAnchor: { x: 108, y: 1060, w: 124 },
    // grows out of the tie, where the gold silk binds the stems
    growFrom: { x: 0.5, y: 0.72 },
    motes: "white", // the drifting background specks are small white dots
    cellScale: 0.7, // finer dots than usual, for the petals' detail
    live,
    // without WebGL2 the flowers sway as still pictures instead
    sway: 0.3, // big, heavy heads nod only a little, so no gaps open between them
    threads: false, // crisp dots, no fibres drawn over the petals
    glow: 0.85, // a softer glow than usual, so the petals keep their shading
    critters: { pigeon: false, morphos: 2, monarchs: 0, phoneAll: true },
    // the owner's painting (a starry night over a lake) fills the screen behind
    // it and forms out of dots together with the bouquet
    // made for one client: shown in the gallery as limited, and its link isn't sold
    limited: true,
    painting: "img/juliet-cascade-scene.jpg",
    reply: false, // the flowers alone: no "send flowers back" link under them
    whisper: "promise to keep it between us", // small and dim in the bottom left corner of a gift
    // the owner's own sound, on the record in the corner (js/music.js)
    music: { src: "audio/lily-song.mp3", cover: "img/lily-song-disc.jpg", title: "a song for you" },
    // and comes alive once formed (js/painting-motion.js); in the painting's own
    // coordinates: the glowing lights and blue swirls [x, y, radius, spin rad/s],
    // the skyline (sky above) and the shore (water below)
    paintingMotion: {
      lights: [
        [0.375, 0.21, 0.068, 0.11], [0.25, 0.308, 0.072, -0.09], [0.842, 0.109, 0.08, 0.085],
        [0.603, 0.058, 0.038, -0.17], [0.658, 0.138, 0.038, 0.2], [0.19, 0.036, 0.04, 0.15], [0.217, 0.192, 0.03, -0.22],
      ],
      swirls: [[0.674, 0.275, 0.085, 0.075], [0.5, 0.17, 0.07, -0.06], [0.1, 0.07, 0.09, 0.05], [0.84, 0.115, 0.17, 0.03]],
      sky: [[0, 0.405], [0.35, 0.405], [0.62, 0.36], [0.95, 0.3], [1, 0.3]],
      shore: [[0, 0.45], [0.36, 0.45], [0.46, 0.525], [1, 0.525]],
    },
    build,
    draw,
  };
})();
