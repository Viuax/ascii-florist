/*
 * Bouquet: Juliet & Orchid Cascade (from the owner's reference photo)
 * A bridal bouquet: apricot David Austin Juliet roses at its heart, blush
 * peonies, white phalaenopsis orchids cascading off to the left, lily of the
 * valley in the gaps and pale blue delphinium for height, bound in ivory silk
 * with long champagne satin ribbons. Every flower is painted here; nothing is
 * shared with the shop's flowers.
 *
 * Reference coords (rx, ry) map to design space: X = rx - 170, Y = ry - 180.
 * Shown over the owner's painting with drifting white dots and two blue
 * morphos (see painting / motes / critters below, read by js/alive.js).
 */
(function () {
  "use strict";
  const BOUQUETS = (window.BOUQUETS = window.BOUQUETS || {});
  const TAU = Math.PI * 2, D = Math.PI / 180;
  const X = (rx) => rx - 170, Y = (ry) => ry - 180;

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
  // an arc of points round the centre
  const arcPts = (a, hw, rr, n) => {
    const out = [];
    for (let k = 0; k <= n; k++) {
      const u = (k / n) * 2 - 1;
      const r = typeof rr === "function" ? rr(u) : rr;
      out.push([Math.cos(a + u * hw) * r, Math.sin(a + u * hw) * r]);
    }
    return out;
  };
  const openArc = (c, pts) => {
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  };

  // ---------------------------------------------------- Juliet rose ------
  // David Austin 'Juliet': a deep cup of densely packed, incurved apricot
  // petals inside a ring of broad, paler peach guard petals.
  function julietTone(k) {
    // k: 0 soft peach .. 1 deep apricot
    return {
      deep: mix([210, 114, 50], [194, 90, 28], k),
      mid: mix([242, 162, 94], [238, 134, 56], k),
      light: mix([250, 198, 144], [248, 176, 104], k),
      lip: mix([255, 230, 198], [255, 214, 164], k),
      guard: mix([252, 218, 182], [250, 198, 146], k),
    };
  }
  // a small crinkled petal: a fan from (ox, oy) facing dir, wavy at its edge
  function fan(c, ox, oy, dir, s, w, p1, p2, amp) {
    const edge = [];
    for (let k = 0; k <= 14; k++) {
      const ph = -w + (k / 14) * 2 * w;
      const rho = s * (0.8 + 0.2 * Math.cos(ph)) * (1 + amp * Math.sin(ph * 5 + p1) + amp * 0.5 * Math.sin(ph * 11 + p2));
      edge.push([ox + Math.cos(dir + ph) * rho, oy + Math.sin(dir + ph) * rho]);
    }
    const nx = -Math.sin(dir), ny = Math.cos(dir), bw = s * 0.18;
    blob(c, edge.concat([[ox - nx * bw, oy - ny * bw], [ox + nx * bw, oy + ny * bw]]));
    return edge;
  }
  function juliet(P, f) {
    const r = rng(f.seed), c = P.ctx, T = julietTone(f.tone), t = f.t;
    c.save();
    c.translate(f.x, f.y);
    c.rotate(f.rot);
    c.scale(f.R, f.R * f.sq);
    // guard petals: a few broad, smooth, rounded petals, pale at the rolled rim
    const ng = f.bud ? 4 : 5 + Math.floor(r() * 2), a0 = r() * TAU;
    for (let i = 0; i < ng; i++) {
      const a = a0 + (i * TAU) / ng + (r() - 0.5) * 0.35, hw = (TAU / ng) * (0.72 + r() * 0.14), len = (f.bud ? 0.84 : 0.98) + r() * 0.08, ph = r() * TAU;
      const rim = (u) => len * (1 - 0.15 * u * u) * (1 + 0.025 * Math.sin(u * 5 + ph));
      const pts = arcPts(a, hw, rim, 14);
      pts.push([Math.cos(a + hw * 0.5) * 0.36, Math.sin(a + hw * 0.5) * 0.36], [Math.cos(a - hw * 0.5) * 0.36, Math.sin(a - hw * 0.5) * 0.36]);
      blob(c, pts);
      P.fill(radial(0, 0, 0.3, len, [[0, T.mid], [0.45, mix(T.light, T.guard, 0.4)], [0.86, T.guard], [1, T.lip]]), t);
      line(P, 0.034, k3(T.deep, 0.66), 0.45);
      P.detail(() => {
        // the rolled rim catches the light; a soft hollow runs down the middle
        openArc(c, arcPts(a, hw * 0.88, (u) => rim(u) * 0.975, 12));
        c.lineWidth = 0.03;
        c.strokeStyle = css([255, 246, 232], 0.7);
        c.stroke();
        const g = c.createRadialGradient(Math.cos(a) * len * 0.66, Math.sin(a) * len * 0.66, 0, Math.cos(a) * len * 0.66, Math.sin(a) * len * 0.66, len * 0.3);
        g.addColorStop(0, css(T.mid, 0.42));
        g.addColorStop(1, css(T.mid, 0));
        c.globalCompositeOperation = "source-atop";
        c.fillStyle = g;
        c.fill();
      });
    }
    // the cup: its wall, smooth petals all round, lit at the lip, shadowed going in
    const nw = f.bud ? 5 : 7, w0 = r() * TAU, lipR = f.bud ? 0.7 : 0.8;
    for (let j = 0; j < nw; j++) {
      const a = w0 + (j * TAU) / nw + (r() - 0.5) * 0.3, hw = (TAU / nw) * (0.62 + r() * 0.12), ph = r() * TAU;
      const lip = (u) => lipR * (1 + 0.05 * (1 - u * u) + 0.02 * Math.sin(u * 6 + ph));
      blob(c, arcPts(a, hw, lip, 12).concat(arcPts(a, hw * 0.7, 0.3, 6).reverse()));
      P.fill(radial(0, 0, 0.3, lipR * 1.05, [[0, k3(T.deep, 0.8)], [0.45, T.deep], [0.75, T.mid], [0.93, T.light], [1, T.lip]]), t + 0.02);
      line(P, 0.03, k3(T.deep, 0.66), 0.45);
      P.detail(() => {
        openArc(c, arcPts(a, hw * 0.9, (u) => lip(u) * 0.985, 10));
        c.lineWidth = 0.024;
        c.strokeStyle = css([255, 242, 222], 0.85);
        c.stroke();
      });
    }
    // the heart: ring inside ring of incurved, crinkled petals, warmer and
    // deeper toward the middle, each lit along its rolled lip
    const well = lipR * 0.74;
    c.beginPath();
    c.ellipse(0, 0, well, well, 0, 0, TAU);
    P.fill(radial(0, 0.04, 0, well, [[0, k3(T.deep, 0.86)], [0.6, T.deep], [1, mix(T.deep, T.mid, 0.5)]]), t + 0.03);
    const rings = f.bud ? 4 : 6;
    for (let i = 0; i < rings; i++) {
      const q = i / (rings - 1), rad = well * (1 - q * 0.82);
      const n = Math.max(3, Math.round(4 + (1 - q) * 7 + r() * 2)), off = r() * TAU;
      for (let j = 0; j < n; j++) {
        const a = off + (j * TAU) / n + (r() - 0.5) * 0.5, hw = (TAU / n) * (0.55 + r() * 0.3);
        const ro = rad * (0.9 + r() * 0.18), ri = ro * (0.42 + r() * 0.12), bulge = 0.06 + r() * 0.08, p1 = r() * TAU, p2 = r() * TAU;
        const lip = (u) => ro * (1 + bulge * (1 - u * u) + 0.022 * Math.sin(u * 6 + p1) + 0.008 * Math.sin(u * 13 + p2));
        blob(c, arcPts(a, hw, lip, 12).concat(arcPts(a, hw * 0.7, ri, 6).reverse()));
        const dk = mix(T.deep, k3(T.deep, 0.88), q), md = mix(T.mid, T.deep, 0.15 + q * 0.4), lt = mix(mix(T.lip, T.light, 0.4), T.mid, q * 0.55);
        P.fill(radial(0, 0, ri, ro * (1 + bulge), [[0, dk], [0.5, md], [0.86, lt], [1, mix(lt, [255, 246, 230], 0.6)]]), t + 0.04);
        P.detail(() => {
          openArc(c, arcPts(a, hw * 0.92, (u) => lip(u) * 0.99, 10));
          c.lineWidth = 0.03;
          c.strokeStyle = css([255, 240, 214], 0.9);
          c.stroke();
          openArc(c, arcPts(a, hw * 0.8, (u) => lip(u) * 0.84, 10));
          c.lineWidth = 0.045;
          c.strokeStyle = css(k3(T.deep, 0.66), 0.45);
          c.stroke();
        });
      }
    }
    // a few petals folded across the middle, as in a quartered rose
    for (let k = 0, m = f.bud ? 2 : 5; k < m; k++) {
      const ang = r() * TAU, rr = well * 0.35 * r(), dir = ang + Math.PI / 2 + (r() - 0.5);
      const s0 = well * (0.24 + r() * 0.12), ox = Math.cos(ang) * rr, oy = Math.sin(ang) * rr;
      const edge = fan(c, ox, oy, dir, s0, 0.9 + r() * 0.3, r() * TAU, r() * TAU, 0.1);
      P.fill(linear(ox, oy, ox + Math.cos(dir) * s0, oy + Math.sin(dir) * s0, [[0, k3(T.deep, 0.92)], [0.55, T.mid], [1, T.light]]), t + 0.05);
      P.detail(() => {
        openArc(c, edge.slice(2, -2));
        c.lineWidth = 0.014;
        c.strokeStyle = css([255, 238, 210], 0.85);
        c.stroke();
      });
    }
    // the near wall of the cup, curving up across the front (its pale outside)
    if (f.cup > 0) {
      const top = 0.74 - 0.26 * f.cup;
      for (const j of [0, 2, 1]) {
        const a = Math.PI / 2 + (j - 1) * 0.8 + (r() - 0.5) * 0.15, hw = 0.62 + r() * 0.1, ph = r() * TAU;
        const lipF = (u) => top + 0.1 * u * u + 0.015 * Math.sin(u * 7 + ph);
        blob(c, arcPts(a, hw, lipF, 12).concat(arcPts(a, hw * 1.04, 0.92, 8).reverse()));
        P.fill(linear(0, top * 0.8, 0, 0.95, [[0, T.lip], [0.22, T.guard], [0.7, mix(T.guard, T.light, 0.5)], [1, mix(T.light, T.mid, 0.4)]]), t + 0.05);
        line(P, 0.03, k3(T.deep, 0.66), 0.42);
        P.detail(() => {
          openArc(c, arcPts(a, hw * 0.92, (u) => lipF(u) + 0.012, 10));
          c.lineWidth = 0.026;
          c.strokeStyle = css([255, 248, 236], 0.9);
          c.stroke();
        });
      }
    }
    // light from the upper left, shade lower right
    light(P, -0.45, -0.5, 1.1, [255, 244, 228], 0.18);
    light(P, 0.55, 0.65, 1.0, k3(T.deep, 0.55), 0.22);
    c.restore();
  }

  // ---------------------------------------------------------- peony ------
  // A full blush peony: a bowl of broad guard petals holding a dome of
  // large, softly ruffled petals that deepen a little toward the heart.
  function peonyTone(k) {
    // k: 0 nearly white blush .. 1 deeper rose blush
    return {
      deep: mix([216, 164, 170], [200, 124, 142], k),
      mid: mix([238, 208, 208], [234, 176, 186], k),
      light: mix([248, 232, 228], [246, 210, 212], k),
      lip: mix([255, 248, 244], [255, 236, 236], k),
    };
  }
  function peony(P, f) {
    const r = rng(f.seed), c = P.ctx, T = peonyTone(f.tone), t = f.t;
    c.save();
    c.translate(f.x, f.y);
    c.rotate(f.rot);
    c.scale(f.R, f.R * f.sq);
    const ng = 6 + Math.floor(r() * 2), a0 = r() * TAU;
    for (let i = 0; i < ng; i++) {
      const a = a0 + (i * TAU) / ng + (r() - 0.5) * 0.35, hw = (TAU / ng) * (0.74 + r() * 0.14), len = 0.96 + r() * 0.08, p1 = r() * TAU, p2 = r() * TAU;
      const rim = (u) => len * (1 - 0.16 * u * u) * (1 + 0.04 * Math.sin(u * 7 + p1) + 0.02 * Math.sin(u * 15 + p2));
      const pts = arcPts(a, hw, rim, 18);
      pts.push([Math.cos(a + hw * 0.45) * 0.36, Math.sin(a + hw * 0.45) * 0.36], [Math.cos(a - hw * 0.45) * 0.36, Math.sin(a - hw * 0.45) * 0.36]);
      blob(c, pts);
      P.fill(radial(0, 0, 0.28, len, [[0, T.deep], [0.42, T.mid], [0.84, T.light], [1, T.lip]]), t);
      line(P, 0.03, k3(T.deep, 0.74), 0.4);
      P.detail(() => {
        openArc(c, arcPts(a, hw * 0.9, (u) => rim(u) * 0.975, 14));
        c.lineWidth = 0.022;
        c.strokeStyle = css([255, 250, 248], 0.75);
        c.stroke();
        c.lineWidth = 0.006;
        c.strokeStyle = css(T.deep, 0.15);
        c.beginPath();
        for (let v = -2; v <= 2; v++) {
          const b = a + v * hw * 0.3;
          c.moveTo(Math.cos(b) * 0.42, Math.sin(b) * 0.42);
          c.lineTo(Math.cos(b) * 0.86 * len, Math.sin(b) * 0.86 * len);
        }
        c.stroke();
      });
    }
    // a soft pink shadow for the dome to sit in
    c.beginPath();
    c.ellipse(0, 0, 0.74, 0.74, 0, 0, TAU);
    P.fill(radial(0, 0.05, 0, 0.76, [[0, T.deep], [0.8, mix(T.deep, T.mid, 0.5)], [1, T.mid]]), t);
    // the dome: big ruffled petals, the outer ones first, facing out; the
    // ones at the heart smaller, cupped and turned every which way
    const N = f.small ? 22 : 34, list = [];
    for (let k = 0; k < N; k++) {
      const rr = 0.64 * Math.pow(r(), 0.7), ang = r() * TAU;
      list.push({ rr, ang, s: 0.2 + 0.2 * (rr / 0.64) + r() * 0.07, dir: rr < 0.16 ? r() * TAU : ang + (r() - 0.5) * 0.7, p1: r() * TAU, p2: r() * TAU, w: 1.1 + r() * 0.35, v: r() });
    }
    list.sort((a, b) => b.rr - a.rr + (a.ang % 1 - b.ang % 1) * 0.02);
    for (const p of list) {
      const ox = Math.cos(p.ang) * p.rr - Math.cos(p.dir) * p.s * 0.42, oy = Math.sin(p.ang) * p.rr - Math.sin(p.dir) * p.s * 0.42;
      const edge = fan(c, ox, oy, p.dir, p.s, p.w, p.p1, p.p2, 0.08);
      const inner = 1 - p.rr / 0.64;
      const dk = mix(T.mid, T.deep, 0.35 + inner * 0.55), lt = mix(T.lip, T.light, inner * 0.5 + p.v * 0.3);
      const tx = ox + Math.cos(p.dir) * p.s, ty = oy + Math.sin(p.dir) * p.s;
      P.fill(linear(ox, oy, tx, ty, [[0, dk], [0.45, mix(dk, lt, 0.55)], [0.82, lt], [1, mix(lt, [255, 252, 250], 0.6)]]), t + 0.03 * inner);
      line(P, 0.02, k3(T.deep, 0.78), 0.32);
      P.detail(() => {
        openArc(c, edge.slice(1, -1));
        c.lineWidth = 0.016;
        c.strokeStyle = css([255, 252, 250], 0.85);
        c.stroke();
        openArc(c, edge.slice(3, -3).map(([x, y]) => [ox + (x - ox) * 0.82, oy + (y - oy) * 0.82]));
        c.lineWidth = 0.04;
        c.strokeStyle = css(k3(T.deep, 0.8), 0.38);
        c.stroke();
      });
    }
    light(P, -0.4, -0.5, 1.1, [255, 252, 250], 0.2);
    light(P, 0.5, 0.6, 1.0, k3(T.deep, 0.75), 0.2);
    c.restore();
  }

  // ---------------------------------------------- phalaenopsis orchid ----
  const OR = { hi: [255, 255, 255], body: [246, 246, 250], shade: [214, 216, 230], deep: [188, 190, 208], cream: [250, 244, 226] };
  function sepalPath(c, len, w) {
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(w, -0.1 * len, w * 1.05, -0.78 * len, 0.02, -len);
    c.bezierCurveTo(-w * 1.02, -0.8 * len, -w, -0.1 * len, 0, 0);
    c.closePath();
  }
  function orchid(P, f) {
    const r = rng(f.seed), c = P.ctx, t = f.t;
    c.save();
    c.translate(f.x, f.y);
    c.rotate(f.rot);
    c.scale(f.R * f.sx, f.R);
    // three sepals: one up, two down and out
    const sw = 0.29 + r() * 0.04;
    for (const [ang, len] of [[0, 0.9], [152 + r() * 8, 0.78], [-152 - r() * 8, 0.78]]) {
      c.save();
      c.rotate(ang * D);
      sepalPath(c, len, sw);
      P.fill(linear(0, 0, 0, -len, [[0, [196, 198, 216]], [0.35, [228, 229, 240]], [0.8, [246, 246, 250]], [1, [232, 232, 242]]]), t);
      line(P, 0.034, [146, 148, 176], 0.75);
      P.detail(() => {
        c.lineWidth = 0.006;
        c.strokeStyle = css(OR.deep, 0.22);
        c.beginPath();
        c.moveTo(0, -0.08);
        c.lineTo(0, -len * 0.9);
        c.stroke();
      });
      c.restore();
    }
    // two broad, round petals spreading to the sides
    const lift = 8 + r() * 8;
    for (const s of [-1, 1]) {
      c.save();
      c.scale(s, 1);
      c.rotate(-lift * D);
      c.beginPath();
      c.moveTo(0.04, 0.04);
      c.bezierCurveTo(0.12, -0.38, 0.56, -0.78, 0.94, -0.52);
      c.bezierCurveTo(1.2, -0.32, 1.16, 0.24, 0.88, 0.44);
      c.bezierCurveTo(0.6, 0.62, 0.2, 0.4, 0.04, 0.04);
      c.closePath();
      P.fill(radial(0.05, 0, 0.05, 1.12, [[0, OR.cream], [0.2, [232, 232, 242]], [0.5, OR.hi], [0.86, OR.hi], [1, [224, 226, 238]]], 0.0, 0.0), t + 0.02);
      line(P, 0.034, [146, 148, 176], 0.75);
      P.detail(() => {
        // fine veins fanning out
        c.lineWidth = 0.005;
        c.strokeStyle = css(OR.deep, 0.2);
        c.beginPath();
        for (let v = -3; v <= 3; v++) {
          c.moveTo(0.1, 0.02);
          c.quadraticCurveTo(0.5, -0.1 + v * 0.1, 0.86, -0.06 + v * 0.13);
        }
        c.stroke();
      });
      c.restore();
    }
    // a soft shadow where the petals meet
    light(P, 0, 0.12, 0.36, OR.deep, 0.45);
    // the lip: two curled side lobes, a pointed mid-lobe with two whiskers
    for (const s of [-1, 1]) {
      c.beginPath();
      c.ellipse(s * 0.13, 0.03, 0.075, 0.14, s * 0.55, 0, TAU);
      P.fill(linear(s * 0.08, 0.14, s * 0.18, -0.08, [[0, [250, 228, 160]], [0.6, [252, 244, 220]], [1, OR.hi]]), t + 0.04);
      P.detail(() => {
        c.lineWidth = 0.008;
        c.strokeStyle = css([214, 96, 96], 0.55);
        c.beginPath();
        for (let k = 0; k < 3; k++) {
          c.moveTo(s * (0.09 + k * 0.025), 0.1);
          c.lineTo(s * (0.13 + k * 0.03), -0.04);
        }
        c.stroke();
      });
    }
    c.beginPath();
    c.moveTo(-0.06, 0.07);
    c.bezierCurveTo(-0.17, 0.15, -0.13, 0.31, -0.02, 0.4);
    c.lineTo(0.02, 0.4);
    c.bezierCurveTo(0.13, 0.31, 0.17, 0.15, 0.06, 0.07);
    c.closePath();
    P.fill(linear(0, 0.07, 0, 0.4, [[0, [248, 220, 120]], [0.35, [252, 242, 214]], [1, OR.hi]]), t + 0.05);
    line(P, 0.03, [160, 150, 150], 0.7);
    P.detail(() => {
      c.lineWidth = 0.012;
      c.strokeStyle = css([240, 220, 150], 0.9);
      c.beginPath();
      c.moveTo(-0.01, 0.39);
      c.quadraticCurveTo(-0.08, 0.44, -0.1, 0.38);
      c.moveTo(0.01, 0.39);
      c.quadraticCurveTo(0.08, 0.44, 0.1, 0.38);
      c.stroke();
    });
    // the yellow callus, freckled red
    c.beginPath();
    c.ellipse(0, 0.1, 0.065, 0.05, 0, 0, TAU);
    P.fill(radial(0, 0.1, 0, 0.07, [[0, [255, 222, 90]], [1, [238, 180, 50]]]), t + 0.06);
    P.detail(() => {
      c.fillStyle = css([200, 70, 70], 0.7);
      for (const [dx, dy] of [[-0.03, 0.08], [0.025, 0.09], [0, 0.12], [-0.015, 0.13], [0.035, 0.12]]) {
        c.beginPath();
        c.arc(dx, dy, 0.009, 0, TAU);
        c.fill();
      }
    });
    // the column, a small white hood over the lip
    c.beginPath();
    c.ellipse(0, -0.03, 0.055, 0.085, 0, 0, TAU);
    P.fill(radial(-0.01, -0.05, 0, 0.09, [[0, OR.hi], [1, OR.shade]]), t + 0.06);
    // a warm glow at the heart
    light(P, 0, 0.05, 0.3, [255, 236, 170], 0.35);
    c.restore();
  }
  // the spray's arching stem with closed buds at its tip
  function orchidStem(P, f) {
    const c = P.ctx;
    curve(c, f.pts);
    P.stroke(css([92, 104, 60]), f.t, f.w);
    for (const b of f.buds) {
      c.save();
      c.translate(b.x, b.y);
      c.rotate(b.a);
      c.beginPath();
      c.ellipse(0, 0, b.s * 0.55, b.s, 0, 0, TAU);
      P.fill(radial(0, -b.s * 0.3, 0, b.s * 1.1, [[0, [244, 246, 232]], [0.6, [214, 224, 190]], [1, [142, 164, 96]]]), f.t + 0.1);
      c.restore();
    }
  }

  // ----------------------------------------------------- lily of the valley -
  // a bell hanging from (x, y): a white dome with a flared, scalloped mouth
  function bell(P, x, y, s, a, t, bud) {
    const c = P.ctx;
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.scale(s, s);
    if (bud) {
      c.beginPath();
      c.ellipse(0, 0.45, 0.38, 0.45, 0, 0, TAU);
      P.fill(radial(-0.12, 0.3, 0, 0.55, [[0, [238, 244, 226]], [1, [168, 196, 130]]]), t);
      c.restore();
      return;
    }
    c.beginPath();
    c.moveTo(-0.14, 0);
    c.bezierCurveTo(-0.58, 0.04, -0.62, 0.56, -0.54, 0.78);
    const pts = 6;
    for (let k = 0; k < pts; k++) {
      const x0 = -0.54 + (k / pts) * 1.08, x1 = -0.54 + ((k + 1) / pts) * 1.08;
      c.quadraticCurveTo(x0 + (x1 - x0) * 0.5 - (k < pts / 2 ? 0.06 : -0.06), 1.02, x1, 0.82);
    }
    c.bezierCurveTo(0.62, 0.56, 0.58, 0.04, 0.14, 0);
    c.closePath();
    P.fill(radial(-0.18, 0.3, 0.02, 0.85, [[0, [255, 255, 252]], [0.55, [244, 246, 238]], [1, [190, 200, 184]]]), t);
    P.detail(() => {
      c.beginPath();
      c.ellipse(0, 0.86, 0.4, 0.07, 0, 0, TAU);
      c.fillStyle = css([170, 182, 160], 0.6);
      c.fill();
    });
    c.restore();
  }
  function lilyOfValley(P, f) {
    const c = P.ctx, r = rng(f.seed);
    const path = spline(f.pts, 40);
    curve(c, f.pts);
    P.stroke(css([104, 146, 72]), f.t - 0.05, f.w);
    const n = f.n;
    for (let i = 0; i < n; i++) {
      const u = f.from + (i / (n - 1)) * (0.98 - f.from);
      const p = path[Math.round(u * 40)];
      const side = i % 2 ? 1 : -1;
      const s = f.s * (1 - 0.5 * ((i / (n - 1)) ** 1.3)) * (0.9 + r() * 0.2);
      // a short stalk out to the side and over, the bell hangs below
      const nx = -p.ty * side, ny = p.tx * side;
      const ox = p.x + nx * s * 1.1 + (r() - 0.5) * s * 0.3, oy = p.y + Math.max(ny, 0.2) * s * 1.1 + s * 0.2;
      c.beginPath();
      c.moveTo(p.x, p.y);
      c.quadraticCurveTo(p.x + nx * s * 0.9, p.y + ny * s * 0.9 - s * 0.4, ox, oy);
      P.stroke(css([120, 160, 86]), f.t, Math.max(0.8, s * 0.12));
      bell(P, ox, oy, s, (r() - 0.5) * 0.4 + nx * 0.25, f.t + 0.05, i >= n - 2);
    }
  }

  // -------------------------------------------------------- delphinium ---
  // a pale powder-blue floret: five broad sepals round a pale 'bee'
  function delphFloret(P, x, y, s, rot, sx, t, k) {
    const c = P.ctx;
    const base = mix([164, 190, 226], [182, 202, 232], k), edge = mix([214, 226, 244], [226, 234, 248], k);
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.scale(s * sx, s);
    for (let i = 0; i < 5; i++) {
      c.save();
      c.rotate((i * TAU) / 5);
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(0.42, -0.2, 0.46, -0.82, 0.02, -1);
      c.bezierCurveTo(-0.44, -0.82, -0.4, -0.2, 0, 0);
      c.closePath();
      P.fill(linear(0, 0, 0, -1, [[0, k3(base, 0.82)], [0.4, base], [1, edge]]), t);
      line(P, 0.06, k3(base, 0.55), 0.7);
      c.restore();
    }
    c.beginPath();
    c.ellipse(0, 0, 0.26, 0.24, 0, 0, TAU);
    P.fill(radial(0, -0.05, 0, 0.27, [[0, [244, 246, 250]], [1, [200, 210, 228]]]), t + 0.02);
    P.detail(() => {
      c.beginPath();
      c.arc(0, 0.04, 0.07, 0, TAU);
      c.fillStyle = css([70, 82, 118], 0.75);
      c.fill();
    });
    c.restore();
  }
  function delphinium(P, f) {
    const c = P.ctx, r = rng(f.seed);
    const path = spline(f.pts, 40);
    curve(c, f.pts);
    P.stroke(css([86, 120, 70]), f.t - 0.05, f.w);
    const n = f.n;
    for (let i = 0; i < n; i++) {
      const q = i / (n - 1), u = f.from + q * (1 - f.from);
      const p = path[Math.round(u * 40)];
      const side = i % 2 ? 1 : -1, s = f.s * (1 - 0.55 * q) * (0.88 + r() * 0.24);
      const nx = -p.ty * side, ny = p.tx * side;
      const fx = p.x + nx * s * 0.9, fy = p.y + ny * s * 0.9;
      c.beginPath();
      c.moveTo(p.x, p.y);
      c.lineTo(fx, fy);
      P.stroke(css([96, 130, 80]), f.t, Math.max(0.8, s * 0.1));
      if (q > 0.86) {
        // buds at the tip
        c.beginPath();
        c.ellipse(fx, fy, s * 0.3, s * 0.42, Math.atan2(p.ty, p.tx) + Math.PI / 2, 0, TAU);
        P.fill(radial(fx, fy - s * 0.1, 0, s * 0.5, [[0, [200, 216, 236]], [1, [128, 156, 170]]]), f.t + 0.05);
      } else delphFloret(P, fx, fy, s, r() * TAU, 0.72 + r() * 0.28, f.t + 0.05, r());
    }
  }

  // ------------------------------------------------------------ foliage --
  function leaf(P, f) {
    const c = P.ctx;
    c.save();
    c.translate(f.x, f.y);
    c.rotate(f.a);
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(f.L * 0.3, -f.W, f.L * 0.75, -f.W * 0.8, f.L, 0);
    c.bezierCurveTo(f.L * 0.75, f.W * 0.8, f.L * 0.3, f.W, 0, 0);
    c.closePath();
    P.fill(linear(0, -f.W, 0, f.W, [[0, [64, 104, 58]], [0.5, [44, 78, 44]], [1, [28, 52, 30]]]), f.t);
    P.detail(() => {
      c.lineWidth = 1;
      c.strokeStyle = css([96, 134, 80], 0.6);
      c.beginPath();
      c.moveTo(f.L * 0.05, 0);
      c.lineTo(f.L * 0.92, 0);
      c.stroke();
    });
    c.restore();
  }
  function stems(P, f) {
    const c = P.ctx;
    for (const s of f.list) {
      c.beginPath();
      c.moveTo(s[0], s[1]);
      c.quadraticCurveTo(s[2], s[3], s[4], s[5]);
      P.stroke(linear(s[0], s[1], s[4], s[5], [[0, [58, 92, 50]], [1, [40, 66, 38]]]), f.t, s[6]);
    }
  }

  // ------------------------------------------------------ silk + ribbons -
  const SILK = { base: [200, 192, 176], hi: [232, 226, 212], lo: [104, 96, 84], back: [172, 164, 148] };
  // where the silk wraps the stems, under the flowers
  function silkWrap(P, f) {
    const c = P.ctx;
    c.beginPath();
    c.moveTo(X(630), Y(784));
    c.bezierCurveTo(X(680), Y(774), X(752), Y(778), X(792), Y(792));
    c.lineTo(X(788), Y(824));
    c.bezierCurveTo(X(748), Y(814), X(682), Y(818), X(634), Y(828));
    c.closePath();
    P.fill(linear(X(626), 0, X(796), 0, [[0, SILK.back], [0.3, SILK.hi], [0.55, SILK.base], [0.8, SILK.hi], [1, SILK.lo]]), f.t);
  }
  // A satin ribbon along a curve, twisting as it falls: it narrows as it
  // turns edge-on and its sheen follows the twist.
  const CHAMP = { base: [224, 206, 178], hi: [252, 244, 228], lo: [168, 148, 120], back: [208, 190, 162] };
  function ribbon(P, f) {
    const c = P.ctx, N = f.n || 60, path = spline(f.pts, N), CH = f.silk ? SILK : CHAMP;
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
  // [kind, rx, ry, R, rot(deg), squash, cup, tone, t]
  const ROSES = {
    r1: [325, 382, 58, -28, 0.8, 0.55, 0.25, 0.5],
    r2: [442, 330, 62, -8, 0.86, 0.35, 0.45, 0.48],
    r7: [508, 455, 42, 12, 0.85, 0.3, 0.55, 0.5],
    r4: [582, 405, 70, 4, 0.92, 0.25, 0.6, 0.52],
    r3: [425, 442, 72, -10, 0.9, 0.3, 0.35, 0.54],
    rb: [345, 487, 40, -40, 0.82, 0.7, 0.3, 0.52], // a Juliet just opening
    r5: [576, 576, 76, 6, 0.94, 0.2, 0.9, 0.58],
    r6: [500, 662, 62, 18, 0.82, 0.5, 0.55, 0.6],
  };
  // [rx, ry, R, rot, squash, tone, t]
  const PEONIES = {
    p1: [756, 296, 92, 4, 0.74, 0.1, 0.52],
    p2: [880, 322, 58, 20, 0.86, 0.2, 0.5],
    p7: [688, 394, 50, -4, 0.88, 0.4, 0.5],
    p3: [808, 432, 74, -6, 0.9, 0.3, 0.55],
    p4: [895, 560, 86, 8, 0.92, 0.25, 0.58],
    p6: [754, 616, 60, -10, 0.9, 0.75, 0.6],
    p5: [688, 694, 98, 2, 0.88, 0.6, 0.62],
  };
  // orchid florets down the cascade: [rx, ry, R, rot(deg), turn, spray]
  const ORCHIDS = [
    [440, 576, 74, 4, 0.95, 0], [355, 586, 56, -14, 0.8, 0], [288, 668, 56, -10, 0.88, 0], [398, 676, 74, 6, 1, 1],
    [242, 784, 54, 8, 0.86, 0], [344, 758, 74, -4, 0.96, 1], [272, 892, 58, 12, 0.9, 0], [456, 838, 70, 2, 0.9, 1],
    [452, 934, 80, -6, 1, 1], [368, 972, 60, 10, 0.88, 1], [452, 1046, 70, 4, 0.96, 1], [372, 1068, 56, -8, 0.86, 1],
    [466, 1126, 60, 10, 0.92, 1],
  ];

  function build(rngB) {
    const R = (a, b) => a + rngB() * (b - a);
    const seed = () => Math.floor(rngB() * 1e9);
    const items = [];
    const rose = (k) => {
      const [rx, ry, rr, rot, sq, cup, tone, t] = ROSES[k];
      items.push({ kind: "juliet", x: X(rx), y: Y(ry), R: rr * 1.12, rot: rot * D, sq, cup, tone, t, bud: k === "rb", seed: seed() });
    };
    const peo = (k) => {
      const [rx, ry, rr, rot, sq, tone, t] = PEONIES[k];
      items.push({ kind: "peony", x: X(rx), y: Y(ry), R: rr * 1.08, rot: rot * D, sq, tone, t, small: rr < 65, seed: seed() });
    };
    const P = (pts) => pts.map(([x, y]) => [X(x), Y(y)]);

    // greenery and stems, mostly hidden
    items.push({ kind: "stems", t: 0.08, list: [
      [X(740), Y(770), X(752), Y(830), X(764), Y(884), 8], [X(770), Y(770), X(786), Y(830), X(804), Y(876), 8],
      [X(790), Y(770), X(808), Y(820), X(830), Y(862), 7], [X(712), Y(770), X(716), Y(840), X(722), Y(892), 8],
    ] });
    for (const [rx, ry, a, L, W] of [[520, 500, 140, 70, 18], [784, 572, 20, 72, 18], [858, 452, -30, 60, 14], [640, 640, 110, 60, 16], [372, 520, 170, 62, 15], [620, 470, -100, 56, 14], [952, 640, 60, 60, 14]]) {
      items.push({ kind: "leaf", x: X(rx), y: Y(ry), a: a * D, L, W, t: 0.12 });
    }
    // delphinium behind, rising above and reaching out at the sides
    items.push({ kind: "delph", pts: P([[524, 400], [500, 330], [470, 262], [436, 200]]), w: 3, n: 11, from: 0.3, s: 22, t: 0.32, seed: seed() });
    items.push({ kind: "delph", pts: P([[560, 390], [540, 340], [520, 288]]), w: 2.5, n: 6, from: 0.35, s: 18, t: 0.32, seed: seed() });
    items.push({ kind: "delph", pts: P([[850, 452], [910, 420], [970, 384], [1036, 346]]), w: 3, n: 11, from: 0.25, s: 21, t: 0.34, seed: seed() });
    items.push({ kind: "delph", pts: P([[346, 522], [300, 510], [252, 506], [202, 524]]), w: 2.5, n: 9, from: 0.22, s: 20, t: 0.34, seed: seed() });
    // lily of the valley peeking out on the right
    items.push({ kind: "lotv", pts: P([[840, 520], [880, 474], [944, 452]]), w: 2, n: 9, from: 0.2, s: 11, t: 0.36, seed: seed() });

    // the flowers, back to front
    peo("p1");
    peo("p2");
    peo("p7");
    rose("r2");
    rose("r1");
    rose("r7");
    rose("r4");
    rose("r3");
    rose("rb");
    peo("p3");
    // a cloud of lily of the valley between the roses and peonies
    for (const [pts, n, s] of [
      [[[700, 600], [668, 520], [640, 440]], 12, 13],
      [[[720, 600], [736, 520], [760, 432]], 12, 13],
      [[[740, 596], [776, 540], [806, 480]], 10, 12],
      [[[690, 604], [650, 560], [618, 500]], 10, 12],
      [[[712, 606], [700, 540], [706, 470]], 10, 12],
    ]) items.push({ kind: "lotv", pts: P(pts), w: 1.6, n: n + 3, from: 0.15, s: s + 1.5, t: 0.38, seed: seed() });
    peo("p4");
    rose("r5");
    peo("p6");
    rose("r6");
    peo("p5");

    // the silk, the stems' tie and the ribbons
    const rib = (pts, w, turns, ph, n, t, taper, silk, point, sway) => items.push({ kind: "ribbon", pts: P(pts), w, turns, ph, n, t, taper, silk, point, sway });
    // the silk hangs in three soft folds, each ending in a point
    rib([[604, 800], [584, 900], [566, 1000], [574, 1076]], 58, 0.4, 0.25, 70, 0.1, false, true, true);
    rib([[680, 800], [686, 910], [676, 1010], [664, 1092]], 50, 0.18, -0.3, 70, 0.1, false, true, true);
    rib([[642, 800], [630, 910], [614, 1010], [618, 1090]], 66, 0.45, -0.75, 80, 0.1, false, true, true);
    items.push({ kind: "silkWrap", t: 0.1 });
    rib([[640, 818], [700, 808], [760, 812], [802, 826]], 20, 0.1, 0.2, 30, 0.14);
    rib([[694, 822], [652, 858], [660, 904], [700, 880], [712, 832]], 24, 0.5, 1.4, 40, 0.16);
    // the long tails swing in the breeze from the tie
    rib([[760, 828], [800, 900], [826, 1040], [818, 1130], [796, 1150], [776, 1100], [778, 1040]], 26, 1.4, 2.2, 90, 0.2, false, false, false, true);
    rib([[700, 830], [710, 960], [700, 1100], [712, 1240], [722, 1360]], 34, 1.6, 0.4, 110, 0.2, true, false, false, true);
    rib([[676, 836], [652, 960], [642, 1110], [634, 1240], [640, 1302], [660, 1318]], 24, 1.3, 3.4, 100, 0.22, true, false, false, true);
    rib([[762, 840], [772, 1000], [782, 1180], [770, 1340]], 18, 1.1, 1.0, 90, 0.22, true, false, false, true);

    // lily of the valley spilling down over the silk
    for (const [pts, n, s] of [
      [[[612, 664], [580, 740], [560, 820], [550, 904]], 16, 12],
      [[[640, 700], [612, 780], [598, 860]], 12, 11],
      [[[586, 680], [540, 712], [508, 780]], 11, 11],
    ]) items.push({ kind: "lotv", pts: P(pts), w: 1.6, n: n + 3, from: 0.12, s: s + 1.5, t: 0.4, seed: seed() });

    // the orchids: two arching sprays cascading to the left and down
    items.push({ kind: "orchidStem", t: 0.24, w: 4, pts: P([[520, 540], [420, 560], [320, 610], [250, 720], [250, 860], [268, 940]]), buds: [{ x: X(268), y: Y(952), a: 0.2, s: 9 }, { x: X(276), y: Y(974), a: 0.1, s: 7 }] });
    items.push({ kind: "orchidStem", t: 0.24, w: 4, pts: P([[520, 600], [440, 660], [380, 760], [420, 900], [440, 1040], [470, 1150], [480, 1186]]), buds: [{ x: X(478), y: Y(1176), a: -0.1, s: 10 }, { x: X(486), y: Y(1200), a: 0.1, s: 8 }, { x: X(488), y: Y(1218), a: 0.2, s: 6 }] });
    ORCHIDS.forEach(([rx, ry, rr, rot, sx], i) => {
      items.push({ kind: "orchid", x: X(rx), y: Y(ry), R: rr * 1.12, rot: (rot + R(-4, 4)) * D, sx, t: 0.42 + (i / ORCHIDS.length) * 0.25, seed: seed() });
    });
    return { items };
  }

  // a soft shadow cast round a flower onto whatever is already behind it
  function shadow(P, it) {
    const R = it.R * 1.18, x = it.x + it.R * 0.06, y = it.y + it.R * 0.1;
    P.detail(() => {
      const c = P.ctx;
      c.globalCompositeOperation = "source-atop";
      const g = c.createRadialGradient(x, y, R * 0.6, x, y, R);
      g.addColorStop(0, `rgba(0,0,0,${it.kind === "orchid" ? 0.06 : 0.3})`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g;
      c.fillRect(x - R, y - R, R * 2, R * 2);
    });
  }
  const SHADOW = { juliet: 1, peony: 1, orchid: 1 };
  const FLOWER = { juliet: 1, peony: 1, orchid: 0, lotv: 2, delph: 2, leaf: 0 };
  const DRAW = { juliet, peony, orchid, orchidStem, lotv: lilyOfValley, delph: delphinium, leaf, stems, silkWrap, ribbon };
  function draw(P, S) {
    P.ctx.lineCap = "round";
    P.ctx.lineJoin = "round";
    for (const it of S.items) {
      const fn = DRAW[it.kind];
      if (SHADOW[it.kind]) shadow(P, it);
      if (it.kind in FLOWER) asFlower(P, FLOWER[it.kind], () => fn(P, it));
      else if (it.sway) asFlower(P, 3, () => fn(P, it)); // hangs and swings from its top (js/ascii-engine.js)
      else fn(P, it);
    }
  }

  BOUQUETS["juliet-cascade"] = {
    id: "juliet-cascade",
    name: "Juliet & Orchid Cascade",
    blurb: "Juliet roses, cascading orchids, peonies",
    width: 900,
    height: 1200,
    seed: 517,
    duration: 9,
    envelopeAnchor: { x: 150, y: 1060, w: 110 },
    // grows out of the tie, where the silk binds the stems
    growFrom: { x: 0.6, y: 0.5 },
    motes: "white", // the drifting background specks are small white dots
    cellScale: 0.7, // finer dots than usual, for the petals' detail
    threads: false, // crisp dots, no fibres drawn over the petals
    glow: 0.85, // a softer glow than usual, so the petals keep their shading
    critters: { fish: false, pigeon: false, morphos: 2, monarchs: 0, phoneAll: true },
    // the owner's painting (a starry night over a lake) fills the screen behind
    // it and forms out of dots together with the bouquet
    // made for one client: shown in the gallery as limited, and its link isn't sold
    limited: true,
    painting: "img/juliet-cascade-scene.jpg",
    // a record in the corner plays its music as it opens (js/music.js)
    music: { src: "audio/aylex-passionate.mp3", cover: "img/juliet-cascade-disc.jpg", title: "Passionate · Aylex", credit: "freetouse.com" },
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
