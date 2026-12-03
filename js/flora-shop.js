/*
 * Flora for the shop: every flower the shop sells as a "kind" the composer
 * can place, plus wraps with textures, ribbons and gifts.
 *
 * A kind: { parts(rng, R) -> per-head random data, draw(P, h) }
 * h: {x, y, R, tilt (0 = facing viewer), dir (screen angle the head leans to),
 *     rot (rose/lily rotation), lean (tulip/calla/iris sideways lean), t, p}
 */
(function (root) {
  "use strict";
  const F = root.Flora;
  const { rgb, lin, path, line } = F;
  const TAU = Math.PI * 2;
  const lightA = Math.atan2(-0.55, -0.35); // light from the upper left, in screen space

  // A point in the flower's petal plane (units of px) -> screen, foreshortened toward h.dir.
  function plane(h) {
    const c = Math.cos(h.dir || 0), s = Math.sin(h.dir || 0), k = Math.cos(h.tilt || 0);
    return (x, y) => {
      const a = (x * c + y * s) * k, b = -x * s + y * c;
      return { x: h.x + a * c - b * s, y: h.y + a * s + b * c };
    };
  }
  const shade = (c, k) => rgb(c[0], c[1], c[2], k);

  // ---------- generic radial flower (daisy, sunflower, gerbera, dahlia, carnation, anemone) ----------
  // cfg: {layers: [{n, len, wid, shape: round|point|frill, cols: [base, mid, tip], off}], center: {r, col, col2, tex, dot}}
  function radialParts(cfg) {
    return (rng) => ({
      jit: cfg.layers.map((l) => Array.from({ length: l.n }, () => [(rng() - 0.5) * 0.18, 0.92 + rng() * 0.14, rng()])),
      off: rng() * TAU,
    });
  }
  function radialDraw(cfg) {
    return (P, h) => {
      const ctx = P.ctx, T = plane(h), R = h.R, p = h.p;
      const r0 = R * Math.max(0.05, (cfg.center ? cfg.center.r : 0.1) * 0.55);
      cfg.layers.forEach((L, li) => {
        for (let k = 0; k < L.n; k++) {
          const [dj, lj, w0] = p.jit[li][k];
          const th = p.off + (L.off || 0) * (TAU / L.n) + (k * TAU) / L.n + dj;
          const len = R * L.len * lj, wid = R * L.wid;
          const c = Math.cos(th), s = Math.sin(th);
          const at = (u, v) => {
            const rr = r0 + (len - r0) * u;
            let w;
            if (L.shape === "point") w = Math.sin(Math.PI * Math.pow(u, 0.62)) * Math.pow(1 - u * 0.98, 0.25);
            else w = Math.sqrt(Math.max(0, Math.sin(Math.PI * Math.pow(u, 0.8))));
            let ex = 0;
            if (L.shape === "frill" && u > 0.6) ex = Math.sin(v * 9 + w0 * 6) * R * 0.05 * (u - 0.6) * 2.5;
            const ww = w * wid * 0.5 * v;
            return T(c * (rr + ex) - s * ww, s * (rr + ex) + c * ww);
          };
          const N = 14, pts = [];
          for (let i = 0; i <= N; i++) pts.push(at(i / N, -1));
          if (L.shape === "frill") for (let i = 0; i <= 8; i++) pts.push(at(1, -1 + (2 * i) / 8));
          for (let i = N; i >= 0; i--) pts.push(at(i / N, 1));
          const br = 0.78 + 0.22 * Math.cos(th - lightA) - (L.dim || 0);
          const b0 = at(0, 0), tip = at(1, 0);
          path(ctx, pts);
          P.fill(lin(b0.x, b0.y, tip.x, tip.y, [[0, shade(L.cols[0], br)], [0.45, shade(L.cols[1], br)], [1, shade(L.cols[2], br)]]),
            [b0.x, b0.y, h.t + li * 0.02, tip.x, tip.y, h.t + 0.12 + li * 0.02]);
          P.detail(() => {
            // a soft vein down the petal and a darker one either side
            const v0 = at(0.12, 0), v1 = at(0.85, 0);
            ctx.strokeStyle = "rgba(255,255,255,0.28)";
            ctx.lineWidth = Math.max(1, wid * 0.08);
            ctx.beginPath();
            ctx.moveTo(v0.x, v0.y);
            ctx.lineTo(v1.x, v1.y);
            ctx.stroke();
            if (wid > R * 0.3) {
              ctx.strokeStyle = "rgba(0,0,0,0.16)";
              ctx.lineWidth = Math.max(1, wid * 0.05);
              for (const sv of [-0.45, 0.45]) {
                const s0 = at(0.2, sv), s1 = at(0.8, sv * 0.8);
                ctx.beginPath();
                ctx.moveTo(s0.x, s0.y);
                ctx.lineTo(s1.x, s1.y);
                ctx.stroke();
              }
            }
            path(ctx, pts);
            ctx.strokeStyle = "rgba(0,0,0,0.5)";
            ctx.lineWidth = Math.max(1.2, R * 0.018);
            ctx.stroke();
          });
        }
      });
      const C = cfg.center;
      if (C && C.r > 0) {
        const pts = [];
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * TAU;
          pts.push(T(Math.cos(a) * R * C.r, Math.sin(a) * R * C.r));
        }
        path(ctx, pts);
        const m = T(0, 0);
        P.fill((cx) => {
          const g = cx.createRadialGradient(m.x - R * C.r * 0.3, m.y - R * C.r * 0.3, 0, m.x, m.y, R * C.r);
          g.addColorStop(0, shade(C.col, 1.05));
          g.addColorStop(1, shade(C.col2, 1));
          return g;
        }, h.t + 0.14);
        P.detail(() => {
          if (C.tex === "seeds") {
            for (let i = 0; i < 90; i++) {
              const rr = Math.sqrt(i / 90) * R * C.r * 0.92, a = i * 2.39996;
              const q = T(Math.cos(a) * rr, Math.sin(a) * rr);
              ctx.fillStyle = i % 3 ? "rgba(150,96,40,0.9)" : "rgba(20,10,4,0.9)";
              ctx.beginPath();
              ctx.arc(q.x, q.y, R * 0.025, 0, TAU);
              ctx.fill();
            }
          } else if (C.tex === "dots") {
            ctx.fillStyle = C.dot;
            for (let i = 0; i < 18; i++) {
              const a = (i / 18) * TAU, q = T(Math.cos(a) * R * C.r * 0.95, Math.sin(a) * R * C.r * 0.95);
              ctx.beginPath();
              ctx.arc(q.x, q.y, R * 0.03, 0, TAU);
              ctx.fill();
            }
          }
        });
      }
    };
  }
  const radial = (cfg) => ({ parts: radialParts(cfg), draw: radialDraw(cfg) });

  const DAISY = {
    layers: [{ n: 22, len: 1, wid: 0.14, shape: "round", cols: [[214, 214, 196], [248, 248, 242], [255, 255, 255]] }],
    center: { r: 0.27, col: [252, 206, 50], col2: [206, 140, 18], tex: "dots", dot: "rgba(255,236,140,0.9)" },
  };
  const SUNFLOWER = {
    layers: [
      { n: 22, len: 1, wid: 0.2, shape: "point", cols: [[196, 120, 8], [248, 190, 28], [255, 214, 60]] },
      { n: 22, len: 0.86, wid: 0.18, shape: "point", off: 0.5, cols: [[210, 130, 10], [252, 200, 40], [255, 224, 80]] },
    ],
    center: { r: 0.48, col: [96, 56, 20], col2: [44, 24, 8], tex: "seeds" },
  };
  const GERBERA = {
    layers: [
      { n: 26, len: 1, wid: 0.12, shape: "round", cols: [[214, 84, 18], [250, 124, 36], [255, 146, 60]] },
      { n: 20, len: 0.64, wid: 0.09, shape: "round", off: 0.5, cols: [[226, 104, 30], [255, 164, 78], [255, 186, 108]] },
    ],
    center: { r: 0.2, col: [80, 70, 24], col2: [40, 36, 12], tex: "dots", dot: "rgba(255,206,90,0.95)" },
  };
  const ANEMONE = {
    layers: [{ n: 6, len: 1, wid: 0.7, shape: "round", cols: [[176, 168, 214], [246, 244, 250], [255, 255, 255]] }],
    center: { r: 0.28, col: [44, 44, 64], col2: [22, 22, 34], tex: "dots", dot: "rgba(40,40,60,1)" },
  };
  const DAHLIA = {
    layers: [
      { n: 16, len: 1, wid: 0.22, shape: "point", cols: [[96, 10, 30], [160, 26, 54], [206, 60, 84]] },
      { n: 14, len: 0.8, wid: 0.22, shape: "point", off: 0.5, cols: [[90, 10, 28], [150, 24, 50], [200, 56, 80]], dim: 0.05 },
      { n: 12, len: 0.6, wid: 0.2, shape: "point", cols: [[84, 8, 26], [140, 22, 46], [190, 50, 74]], dim: 0.1 },
      { n: 10, len: 0.42, wid: 0.18, shape: "point", off: 0.5, cols: [[80, 8, 24], [130, 20, 42], [176, 44, 66]], dim: 0.14 },
      { n: 8, len: 0.26, wid: 0.15, shape: "point", cols: [[76, 8, 22], [120, 18, 40], [160, 40, 60]], dim: 0.18 },
    ],
    center: { r: 0.07, col: [120, 24, 40], col2: [80, 12, 28] },
  };
  const CARNATION = {
    layers: [
      { n: 10, len: 1, wid: 0.5, shape: "frill", cols: [[200, 84, 124], [240, 154, 184], [252, 204, 218]] },
      { n: 9, len: 0.8, wid: 0.48, shape: "frill", off: 0.5, cols: [[196, 80, 120], [238, 148, 180], [250, 198, 214]], dim: 0.06 },
      { n: 8, len: 0.58, wid: 0.44, shape: "frill", cols: [[190, 76, 114], [232, 140, 174], [248, 190, 208]], dim: 0.1 },
      { n: 6, len: 0.36, wid: 0.4, shape: "frill", off: 0.5, cols: [[180, 70, 108], [226, 132, 166], [244, 182, 202]], dim: 0.14 },
    ],
    center: { r: 0, col: [0, 0, 0], col2: [0, 0, 0] },
  };
  // ranunculus: many thin cupped petals in tight rings around a green eye
  const RANUNCULUS = {
    layers: [12, 11, 11, 10, 9, 8, 7].map((n, i) => ({
      n, len: 1 - i * 0.13, wid: 0.62 - i * 0.04, shape: "round", off: i % 2 ? 0.5 : 0, dim: i * 0.03,
      cols: [[214 - i * 6, 86, 60], [246 - i * 4, 136 - i * 4, 104], [255, 196 - i * 6, 168]],
    })),
    center: { r: 0.12, col: [168, 196, 96], col2: [110, 140, 60] },
  };
  const POPPY = {
    layers: [
      { n: 4, len: 1, wid: 1.25, shape: "frill", cols: [[150, 16, 18], [226, 44, 34], [250, 94, 64]] },
      { n: 4, len: 0.82, wid: 1.1, shape: "frill", off: 0.5, cols: [[140, 14, 16], [214, 38, 30], [244, 80, 56]], dim: 0.08 },
    ],
    center: { r: 0.24, col: [70, 60, 72], col2: [34, 28, 36], tex: "dots", dot: "rgba(170,180,120,0.95)" },
  };
  const COSMOS = {
    layers: [{ n: 8, len: 1, wid: 0.48, shape: "frill", cols: [[214, 110, 160], [242, 156, 196], [252, 196, 222]] }],
    center: { r: 0.2, col: [252, 200, 60], col2: [210, 140, 20], tex: "dots", dot: "rgba(255,236,140,0.9)" },
  };
  const FREESIA_FACE = {
    layers: [{ n: 6, len: 1, wid: 0.62, shape: "round", cols: [[230, 170, 40], [252, 212, 80], [255, 236, 150]] }],
    center: { r: 0.22, col: [244, 186, 40], col2: [214, 140, 20] },
  };
  const PEONY_GUARD = {
    layers: [{ n: 7, len: 1, wid: 0.66, shape: "frill", cols: [[200, 110, 134], [242, 176, 192], [252, 220, 228]] }],
    center: { r: 0, col: [0, 0, 0], col2: [0, 0, 0] },
  };

  // ---------- roses & rose-like (rose, ranunculus, peony) ----------
  const ROSE_COLS = {
    red: { deep: [64, 0, 10], mid: [176, 18, 36], lip: [250, 92, 102] },
    coral: { deep: [140, 44, 24], mid: [240, 118, 86], lip: [255, 196, 168] },
    blush: { deep: [150, 64, 86], mid: [236, 156, 176], lip: [252, 216, 224] },
    cream: { deep: [176, 170, 140], mid: [244, 240, 222], lip: [255, 255, 248] },
    pink: { deep: [214, 110, 140], mid: [250, 168, 192], lip: [255, 222, 232] },
  };
  const GARDENIA_GUARD = {
    layers: [{ n: 6, len: 1, wid: 0.7, shape: "round", cols: [[196, 196, 170], [246, 244, 230], [255, 255, 250]] }],
    center: { r: 0, col: [0, 0, 0], col2: [0, 0, 0] },
  };
  const roseKind = (col, extra) => ({
    parts: (rng) => ({ petals: F.rosePetals(rng), guard: extra ? radialParts(extra)(rng) : null }),
    draw(P, h) {
      if (extra) radialDraw(extra)(P, Object.assign({}, h, { p: h.p.guard, t: h.t - 0.02 }));
      F.rose(P, { x: h.x, y: h.y, R: h.R * (extra ? 0.74 : 1), tilt: h.tilt, rot: h.rot, t: h.t, col: ROSE_COLS[col], petals: h.p.petals });
      if (false) {
        // ranunculus: a small green eye
        P.detail(() => {
          const T = plane(h), q = T(0, 0);
          P.ctx.fillStyle = "rgba(120,160,70,0.95)";
          P.ctx.beginPath();
          P.ctx.ellipse(q.x, q.y - h.R * 0.12, h.R * 0.07, h.R * 0.07 * Math.cos(h.tilt), h.dir, 0, TAU);
          P.ctx.fill();
        });
      }
    },
  });

  // ---------- lilies ----------
  const lilyKind = {
    parts: (rng) => ({ b: F.bloomParts(rng, F.STYLES.lilyPink), spin: rng() * TAU }),
    draw(P, h) {
      F.bloom(P, Object.assign({}, h.p.b, { x: h.x, y: h.y, R: h.R * 1.1, tilt: Math.min(0.9, h.tilt + 0.15), rot: h.rot, spin: h.p.spin, t: h.t }), F.STYLES.lilyPink);
    },
  };
  const spiderKind = {
    parts(rng, R) {
      const st = F.STYLES.spiderLily, n = 5 + (rng() < 0.5 ? 1 : 0), off = rng() * TAU, fl = [];
      for (let k = 0; k < n; k++) {
        const a = off + (k / n) * TAU;
        fl.push({ b: F.bloomParts(rng, st), a, r: 0.32 + rng() * 0.1, tilt: 0.75 + rng() * 0.25, jr: (rng() - 0.5) * 0.4, spin: rng() * TAU, R: 0.66 + rng() * 0.12, depth: Math.sin(a) });
      }
      fl.push({ b: F.bloomParts(rng, st), a: 0, r: 0, tilt: 0.1 + rng() * 0.2, jr: (rng() - 0.5) * 0.8, spin: rng() * TAU, R: 0.64, depth: 0.2 });
      return { fl: fl.sort((x, y) => x.depth - y.depth) };
    },
    draw(P, h) {
      h.p.fl.forEach((f, j) => {
        const fx = h.x + Math.cos(f.a) * f.r * h.R, fy = h.y + Math.sin(f.a) * f.r * h.R * 0.7;
        const rot = f.r ? Math.atan2(-(fx - h.x), h.y - fy) + f.jr : f.jr;
        F.bloom(P, Object.assign({}, f.b, { x: fx, y: fy, R: h.R * f.R, tilt: f.tilt, rot, spin: f.spin, t: h.t + j * 0.01 }), F.STYLES.spiderLily);
      });
    },
  };

  // ---------- tulip ----------
  const TULIP_COLS = [[240, 118, 160], [246, 242, 232], [250, 210, 78], [236, 70, 70]];
  const tulipKind = {
    parts: (rng) => ({ col: TULIP_COLS[Math.floor(rng() * TULIP_COLS.length)] }),
    draw: (P, h) => F.tulip(P, { x: h.x, y: h.y + h.R * 0.55, R: h.R * 0.95, ang: h.lean, color: h.p.col, t: h.t }),
  };

  // ---------- chrysanthemum (golden spider mum) ----------
  const mumKind = {
    parts: (rng, R) => ({ petals: F.mumPetals(rng, R) }),
    draw: (P, h) => F.mum(P, { x: h.x, y: h.y, R: h.R, col: [214, 150, 30], sq: Math.cos(h.tilt), rot: h.dir + Math.PI / 2, t: h.t, petals: h.p.petals }),
  };

  // ---------- hydrangea: a dome of four-petal florets ----------
  const hydrangeaKind = {
    parts(rng) {
      const fl = [];
      for (let i = 0; i < 46; i++) {
        const r = Math.sqrt((i + 0.5) / 46) * 0.88, a = i * 2.39996 + rng() * 0.3;
        fl.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, rot: rng() * TAU, hue: rng(), s: 0.15 + rng() * 0.04 });
      }
      return { fl: fl.sort((a, b) => a.y - b.y) };
    },
    draw(P, h) {
      const ctx = P.ctx, T = plane(h), R = h.R, k = Math.cos(h.tilt);
      const disk = [];
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * TAU;
        disk.push(T(Math.cos(a) * R, Math.sin(a) * R));
      }
      path(ctx, disk);
      P.fill(rgb(30, 40, 78), h.t);
      for (const f of h.p.fl) {
        const c = T(f.x * R, f.y * R), fr = f.s * R;
        const col = [110 + f.hue * 70, 140 + f.hue * 20, 228 + f.hue * 20];
        const br = 0.78 + 0.3 * (0.5 - f.y * 0.5);
        for (let q = 0; q < 4; q++) {
          const a = f.rot + (q * Math.PI) / 2;
          ctx.beginPath();
          ctx.ellipse(c.x + Math.cos(a) * fr * 0.5, c.y + Math.sin(a) * fr * 0.5 * k, fr * 0.52, fr * 0.42 * k, a, 0, TAU);
          P.fill(shade(col, br * (q % 2 ? 0.92 : 1.04)), h.t + 0.04 + (1 - f.y) * 0.04);
        }
        P.detail(() => {
          ctx.fillStyle = "rgba(240,240,255,0.9)";
          ctx.beginPath();
          ctx.arc(c.x, c.y, fr * 0.14, 0, TAU);
          ctx.fill();
        });
      }
    },
  };

  // ---------- orchid: an arching spray of phalaenopsis ----------
  function orchidFloret(P, x, y, fr, t) {
    const ctx = P.ctx;
    const ell = (cx, cy, rx, ry, a, col, tt) => {
      ctx.beginPath();
      ctx.ellipse(x + cx * fr, y + cy * fr, rx * fr, ry * fr, a, 0, TAU);
      P.fill(col, tt);
      P.detail(() => {
        ctx.beginPath();
        ctx.ellipse(x + cx * fr, y + cy * fr, rx * fr, ry * fr, a, 0, TAU);
        ctx.strokeStyle = "rgba(0,0,0,0.45)";
        ctx.lineWidth = Math.max(1.2, fr * 0.03);
        ctx.stroke();
      });
    };
    const white = (k) => lin(x - fr, y - fr, x + fr, y + fr, [[0, rgb(255, 255, 255, k)], [1, rgb(236, 220, 236, k)]]);
    ell(0, -0.45, 0.17, 0.42, 0, white(0.92), t);
    ell(-0.4, 0.34, 0.15, 0.4, 0.9, white(0.9), t);
    ell(0.4, 0.34, 0.15, 0.4, -0.9, white(0.9), t);
    ell(-0.4, -0.02, 0.42, 0.34, -0.2, white(1.02), t + 0.03);
    ell(0.4, -0.02, 0.42, 0.34, 0.2, white(1.02), t + 0.03);
    ell(0, 0.24, 0.16, 0.16, 0, rgb(214, 60, 130), t + 0.06);
    ell(0, 0.04, 0.07, 0.09, 0, rgb(250, 214, 90), t + 0.07);
  }
  const orchidKind = {
    parts: (rng) => ({ n: 3 + (rng() < 0.6 ? 1 : 0), droop: 0.08 + rng() * 0.08 }),
    draw(P, h) {
      const ctx = P.ctx, fr = h.R * 0.72;
      const dx = Math.cos(h.dir), dy = Math.sin(h.dir);
      const pts = [];
      for (let i = 0; i < h.p.n; i++) pts.push({ x: h.x + dx * i * fr * 1.35, y: h.y + dy * i * fr * 1.35 + i * i * fr * h.p.droop * 2, s: 1 - i * 0.12 });
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (const q of pts) ctx.lineTo(q.x, q.y);
      P.stroke(rgb(96, 120, 60), h.t, Math.max(3, fr * 0.06));
      pts.forEach((q, i) => {
        if (i === pts.length - 1 && h.p.n > 3) {
          ctx.beginPath();
          ctx.ellipse(q.x, q.y, fr * 0.2, fr * 0.26, h.dir, 0, TAU);
          P.fill(rgb(236, 214, 226), h.t + 0.1);
        } else orchidFloret(P, q.x, q.y, fr * q.s, h.t + i * 0.03);
      });
    },
  };

  // ---------- calla lily: one ivory funnel ----------
  const callaKind = {
    parts: (rng) => ({ flip: rng() < 0.5 ? -1 : 1 }),
    draw(P, h) {
      const ctx = P.ctx, R = h.R, f = h.p.flip;
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(h.lean * 1.4);
      ctx.scale(f, 1);
      const spathe = () => {
        ctx.beginPath();
        ctx.moveTo(0, R * 0.75);
        ctx.bezierCurveTo(-R * 0.3, R * 0.3, -R * 0.55, -R * 0.1, -R * 0.42, -R * 0.42);
        ctx.bezierCurveTo(-R * 0.2, -R * 0.62, R * 0.05, -R * 0.78, R * 0.22, -R * 0.98);
        ctx.bezierCurveTo(R * 0.3, -R * 0.62, R * 0.5, -R * 0.3, R * 0.38, -R * 0.12);
        ctx.bezierCurveTo(R * 0.3, R * 0.2, R * 0.1, R * 0.4, 0, R * 0.75);
        ctx.closePath();
      };
      spathe();
      P.fill(lin(0, R * 0.75, 0, -R, [[0, rgb(150, 180, 110)], [0.3, rgb(236, 236, 214)], [1, rgb(255, 254, 246)]]), [0, R * 0.75, h.t, 0, -R, h.t + 0.12]);
      // the open throat
      ctx.beginPath();
      ctx.ellipse(-R * 0.02, -R * 0.36, R * 0.3, R * 0.17, -0.5, 0, TAU);
      P.fill(rgb(208, 206, 176), h.t + 0.08);
      ctx.beginPath();
      ctx.moveTo(-R * 0.02, -R * 0.26);
      ctx.lineTo(R * 0.05, -R * 0.6);
      P.stroke(rgb(250, 206, 60), h.t + 0.12, R * 0.08);
      P.detail(() => {
        spathe();
        ctx.strokeStyle = "rgba(0,0,0,0.55)";
        ctx.lineWidth = Math.max(1.5, R * 0.025);
        ctx.stroke();
      });
      ctx.restore();
    },
  };

  // ---------- iris: three standards up, three falls down ----------
  const irisKind = {
    parts: () => ({}),
    draw(P, h) {
      const ctx = P.ctx, R = h.R;
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(h.lean);
      const ell = (x, y, rx, ry, a, c0, c1, tt) => {
        ctx.beginPath();
        ctx.ellipse(x * R, y * R, rx * R, ry * R, a, 0, TAU);
        P.fill(lin(0, -R, 0, R, [[0, c0], [1, c1]]), tt);
        P.detail(() => {
          ctx.beginPath();
          ctx.ellipse(x * R, y * R, rx * R, ry * R, a, 0, TAU);
          ctx.strokeStyle = "rgba(0,0,0,0.5)";
          ctx.lineWidth = Math.max(1.2, R * 0.022);
          ctx.stroke();
        });
      };
      const std0 = rgb(160, 124, 232), std1 = rgb(110, 70, 196);
      const fal0 = rgb(110, 60, 196), fal1 = rgb(70, 30, 150);
      ell(-0.2, -0.42, 0.18, 0.4, -0.35, std0, std1, h.t);
      ell(0.2, -0.42, 0.18, 0.4, 0.35, std0, std1, h.t);
      ell(0, -0.5, 0.2, 0.46, 0, std0, std1, h.t + 0.02);
      ell(-0.42, 0.18, 0.4, 0.22, 0.55, fal0, fal1, h.t + 0.05);
      ell(0.42, 0.18, 0.4, 0.22, -0.55, fal0, fal1, h.t + 0.05);
      ell(0, 0.32, 0.24, 0.4, 0, fal0, fal1, h.t + 0.07);
      for (const [x, y, a] of [[-0.3, 0.12, 0.55], [0.3, 0.12, -0.55], [0, 0.18, 0]]) {
        ctx.beginPath();
        ctx.ellipse(x * R, y * R, R * 0.1, R * 0.045, a + Math.PI / 2 * (x ? 0 : 1), 0, TAU);
        P.fill(rgb(252, 206, 70), h.t + 0.1);
      }
      ctx.restore();
    },
  };

  // ---------- fillers ----------
  // lavender spike: {x, y, ang, L, t}
  function lavender(P, o) {
    const ctx = P.ctx, dx = Math.cos(o.ang), dy = Math.sin(o.ang);
    ctx.beginPath();
    ctx.moveTo(o.x, o.y);
    ctx.lineTo(o.x + dx * o.L, o.y + dy * o.L);
    P.stroke(rgb(100, 130, 80), [o.x, o.y, o.t, o.x + dx * o.L, o.y + dy * o.L, o.t + 0.08], 4);
    for (let i = 0; i < 22; i++) {
      const u = 0.4 + (0.6 * i) / 22, side = i % 2 ? 1 : -1;
      const s = o.L * 0.035 * (1.25 - u * 0.6);
      const cx = o.x + dx * o.L * u - dy * side * s * 0.6, cy = o.y + dy * o.L * u + dx * side * s * 0.6;
      ctx.beginPath();
      ctx.ellipse(cx, cy, s * 1.2, s * 0.8, o.ang, 0, TAU);
      P.fill(rgb(150 - u * 30, 110 - u * 30, 214, 0.9 + (i % 3) * 0.06), o.t + 0.06 + u * 0.08);
    }
  }
  // baby's breath cloud: {x, y, r, t, twigs: [{x, y, dots: [{x, y, s}]}]}
  function babysParts(rng) {
    return Array.from({ length: 7 }, () => {
      const a = rng() * TAU, d = 0.45 + rng() * 0.55;
      return { x: Math.cos(a) * d, y: Math.sin(a) * d * 0.8, dots: Array.from({ length: 4 + Math.floor(rng() * 4) }, () => ({ x: (rng() - 0.5) * 0.36, y: (rng() - 0.5) * 0.3, s: 0.6 + rng() * 0.5 })) };
    });
  }
  function babysBreath(P, o) {
    const ctx = P.ctx;
    for (const tw of o.twigs) {
      const ex = o.x + tw.x * o.r, ey = o.y + tw.y * o.r;
      ctx.beginPath();
      ctx.moveTo(o.x, o.y + o.r * 0.3);
      ctx.quadraticCurveTo(o.x + tw.x * o.r * 0.3, ey, ex, ey);
      P.stroke(rgb(130, 146, 110), o.t, 2.5);
      for (const d of tw.dots) {
        ctx.beginPath();
        ctx.arc(ex + d.x * o.r, ey + d.y * o.r, o.r * 0.075 * d.s, 0, TAU);
        P.fill(rgb(250, 250, 244, 0.85 + d.s * 0.15), o.t + 0.05);
      }
    }
  }

  // ---------- lily of the valley ----------
  // One raceme, as in a close-up: a stalk that hooks over at the top, plump
  // bells alternating left and right on curved pedicels, flared lobes that
  // flick outward, bright tops shading to grey underneath.
  // bell(): local space, attach point at (0, 0), y down, r = half width.
  function bell(P, x0, y0, r, t, rot) {
    const ctx = P.ctx;
    ctx.save();
    ctx.translate(x0, y0);
    ctx.rotate(rot || 0);
    const x = 0, y = 0;
    const pts = [];
    for (let i = 0; i <= 18; i++) {
      const a = Math.PI + (i / 18) * Math.PI;
      pts.push([Math.cos(a) * 1.02, 0.58 + Math.sin(a) * 0.8]);
    }
    pts.push([1.06, 0.74], [1.05, 0.93], [1.32, 0.97], [1.1, 1.13], [0.9, 1.2], [0.66, 1.34], [0.42, 1.26], [0.33, 1.38], [0.22, 1.27],
      [0, 1.37], [-0.22, 1.27], [-0.33, 1.38], [-0.42, 1.26], [-0.66, 1.34], [-0.9, 1.2], [-1.1, 1.13], [-1.32, 0.97], [-1.05, 0.93], [-1.06, 0.74]);
    const shape = () => path(ctx, pts.map(([u, v]) => ({ x: x + u * r, y: y + v * r })));
    // the dark mouth under the lobes
    ctx.beginPath();
    ctx.ellipse(x, y + r * 1.24, r * 0.72, r * 0.13, 0, 0, TAU);
    P.fill(rgb(70, 76, 66), t);
    shape();
    P.fill((cx) => {
      const g = cx.createRadialGradient(x + r * 0.35, y + r * 0.05, r * 0.05, x + r * 0.1, y + r * 0.45, r * 1.65);
      g.addColorStop(0, "rgb(255,255,255)");
      g.addColorStop(0.45, "rgb(246,247,244)");
      g.addColorStop(0.75, "rgb(192,197,190)");
      g.addColorStop(1, "rgb(108,114,108)");
      return g;
    }, t);
    P.detail(() => {
      // grooves between the lobes and a shadow band above the flare
      ctx.strokeStyle = "rgba(130,136,128,0.55)";
      ctx.lineWidth = Math.max(1, r * 0.05);
      for (const u of [-0.33, 0.33]) {
        ctx.beginPath();
        ctx.moveTo(x + u * r * 0.7, y + r * 0.3);
        ctx.quadraticCurveTo(x + u * r * 1.05, y + r * 0.9, x + u * r, y + r * 1.3);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(118,124,116,0.7)";
      ctx.lineWidth = Math.max(1, r * 0.1);
      ctx.beginPath();
      ctx.moveTo(x - r * 1.0, y + r * 0.98);
      ctx.quadraticCurveTo(x, y + r * 1.16, x + r * 1.0, y + r * 0.98);
      ctx.stroke();
      shape();
      ctx.strokeStyle = "rgba(0,0,0,0.3)";
      ctx.lineWidth = Math.max(1, r * 0.04);
      ctx.stroke();
      // yellow-green pistil peeking out
      ctx.fillStyle = "rgb(214,222,120)";
      ctx.beginPath();
      ctx.ellipse(x + r * 0.06, y + r * 1.33, r * 0.08, r * 0.1, 0, 0, TAU);
      ctx.fill();
    });
    ctx.restore();
  }
  const valleyKind = {
    parts: (rng) => ({
      n: 6 + Math.floor(rng() * 2),
      flip: rng() < 0.5 ? -1 : 1,
      jit: Array.from({ length: 8 }, () => [(rng() - 0.5) * 0.12, 0.9 + rng() * 0.16]),
    }),
    draw(P, h) {
      const ctx = P.ctx, R = h.R, p = h.p, r0 = R * 0.36;
      const sx = Math.abs(Math.cos(h.dir)) > 0.3 && h.tilt > 0.2 ? -Math.sign(Math.cos(h.dir)) : p.flip;
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(h.lean * 0.7);
      ctx.scale(sx, 1);
      // stalk: up from below, hooking over to the left at the top
      const stalk = (u) => {
        if (u < 0.82) {
          const k = u / 0.82;
          return { x: R * (0.06 * Math.sin(k * 3) + 0.05 * k), y: R * (1.9 - 3.0 * k) };
        }
        const k = (u - 0.82) / 0.18, a = k * Math.PI * 0.85;
        return { x: R * (0.11 - 0.28 * (1 - Math.cos(a)) - 0.05 * k), y: R * (-1.1 - 0.3 * Math.sin(a)) };
      };
      const stem = F.lin(0, R * 1.9, 0, -R * 1.4, [[0, rgb(70, 110, 52)], [1, rgb(170, 206, 100)]]);
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const q = stalk(i / 40);
        i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y);
      }
      P.stroke(stem, [0, R * 1.9, h.t, 0, -R * 1.4, h.t + 0.08], Math.max(3, R * 0.055));
      // bells, top (on the hook) to bottom
      for (let i = 0; i < p.n; i++) {
        const top = i === 0;
        const u = top ? 1 : 0.8 - (i - 1) * (0.62 / Math.max(1, p.n - 2));
        const s = top ? stalk(1) : stalk(u);
        const side = top ? -1 : i % 2 ? 1 : -1;
        const [jx, js] = p.jit[i];
        const r = r0 * js * (top ? 0.9 : 1);
        const reach = top ? r * 0.25 : r * (1.05 + jx);
        const end = { x: s.x + side * reach, y: s.y + (top ? r * 0.45 : r * 0.6) };
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.quadraticCurveTo(s.x + side * reach * 0.9, s.y - r * 0.35, end.x, end.y);
        P.stroke(rgb(160, 198, 96), h.t + 0.05, Math.max(2, r * 0.12));
        bell(P, end.x, end.y, r, h.t + 0.07 + i * 0.015, side * (top ? 0.12 : 0.2));
      }
      ctx.restore();
    },
  };

  // ---------- freesia: golden trumpets along an arching stem ----------
  const freesiaKind = {
    parts: (rng) => ({ n: 5 + Math.floor(rng() * 2), flip: rng() < 0.5 ? -1 : 1, faces: Array.from({ length: 7 }, () => radialParts(FREESIA_FACE)(rng)) }),
    draw(P, h) {
      const ctx = P.ctx, R = h.R, p = h.p;
      const sx = Math.abs(Math.cos(h.dir)) > 0.3 && h.tilt > 0.2 ? Math.sign(Math.cos(h.dir)) : p.flip;
      const p0 = { x: h.x - sx * R * 0.5, y: h.y + R * 0.9 }, c = { x: h.x - sx * R * 0.3, y: h.y - R * 0.3 }, p1 = { x: h.x + sx * R * 1.1, y: h.y - R * 0.25 };
      const B = (u) => ({ x: (1 - u) * (1 - u) * p0.x + 2 * u * (1 - u) * c.x + u * u * p1.x, y: (1 - u) * (1 - u) * p0.y + 2 * u * (1 - u) * c.y + u * u * p1.y });
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.quadraticCurveTo(c.x, c.y, p1.x, p1.y);
      P.stroke(rgb(104, 140, 70), [p0.x, p0.y, h.t, p1.x, p1.y, h.t + 0.06], Math.max(3, R * 0.05));
      for (let i = 0; i < p.n; i++) {
        const u = 0.4 + (0.6 * i) / (p.n - 1), q = B(u), last = i >= p.n - 2;
        const r = R * (last ? 0.16 : 0.36 - i * 0.03);
        const top = { x: q.x + sx * r * 0.2, y: q.y - r * 1.3 };
        ctx.beginPath();
        ctx.moveTo(q.x, q.y);
        ctx.quadraticCurveTo(q.x - sx * r * 0.1, q.y - r * 0.7, top.x, top.y);
        P.stroke(rgb(236, 200, 90), h.t + 0.05, Math.max(2, r * 0.35));
        if (last) {
          ctx.beginPath();
          ctx.ellipse(top.x, top.y, r * 0.55, r * 0.9, sx * 0.3, 0, TAU);
          P.fill(rgb(206, 214, 110), h.t + 0.08);
        } else radialDraw(FREESIA_FACE)(P, { x: top.x, y: top.y, R: r, tilt: 0.5, dir: -Math.PI / 2, t: h.t + 0.07 + i * 0.01, p: p.faces[i] });
      }
    },
  };

  // ---------- sweet pea: ruffled pastel florets up a short stem ----------
  const PEA_COLS = [[244, 168, 196], [206, 176, 236], [250, 246, 240], [248, 170, 150]];
  const sweetPeaKind = {
    parts: (rng) => ({ col: PEA_COLS[Math.floor(rng() * PEA_COLS.length)], n: 3 + (rng() < 0.5 ? 1 : 0), flip: rng() < 0.5 ? -1 : 1, ph: rng() * 6 }),
    draw(P, h) {
      const ctx = P.ctx, R = h.R, p = h.p, c = p.col;
      ctx.beginPath();
      ctx.moveTo(h.x, h.y + R * 1.0);
      ctx.quadraticCurveTo(h.x + p.flip * R * 0.2, h.y, h.x - p.flip * R * 0.1, h.y - R * 0.9);
      P.stroke(rgb(110, 150, 80), h.t, Math.max(3, R * 0.04));
      for (let i = 0; i < p.n; i++) {
        const side = i % 2 ? 1 : -1, r = R * (0.42 - i * 0.05);
        const x = h.x + side * p.flip * R * 0.28, y = h.y + R * 0.55 - i * R * 0.5;
        // the big ruffled standard petal
        const pts = [];
        for (let k = 0; k <= 30; k++) {
          const a = Math.PI * 1.05 + (k / 30) * Math.PI * 0.9;
          const rr = r * (1 + 0.08 * Math.sin(k * 1.9 + p.ph + i));
          pts.push({ x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr * 0.9 });
        }
        pts.push({ x: x + r * 0.15, y: y + r * 0.2 }, { x: x - r * 0.15, y: y + r * 0.2 });
        path(ctx, pts);
        P.fill(lin(x, y - r, x, y + r * 0.2, [[0, shade(c, 1.05)], [0.7, shade(c, 0.95)], [1, shade(c, 0.75)]]), h.t + i * 0.02);
        P.detail(() => {
          path(ctx, pts);
          ctx.strokeStyle = "rgba(0,0,0,0.45)";
          ctx.lineWidth = Math.max(1.2, r * 0.04);
          ctx.stroke();
          ctx.strokeStyle = "rgba(255,255,255,0.35)";
          for (const a of [-0.5, 0, 0.5]) {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + Math.sin(a) * r * 0.8, y - Math.cos(a) * r * 0.75);
            ctx.stroke();
          }
        });
        // two wing petals and the keel
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.ellipse(x + s * r * 0.32, y + r * 0.22, r * 0.34, r * 0.26, s * 0.5, 0, TAU);
          P.fill(shade(c, 0.85), h.t + i * 0.02 + 0.02);
        }
        ctx.beginPath();
        ctx.ellipse(x, y + r * 0.34, r * 0.14, r * 0.2, 0, 0, TAU);
        P.fill(shade(c, 0.7), h.t + i * 0.02 + 0.03);
      }
    },
  };

  const KINDS = {
    rose: roseKind("red"),
    "pink-rose": roseKind("pink"),
    peony: roseKind("blush", PEONY_GUARD),
    ranunculus: radial(RANUNCULUS),
    gardenia: roseKind("cream", GARDENIA_GUARD),
    poppy: radial(POPPY),
    cosmos: radial(COSMOS),
    freesia: freesiaKind,
    "sweet-pea": sweetPeaKind,
    carnation: radial(CARNATION),
    tulip: tulipKind,
    sunflower: radial(SUNFLOWER),
    daisy: radial(DAISY),
    gerbera: radial(GERBERA),
    dahlia: radial(DAHLIA),
    hydrangea: hydrangeaKind,
    lily: lilyKind,
    orchid: orchidKind,
    calla: callaKind,
    iris: irisKind,
    "spider-lily": spiderKind,
    anemone: radial(ANEMONE),
    "lily-of-the-valley": valleyKind,
    chrysanthemum: mumKind,
  };

  // ---------- wrap with texture ----------
  // o: {x, y (top centre), w, h, color, texture, part: back|front, t}
  function hash(i) {
    const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  }
  function wrapPaper(P, o) {
    const ctx = P.ctx, c = o.color, t = o.t == null ? 0.06 : o.t, clear = o.texture === "clear";
    const bw = o.w * 0.28;
    const fillCol = (k) => (clear ? `rgba(${c[0]},${c[1]},${c[2]},${0.16 * k})` : rgb(c[0], c[1], c[2], k));
    if (o.part === "back") {
      path(ctx, [
        { x: o.x - o.w / 2, y: o.y }, { x: o.x, y: o.y - o.h * 0.08 }, { x: o.x + o.w / 2, y: o.y },
        { x: o.x + bw / 2, y: o.y + o.h }, { x: o.x - bw / 2, y: o.y + o.h },
      ]);
      P.fill(lin(o.x - o.w / 2, 0, o.x + o.w / 2, 0, [[0, fillCol(0.5)], [0.5, fillCol(0.72)], [1, fillCol(0.45)]]), t);
      return;
    }
    const top = o.y + o.h * 0.14;
    const pts = [
      { x: o.x - o.w * 0.48, y: top }, { x: o.x - o.w * 0.1, y: top + o.h * 0.1 }, { x: o.x, y: top + o.h * 0.2 },
      { x: o.x + o.w * 0.12, y: top + o.h * 0.08 }, { x: o.x + o.w * 0.48, y: top - o.h * 0.02 },
      { x: o.x + bw / 2, y: o.y + o.h }, { x: o.x - bw / 2, y: o.y + o.h },
    ];
    path(ctx, pts);
    P.fill(lin(o.x - o.w / 2, 0, o.x + o.w / 2, 0, [[0, fillCol(0.7)], [0.35, fillCol(1.05)], [0.7, fillCol(0.92)], [1, fillCol(0.62)]]), t);
    P.detail(() => {
      ctx.save();
      path(ctx, pts);
      ctx.clip();
      const x0 = o.x - o.w / 2, y0 = top - o.h * 0.05;
      if (o.texture === "speckle") {
        for (let i = 0; i < 260; i++) {
          ctx.fillStyle = hash(i * 3) < 0.5 ? "rgba(90,60,30,0.55)" : "rgba(240,214,170,0.5)";
          ctx.fillRect(x0 + hash(i) * o.w, y0 + hash(i + 999) * o.h, 4, 4);
        }
      } else if (o.texture === "news") {
        ctx.strokeStyle = "rgba(40,40,40,0.6)";
        ctx.lineWidth = 5;
        for (let r = 0; r < 40; r++) {
          for (let col = 0; col < 4; col++) {
            const cx = x0 + 20 + col * (o.w / 4), w = (o.w / 4 - 30) * (0.6 + hash(r * 7 + col) * 0.4);
            ctx.beginPath();
            ctx.moveTo(cx, y0 + r * 22);
            ctx.lineTo(cx + w, y0 + r * 22 - 6);
            ctx.stroke();
          }
        }
      } else if (o.texture === "weave") {
        ctx.strokeStyle = "rgba(120,100,70,0.45)";
        ctx.lineWidth = 3;
        for (let i = -40; i < 40; i++) {
          ctx.beginPath();
          ctx.moveTo(o.x + i * 16, y0);
          ctx.lineTo(o.x + i * 16 + o.h * 0.3, y0 + o.h);
          ctx.moveTo(o.x + i * 16, y0);
          ctx.lineTo(o.x + i * 16 - o.h * 0.3, y0 + o.h);
          ctx.stroke();
        }
      } else if (o.texture === "soft") {
        ctx.strokeStyle = `rgba(${Math.min(255, c[0] + 40)},${Math.min(255, c[1] + 40)},${Math.min(255, c[2] + 40)},0.7)`;
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(o.x - o.w * 0.46, top + o.h * 0.08);
        ctx.quadraticCurveTo(o.x - o.w * 0.1, top + o.h * 0.3, o.x + o.w * 0.44, top + o.h * 0.06);
        ctx.stroke();
      } else if (clear) {
        ctx.strokeStyle = "rgba(255,255,255,0.55)";
        ctx.lineWidth = 6;
        for (const f of [-0.3, -0.05, 0.22]) {
          ctx.beginPath();
          ctx.moveTo(o.x + o.w * f, top + o.h * 0.15);
          ctx.lineTo(o.x + o.w * f * 0.4 + 20, top + o.h * 0.55);
          ctx.stroke();
        }
      }
      ctx.restore();
      ctx.strokeStyle = clear ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.35)";
      ctx.lineWidth = 3;
      for (const f of [-0.25, 0.05, 0.3]) {
        ctx.beginPath();
        ctx.moveTo(o.x + o.w * f, top + o.h * 0.1);
        ctx.lineTo(o.x + bw * f * 0.6, o.y + o.h);
        ctx.stroke();
      }
      path(ctx, pts);
      ctx.strokeStyle = clear ? "rgba(230,245,255,0.6)" : "rgba(0,0,0,0.6)";
      ctx.stroke();
    });
  }

  // ---------- ribbons ----------
  // o: {x, y, color, edge?, style: bow|tails|twine|lace, sheen, s (scale), t}
  function bow(P, o) {
    if (o.style === "twine") return F.twine(P, { x: o.x, y: o.y, w: 100 * (o.s || 1), t: o.t });
    const ctx = P.ctx, c = o.color, t = o.t == null ? 0.12 : o.t, s = o.s || 1, sh = o.sheen == null ? 1 : o.sheen;
    const sat = (x0, x1) => lin(x0, 0, x1, 0, [
      [0, rgb(c[0], c[1], c[2], 1 - 0.45 * sh)], [0.3, rgb(c[0], c[1], c[2], 1 - 0.08 * sh)], [0.5, rgb(c[0], c[1], c[2], 1 + 0.12 * sh)],
      [0.75, rgb(c[0], c[1], c[2], 1 - 0.12 * sh)], [1, rgb(c[0], c[1], c[2], 1 - 0.5 * sh)],
    ]);
    const edge = (fn) => P.detail(() => {
      fn();
      ctx.strokeStyle = o.edge ? rgb(o.edge[0], o.edge[1], o.edge[2]) : "rgba(0,0,0,0.45)";
      ctx.lineWidth = o.edge ? 5 : 2.5;
      ctx.stroke();
      if (o.style === "lace") {
        ctx.setLineDash([3, 9]);
        ctx.strokeStyle = "rgba(150,150,140,0.9)";
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.setLineDash([]);
      }
    });
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.scale(s, s);
    // band around the stems
    const band = () => {
      ctx.beginPath();
      ctx.moveTo(-58, -26);
      ctx.quadraticCurveTo(0, -12, 58, -26);
      ctx.lineTo(61, 28);
      ctx.quadraticCurveTo(0, 42, -61, 28);
      ctx.closePath();
    };
    band();
    P.fill(sat(-61, 61), t);
    edge(band);
    const tailLen = o.style === "tails" ? 260 : 120;
    for (const sg of [-1, 1]) {
      const tail = () => {
        ctx.beginPath();
        ctx.moveTo(sg * -4, 0);
        ctx.bezierCurveTo(sg * 20, tailLen * 0.3, sg * -10, tailLen * 0.6, sg * 40, tailLen);
        ctx.lineTo(sg * 58, tailLen - 18);
        ctx.bezierCurveTo(sg * 14, tailLen * 0.6, sg * 44, tailLen * 0.3, sg * 14, 0);
        ctx.closePath();
      };
      tail();
      P.fill(sat(sg < 0 ? -58 : 0, sg < 0 ? 0 : 58), t);
      edge(tail);
    }
    if (o.style !== "tails") {
      for (const sg of [-1, 1]) {
        const loop = () => {
          ctx.beginPath();
          ctx.moveTo(0, -1);
          ctx.bezierCurveTo(sg * 30, -48, sg * 102, -68, sg * 112, -31);
          ctx.bezierCurveTo(sg * 118, 5, sg * 45, 15, 0, -1);
          ctx.closePath();
        };
        loop();
        P.fill(sg < 0 ? sat(-112, 0) : sat(0, 112), t);
        edge(loop);
      }
    }
    ctx.beginPath();
    ctx.ellipse(0, 0, 17, 15, 0, 0, TAU);
    P.fill(sat(-17, 17), t);
    ctx.restore();
  }

  // ---------- gifts ----------
  function ell(P, x, y, rx, ry, a, fill, t, stroke) {
    const ctx = P.ctx;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, a, 0, TAU);
    P.fill(fill, t);
    if (stroke !== false) P.detail(() => {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, a, 0, TAU);
      ctx.strokeStyle = "rgba(0,0,0,0.45)";
      ctx.lineWidth = 2.5;
      ctx.stroke();
    });
  }
  const fur = (x, y, r, c) => (ctx) => {
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.1);
    g.addColorStop(0, rgb(c[0], c[1], c[2], 1.2));
    g.addColorStop(1, rgb(c[0], c[1], c[2], 0.72));
    return g;
  };

  // teddy: {x, y (bottom centre), h, t}
  function teddy(P, o) {
    const h = o.h, x = o.x, y = o.y, t = o.t;
    const C = [182, 128, 78], L = [232, 196, 152], D = [60, 34, 18];
    const E = (cx, cy, rx, ry, a, col, tt) => ell(P, x + cx * h, y + cy * h, rx * h, ry * h, a, fur(x + cx * h, y + cy * h, Math.max(rx, ry) * h, col), tt);
    E(-0.2, -0.1, 0.15, 0.11, 0, C, t);
    E(0.2, -0.1, 0.15, 0.11, 0, C, t);
    E(0, -0.33, 0.27, 0.29, 0, C, t + 0.02);
    E(0, -0.3, 0.16, 0.18, 0, L, t + 0.03);
    E(-0.27, -0.38, 0.09, 0.17, 0.5, C, t + 0.03);
    E(0.27, -0.38, 0.09, 0.17, -0.5, C, t + 0.03);
    E(-0.23, -0.07, 0.08, 0.07, 0, L, t + 0.03);
    E(0.23, -0.07, 0.08, 0.07, 0, L, t + 0.03);
    E(-0.17, -0.92, 0.085, 0.085, 0, C, t + 0.04);
    E(0.17, -0.92, 0.085, 0.085, 0, C, t + 0.04);
    E(-0.17, -0.92, 0.045, 0.045, 0, L, t + 0.05);
    E(0.17, -0.92, 0.045, 0.045, 0, L, t + 0.05);
    E(0, -0.73, 0.23, 0.21, 0, C, t + 0.05);
    E(0, -0.66, 0.1, 0.075, 0, L, t + 0.06);
    ell(P, x, y - 0.69 * h, 0.035 * h, 0.025 * h, 0, rgb(D[0] + 20, D[1] + 10, D[2] + 6), t + 0.07, false);
    for (const s of [-1, 1]) ell(P, x + s * 0.08 * h, y - 0.77 * h, 0.024 * h, 0.024 * h, 0, rgb(30, 20, 14), t + 0.07, false);
    bow(P, { x, y: y - 0.53 * h, color: [214, 40, 60], style: "bow", s: h / 900, t: t + 0.08 });
  }

  // chocolates: {x, y (bottom centre), w, variant: s|l, t}
  function chocolates(P, o) {
    const ctx = P.ctx, w = o.w, x = o.x, y = o.y, t = o.t;
    if (o.variant === "l") {
      const heart = () => {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.bezierCurveTo(x - w * 0.55, y - w * 0.32, x - w * 0.55, y - w * 0.9, x, y - w * 0.66);
        ctx.bezierCurveTo(x + w * 0.55, y - w * 0.9, x + w * 0.55, y - w * 0.32, x, y);
        ctx.closePath();
      };
      heart();
      P.fill(lin(x - w / 2, y - w, x + w / 2, y, [[0, rgb(236, 60, 80)], [1, rgb(150, 16, 36)]]), t);
      P.detail(() => {
        heart();
        ctx.strokeStyle = "rgb(230,190,100)";
        ctx.lineWidth = 6;
        ctx.stroke();
      });
      ctx.beginPath();
      ctx.moveTo(x - w * 0.42, y - w * 0.62);
      ctx.lineTo(x + w * 0.2, y - w * 0.08);
      P.stroke(rgb(232, 196, 104), t + 0.02, 14);
      bow(P, { x: x - w * 0.2, y: y - w * 0.42, color: [232, 196, 104], style: "bow", s: w / 520, t: t + 0.03 });
      return;
    }
    const bh = w * 0.34, top = y - bh, d = w * 0.22;
    // lid leaning behind
    path(ctx, [{ x: x - w * 0.46, y: top - d }, { x: x + w * 0.5, y: top - d }, { x: x + w * 0.56, y: top - d - w * 0.5 }, { x: x - w * 0.38, y: top - d - w * 0.52 }]);
    P.fill(lin(x - w / 2, 0, x + w / 2, 0, [[0, rgb(190, 150, 70)], [1, rgb(236, 200, 110)]]), t);
    // inside of the box, seen from above
    path(ctx, [{ x: x - w / 2, y: top }, { x: x + w / 2, y: top }, { x: x + w * 0.44, y: top - d }, { x: x - w * 0.44, y: top - d }]);
    P.fill(rgb(70, 40, 24), t + 0.01);
    const cols = [[120, 70, 40], [236, 226, 206], [222, 140, 150]];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const yy = top - d * (0.82 - r * 0.3), sx = w * (0.86 - r * 0.04) / 3;
      ell(P, x + (c - 1) * sx, yy, sx * 0.36, d * 0.17, 0, fur(x + (c - 1) * sx, yy, sx * 0.36, cols[(r + c) % 3]), t + 0.03);
    }
    // front face with a gold band
    ctx.beginPath();
    ctx.rect(x - w / 2, top, w, bh);
    P.fill(lin(x - w / 2, 0, x + w / 2, 0, [[0, rgb(90, 50, 30)], [0.5, rgb(130, 80, 46)], [1, rgb(80, 44, 26)]]), t);
    ctx.beginPath();
    ctx.rect(x - w / 2, top + bh * 0.38, w, bh * 0.24);
    P.fill(rgb(226, 188, 100), t + 0.02);
  }

  // gift bag: {x, y (bottom centre), w, h, t}
  function giftBag(P, o) {
    const ctx = P.ctx, x = o.x, y = o.y, w = o.w, h = o.h, t = o.t;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x + s * w * 0.18 - w * 0.12, y - h);
      ctx.bezierCurveTo(x + s * w * 0.18 - w * 0.12, y - h * 1.45, x + s * w * 0.18 + w * 0.12, y - h * 1.45, x + s * w * 0.18 + w * 0.12, y - h);
      P.stroke(rgb(130, 96, 60), t, 7);
    }
    for (const [dx, col] of [[-0.18, [250, 220, 230]], [0.05, [255, 255, 255]], [0.22, [240, 190, 206]]]) {
      path(ctx, [{ x: x + (dx - 0.16) * w, y: y - h * 0.98 }, { x: x + dx * w, y: y - h * 1.28 }, { x: x + (dx + 0.17) * w, y: y - h * 0.98 }]);
      P.fill(rgb(col[0], col[1], col[2], 0.9), t + 0.02);
    }
    path(ctx, [{ x: x - w / 2, y: y - h }, { x: x + w * 0.36, y: y - h }, { x: x + w * 0.4, y }, { x: x - w * 0.46, y }]);
    P.fill(lin(x - w / 2, 0, x + w / 2, 0, [[0, rgb(160, 120, 76)], [0.6, rgb(206, 166, 112)], [1, rgb(180, 140, 90)]]), t);
    path(ctx, [{ x: x + w * 0.36, y: y - h }, { x: x + w * 0.5, y: y - h * 0.96 }, { x: x + w * 0.52, y }, { x: x + w * 0.4, y }]);
    P.fill(rgb(140, 104, 66), t);
    P.detail(() => {
      ctx.strokeStyle = "rgba(0,0,0,0.5)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - w / 2, y - h * 0.86);
      ctx.lineTo(x + w * 0.36, y - h * 0.86);
      ctx.stroke();
      ctx.fillStyle = "rgba(240,200,200,0.9)";
      ctx.font = `italic ${w * 0.12}px Georgia, serif`;
      ctx.fillText("♥", x - w * 0.07, y - h * 0.45);
    });
  }

  // butterfly: {x, y, s, ang, t}
  function butterfly(P, o) {
    const ctx = P.ctx, s = o.s, t = o.t;
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.ang || 0);
    const blue = (x0, x1) => lin(x0, -s, x1, s, [[0, rgb(20, 60, 160)], [0.5, rgb(60, 150, 250)], [1, rgb(140, 210, 255)]]);
    for (const sg of [-1, 1]) {
      ell(P, sg * s * 0.55, -s * 0.3, s * 0.55, s * 0.42, sg * -0.5, blue(0, sg * s), t);
      ell(P, sg * s * 0.4, s * 0.38, s * 0.36, s * 0.3, sg * 0.6, blue(0, sg * s), t + 0.01);
      P.detail(() => {
        ctx.fillStyle = "rgba(255,255,255,0.85)";
        for (const [dx, dy] of [[0.85, -0.45], [0.7, -0.65], [0.6, 0.55]]) {
          ctx.beginPath();
          ctx.arc(sg * s * dx, s * dy, s * 0.05, 0, TAU);
          ctx.fill();
        }
      });
    }
    ell(P, 0, 0, s * 0.07, s * 0.5, 0, rgb(70, 50, 40), t + 0.02, false);
    for (const sg of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.45);
      ctx.quadraticCurveTo(sg * s * 0.1, -s * 0.85, sg * s * 0.3, -s * 0.95);
      P.stroke(rgb(110, 90, 80), t + 0.02, Math.max(2, s * 0.03));
    }
    ctx.restore();
  }

  // pearl pin: {x, y, r, t}
  function pearl(P, o) {
    ell(P, o.x, o.y, o.r, o.r, 0, (ctx) => {
      const g = ctx.createRadialGradient(o.x - o.r * 0.35, o.y - o.r * 0.35, o.r * 0.1, o.x, o.y, o.r);
      g.addColorStop(0, "rgb(255,255,255)");
      g.addColorStop(1, "rgb(196,190,178)");
      return g;
    }, o.t, false);
  }

  // occasion banner pick: {x0, y0 (stick base), x1, y1 (top), color, t}
  const BANNER_RGB = { bday: [244, 196, 70], love: [236, 80, 110], congrats: [160, 110, 230], thanks: [150, 190, 140], well: [120, 190, 240] };
  function banner(P, o) {
    const ctx = P.ctx, c = BANNER_RGB[o.variant] || BANNER_RGB.bday;
    ctx.beginPath();
    ctx.moveTo(o.x0, o.y0);
    ctx.lineTo(o.x1, o.y1);
    P.stroke(rgb(214, 196, 156), [o.x0, o.y0, o.t, o.x1, o.y1, o.t + 0.04], 7);
    const flag = () => path(ctx, [{ x: o.x1, y: o.y1 }, { x: o.x1 - 170, y: o.y1 + 30 }, { x: o.x1 - 150, y: o.y1 + 58 }, { x: o.x1 - 170, y: o.y1 + 86 }, { x: o.x1, y: o.y1 + 92 }]);
    flag();
    P.fill(lin(o.x1 - 170, 0, o.x1, 0, [[0, rgb(c[0], c[1], c[2], 0.8)], [1, rgb(c[0], c[1], c[2], 1.1)]]), o.t + 0.05);
    P.detail(() => {
      flag();
      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.setLineDash([4, 10]);
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.setLineDash([]);
    });
  }

  Object.assign(F, { plane, KINDS, lavender, babysParts, babysBreath, wrapPaper, bow, teddy, chocolates, giftBag, butterfly, pearl, banner, BANNER_RGB });
})(typeof window !== "undefined" ? window : globalThis);
