/*
 * Flora: shared drawing primitives for bouquets.
 * Every function draws through a painter P (see ascii-engine.js), so the
 * same call paints both the colour pass and the time pass.
 */
(function (root) {
  "use strict";

  const rgb = (r, g, b, k = 1) =>
    `rgb(${Math.round(Math.min(255, r * k))},${Math.round(Math.min(255, g * k))},${Math.round(Math.min(255, b * k))})`;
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
  const LIGHT = (() => {
    const v = [-0.35, 0.55, 0.76], m = Math.hypot(...v);
    return v.map((x) => x / m);
  })();
  const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  // ---------- leaves & buds ----------
  // l: {x, y, ang, L, W, bend, shade, t}
  function leaf(P, l) {
    const ctx = P.ctx;
    const dx = Math.cos(l.ang), dy = Math.sin(l.ang), px = -dy, py = dx;
    const pt = (u, v) => {
      const s = l.L * u, b = l.bend * l.L * u * u;
      const w = l.W * 0.5 * Math.sin(Math.PI * Math.pow(u, 0.6)) * v;
      return { x: l.x + dx * s + px * (b + w), y: l.y + dy * s + py * (b + w) };
    };
    const N = 18, pts = [];
    for (let i = 0; i <= N; i++) pts.push(pt(i / N, -1));
    for (let i = N; i >= 0; i--) pts.push(pt(i / N, 1));
    path(ctx, pts);
    const a = pt(0, 0), b = pt(1, 0), k = l.shade == null ? 1 : l.shade;
    P.fill(
      lin(a.x, a.y, b.x, b.y, [[0, rgb(36, 72, 30, k)], [0.5, rgb(72, 122, 50, k)], [1, rgb(106, 156, 70, k)]]),
      [a.x, a.y, l.t, b.x, b.y, l.t + 0.08]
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
      ctx.strokeStyle = "rgba(172,212,122,0.38)";
      ctx.lineWidth = 2.2;
      ctx.stroke();
    });
  }

  // b: {x, y, ang, L, W, bend, t, tip?: css colour of the tip}
  function bud(P, b) {
    const ctx = P.ctx;
    const dx = Math.cos(b.ang), dy = Math.sin(b.ang), px = -dy, py = dx;
    const pt = (u, v) => {
      const s = b.L * u, bend = (b.bend || 0) * b.L * u * u;
      const w = ((b.W * 0.5 * Math.pow(u, 0.55) * Math.pow(1 - u, 0.5)) / 0.483) * v;
      return { x: b.x + dx * s + px * (bend + w), y: b.y + dy * s + py * (bend + w) };
    };
    const N = 18, pts = [];
    for (let i = 0; i <= N; i++) pts.push(pt(i / N, -1));
    for (let i = N; i >= 0; i--) pts.push(pt(i / N, 1));
    path(ctx, pts);
    const a = pt(0, 0), tip = pt(1, 0);
    P.fill(
      lin(a.x, a.y, tip.x, tip.y, [
        [0, rgb(68, 112, 44)], [0.38, rgb(140, 182, 92)], [0.78, rgb(212, 228, 176)], [1, b.tip || rgb(236, 241, 216)],
      ]),
      [a.x, a.y, b.t, tip.x, tip.y, b.t + 0.1]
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

  // ---------- six-tepal flowers (lilies, alstroemeria) ----------
  const STYLES = {
    lilyWhite: {
      outerW: 0.22, innerW: 0.3, innerL: 0.96, cup: 0.85, curl: 0.72, shapeP: 0.8, throatR: 0.2,
      light: [0.5, 0.5],
      throat: [rgb(140, 178, 82), rgb(212, 228, 168)],
      front: (br, inner, f) => {
        const w = mixc([255, 255, 255], [255, 247, 228], (f.warm || 0) * 0.7);
        return [
          [0, rgb(132, 168, 82, br)], [0.18, rgb(204, 220, 158, br)], [0.4, rgb(w[0], w[1], w[2], br * 0.96)],
          [0.82, rgb(w[0], w[1], w[2], br)], [1, rgb(w[0], w[1], w[2], br * 0.88)],
        ];
      },
      back: (br) => [[0, rgb(105, 140, 66, br)], [0.35, rgb(182, 204, 146, br)], [1, rgb(222, 230, 202, br)]],
      midrib: { front: "rgba(150,182,108,0.5)", back: "rgba(80,115,55,0.45)", w: 0.03 },
      outline: 0.85, outlineW: 0.06,
      stamen: { r: 0.42, z: 0.6, fil: rgb(206, 220, 160), anther: rgb(176, 88, 34), aw: 0.08, ah: 0.032 },
      pistil: { fil: rgb(190, 210, 140), stigma: rgb(148, 176, 88) },
    },
    lilyPink: {
      outerW: 0.24, innerW: 0.32, innerL: 0.96, cup: 0.85, curl: 0.72, shapeP: 0.8, throatR: 0.17,
      throat: [rgb(200, 212, 150), rgb(246, 222, 226)],
      front: (br) => [
        [0, rgb(190, 205, 140, br)], [0.14, rgb(248, 228, 230, br)], [0.34, rgb(242, 168, 186, br)],
        [0.75, rgb(244, 160, 182, br)], [1, rgb(250, 206, 216, br)],
      ],
      back: (br) => [[0, rgb(150, 170, 110, br)], [0.4, rgb(228, 170, 186, br)], [1, rgb(245, 210, 220, br)]],
      midrib: { front: "rgba(255,236,242,0.65)", w: 0.075 },
      spots: { n: 11, u: [0.1, 0.38], v: 0.42, r: [0.008, 0.016], col: "rgba(150,28,52,0.9)" },
      outline: 0.6,
      stamen: { r: 0.42, z: 0.6, fil: rgb(220, 228, 195), anther: rgb(135, 38, 36), aw: 0.08, ah: 0.03 },
    },
    lilyPinkDeep: {
      outerW: 0.22, innerW: 0.3, innerL: 0.96, cup: 0.85, curl: 0.8, shapeP: 0.8, throatR: 0.15,
      throat: [rgb(200, 212, 150), rgb(240, 200, 210)],
      front: (br) => [
        [0, rgb(180, 196, 130, br)], [0.15, rgb(244, 214, 220, br)], [0.4, rgb(236, 148, 170, br)],
        [0.8, rgb(240, 150, 172, br)], [1, rgb(248, 196, 208, br)],
      ],
      back: (br) => [[0, rgb(150, 170, 110, br)], [0.45, rgb(222, 160, 178, br)], [1, rgb(242, 200, 212, br)]],
      midrib: { front: "rgba(255,232,238,0.5)", w: 0.06 },
      spots: { n: 6, u: [0.12, 0.34], v: 0.35, r: [0.008, 0.014], col: "rgba(150,28,52,0.85)" },
      outline: 0.6,
      stamen: { r: 0.4, z: 0.62, fil: rgb(222, 205, 170), anther: rgb(214, 86, 38), aw: 0.09, ah: 0.032 },
    },
    alstroWhite: {
      outerW: 0.4, innerW: 0.3, innerL: 0.9, cup: 0.6, curl: 0.32, shapeP: 0.9, throatR: 0.15,
      throat: [rgb(205, 210, 150), rgb(240, 240, 225)],
      front: (br, inner) => inner
        ? [[0, rgb(205, 200, 110, br)], [0.32, rgb(246, 226, 150, br)], [0.55, rgb(252, 250, 242, br)], [1, rgb(255, 255, 252, br)]]
        : [[0, rgb(200, 212, 160, br)], [0.3, rgb(250, 250, 244, br)], [0.85, rgb(255, 255, 255, br)], [1, rgb(225, 235, 200, br)]],
      back: (br) => [[0, rgb(170, 190, 130, br)], [0.4, rgb(232, 236, 216, br)], [1, rgb(246, 246, 236, br)]],
      streaks: { n: 7, u: [0.14, 0.42], v: 0.32, col: "rgba(80,18,28,0.9)" },
      outline: 0.7,
      stamen: { r: 0.36, z: 0.42, fil: rgb(232, 230, 210), anther: rgb(120, 70, 60), aw: 0.06, ah: 0.03 },
    },
    alstroPink: {
      outerW: 0.4, innerW: 0.3, innerL: 0.9, cup: 0.6, curl: 0.32, shapeP: 0.9, throatR: 0.15,
      throat: [rgb(205, 200, 140), rgb(242, 200, 214)],
      front: (br, inner) => inner
        ? [[0, rgb(210, 196, 110, br)], [0.3, rgb(248, 218, 160, br)], [0.55, rgb(246, 198, 214, br)], [1, rgb(240, 166, 192, br)]]
        : [[0, rgb(200, 200, 150, br)], [0.3, rgb(244, 184, 204, br)], [0.8, rgb(236, 144, 178, br)], [1, rgb(214, 196, 160, br)]],
      back: (br) => [[0, rgb(170, 180, 120, br)], [0.4, rgb(226, 166, 188, br)], [1, rgb(238, 190, 206, br)]],
      streaks: { n: 7, u: [0.14, 0.42], v: 0.32, col: "rgba(95,18,40,0.9)" },
      outline: 0.7,
      stamen: { r: 0.36, z: 0.42, fil: rgb(236, 214, 214), anther: rgb(120, 60, 60), aw: 0.06, ah: 0.03 },
    },
    spiderLily: {
      outerW: 0.11, innerW: 0.11, innerL: 0.96, cup: 0.35, curl: 0.95, shapeP: 0.7, throatR: 0.07,
      light: [0.68, 0.32],
      throat: [rgb(160, 16, 30), rgb(220, 34, 46)],
      front: (br) => [[0, rgb(172, 14, 30, br)], [0.35, rgb(236, 42, 54, br)], [0.8, rgb(252, 84, 82, br)], [1, rgb(255, 122, 110, br)]],
      back: (br) => [[0, rgb(110, 8, 20, br)], [0.5, rgb(170, 22, 34, br)], [1, rgb(200, 44, 50, br)]],
      outline: 0.5, outlineW: 0.02,
      stamen: { r: 1.1, z: 0.8, fil: rgb(226, 44, 52), anther: rgb(240, 196, 120), aw: 0.035, ah: 0.018 },
    },
  };

  // Random per-flower variation for bloom().
  function bloomParts(rng, style) {
    const R = (a, b) => a + rng() * (b - a);
    const m = style.spots || style.streaks;
    return {
      petalL: Array.from({ length: 6 }, () => R(0.92, 1.04)),
      petalJ: Array.from({ length: 6 }, () => R(-0.08, 0.08)),
      stamenJ: Array.from({ length: 6 }, () => R(-0.13, 0.13)),
      phase: R(0, 6),
      warm: R(0, 1),
      marks: Array.from({ length: 6 }, () =>
        m ? Array.from({ length: m.n }, () => ({ u: R(m.u[0], m.u[1]), v: R(-m.v, m.v), r: m.r ? R(m.r[0], m.r[1]) : 0 })) : []
      ),
    };
  }

  // f: {x, y, R, tilt, rot, spin, t, ...bloomParts}
  function bloom(P, f, st) {
    const ctx = P.ctx;
    const Rr = f.R;
    const ct = Math.cos(f.tilt), sn = Math.sin(f.tilt);
    const cr = Math.cos(f.rot), sr = Math.sin(f.rot);
    const light = st.light || [0.55, 0.45];
    // local flower space (x, y in the petal plane, z toward viewer) → screen
    const T = (x, y, z) => {
      const y1 = y * ct + z * sn;
      const z1 = -y * sn + z * ct;
      const Xs = x * cr - y1 * sr;
      const Ys = x * sr + y1 * cr;
      return { x: f.x + Xs, y: f.y - Ys, X: Xs, Y: Ys, z: z1 };
    };
    const parts = [];

    parts.push({
      depth: -1e9,
      draw() {
        const pts = [];
        for (let i = 0; i < 20; i++) {
          const a = (i / 20) * Math.PI * 2;
          pts.push(T(Math.cos(a) * Rr * st.throatR, Math.sin(a) * Rr * st.throatR, Rr * 0.05));
        }
        path(ctx, pts);
        const c = T(0, 0, Rr * 0.05);
        P.fill((cx) => {
          const g = cx.createRadialGradient(c.x, c.y, 0, c.x, c.y, Rr * (st.throatR + 0.02));
          g.addColorStop(0, st.throat[0]);
          g.addColorStop(1, st.throat[1]);
          return g;
        }, f.t);
      },
    });

    for (let k = 0; k < 6; k++) {
      const inner = k % 2 === 1;
      const th = f.spin + (k * Math.PI) / 3 + f.petalJ[k];
      const len = Rr * (inner ? st.innerL : 1) * f.petalL[k];
      const wid = Rr * (inner ? st.innerW : st.outerW);
      const c = Math.cos(th), s = Math.sin(th);
      const ph = f.phase + k;
      const P3 = (u, v) => {
        const r = len * u;
        const z = len * (st.cup * u - st.curl * u * u) - Math.abs(v) * wid * 0.3 * u;
        let w = Math.sin(Math.PI * Math.pow(u, st.shapeP)) * (0.3 + 0.7 * Math.min(1, u / 0.3));
        w *= 1 + 0.05 * Math.sin(u * 22 + ph) * u;
        w *= wid * v;
        return T(r * c - w * s, r * s + w * c, z);
      };
      const N = 26, pts = [];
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
      const br = light[0] + light[1] * Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);

      parts.push({
        depth: P3(0.5, 0).z,
        draw() {
          path(ctx, pts);
          const base = P3(0, 0), tip = P3(1, 0);
          const stops = back ? st.back(br) : st.front(br, inner, f);
          P.fill(lin(base.x, base.y, tip.x, tip.y, stops), [base.x, base.y, f.t, tip.x, tip.y, f.t + 0.17]);
          P.detail(() => {
            if (st.edge && !back) {
              path(ctx, pts);
              ctx.save();
              ctx.clip();
              path(ctx, pts);
              ctx.strokeStyle = st.edge.col;
              ctx.lineWidth = Rr * st.edge.w;
              ctx.stroke();
              ctx.restore();
            }
            if (st.midrib && (!back || st.midrib.back)) {
              const rib = [];
              for (let i = 1; i <= 22; i++) rib.push(P3(i / 26, 0));
              line(ctx, rib);
              ctx.strokeStyle = back ? st.midrib.back : st.midrib.front;
              ctx.lineWidth = Rr * st.midrib.w;
              ctx.stroke();
            }
            if (!back && st.spots) {
              ctx.fillStyle = st.spots.col;
              for (const m of f.marks[k]) {
                const q = P3(m.u, m.v);
                ctx.beginPath();
                ctx.arc(q.x, q.y, Rr * m.r, 0, Math.PI * 2);
                ctx.fill();
              }
            }
            if (!back && inner && st.streaks) {
              ctx.strokeStyle = st.streaks.col;
              ctx.lineWidth = Rr * 0.03;
              ctx.lineCap = "round";
              for (const m of f.marks[k]) {
                const q0 = P3(m.u, m.v), q1 = P3(m.u + 0.09, m.v * 0.85);
                ctx.beginPath();
                ctx.moveTo(q0.x, q0.y);
                ctx.lineTo(q1.x, q1.y);
                ctx.stroke();
              }
            }
            path(ctx, pts);
            ctx.strokeStyle = `rgba(0,0,0,${st.outline})`;
            ctx.lineWidth = Math.max(1.5, Rr * (st.outlineW || 0.022));
            ctx.stroke();
          });
        },
      });
    }

    const sm = st.stamen;
    parts.push({
      depth: T(0, 0, Rr * 0.35).z,
      draw() {
        ctx.lineCap = "round";
        for (let k = 0; k < 6; k++) {
          const a = f.spin + (k * Math.PI) / 3 + Math.PI / 6 + f.stamenJ[k];
          const c = Math.cos(a), s = Math.sin(a);
          const b0 = T(0, 0, Rr * 0.04);
          const m = T(c * Rr * sm.r * 0.5, s * Rr * sm.r * 0.5, Rr * sm.z * 0.66);
          const tip = T(c * Rr * sm.r, s * Rr * sm.r, Rr * sm.z);
          ctx.beginPath();
          ctx.moveTo(b0.x, b0.y);
          ctx.quadraticCurveTo(m.x, m.y, tip.x, tip.y);
          P.stroke(sm.fil, f.t + 0.13, Math.max(1.5, Rr * 0.02));
          const ang = Math.atan2(tip.y - m.y, tip.x - m.x) + Math.PI / 2;
          ctx.beginPath();
          ctx.ellipse(tip.x, tip.y, Rr * sm.aw, Rr * sm.ah, ang, 0, Math.PI * 2);
          P.fill(sm.anther, f.t + 0.16);
        }
        if (st.pistil) {
          const c = Math.cos(f.spin), s = Math.sin(f.spin);
          const b0 = T(0, 0, Rr * 0.04), m = T(c * Rr * 0.05, s * Rr * 0.05, Rr * 0.45);
          const tip = T(c * Rr * 0.1, s * Rr * 0.1, Rr * 0.78);
          ctx.beginPath();
          ctx.moveTo(b0.x, b0.y);
          ctx.quadraticCurveTo(m.x, m.y, tip.x, tip.y);
          P.stroke(st.pistil.fil, f.t + 0.15, Rr * 0.025);
          ctx.beginPath();
          ctx.arc(tip.x, tip.y, Rr * 0.042, 0, Math.PI * 2);
          P.fill(st.pistil.stigma, f.t + 0.17);
        }
      },
    });

    parts.sort((a, b) => a.depth - b.depth).forEach((p) => p.draw());
  }

  // ---------- spider chrysanthemum ----------
  // m: {x, y, R, col:[r,g,b], sq, rot, t, petals:[{a, l, w, k, layer}]}
  function mumPetals(rng, R) {
    const r = (a, b) => a + rng() * (b - a);
    const petals = [];
    const n = 110;
    for (let i = 0; i < n; i++) {
      const layer = i < n * 0.45 ? 0 : i < n * 0.8 ? 1 : 2;
      petals.push({
        a: r(0, Math.PI * 2),
        l: R * (layer === 0 ? r(0.8, 1.05) : layer === 1 ? r(0.55, 0.8) : r(0.25, 0.5)),
        w: R * r(0.1, 0.16),
        k: layer === 0 ? r(0.85, 1.0) : layer === 1 ? r(1.0, 1.15) : r(1.1, 1.3),
        layer,
      });
    }
    return petals.sort((a, b) => a.layer - b.layer);
  }
  function mum(P, m) {
    const ctx = P.ctx;
    const cr = Math.cos(m.rot), sr = Math.sin(m.rot);
    const at = (a, l) => {
      const x = Math.cos(a) * l, y = Math.sin(a) * l * m.sq;
      return { x: m.x + x * cr - y * sr, y: m.y + x * sr + y * cr };
    };
    ctx.beginPath();
    ctx.ellipse(m.x, m.y, m.R * 0.85, m.R * 0.85 * m.sq, m.rot, 0, Math.PI * 2);
    P.fill(rgb(m.col[0] * 0.55, m.col[1] * 0.55, m.col[2] * 0.55), m.t);
    for (const p of m.petals) {
      const base = at(p.a, m.R * 0.08), tip = at(p.a, p.l);
      const ml = at(p.a - p.w / p.l, p.l * 0.55), mr = at(p.a + p.w / p.l, p.l * 0.55);
      path(ctx, [base, ml, tip, mr]);
      P.fill(
        lin(base.x, base.y, tip.x, tip.y, [
          [0, rgb(m.col[0], m.col[1], m.col[2], p.k * 0.8)],
          [1, rgb(m.col[0] + 50, m.col[1] + 40, m.col[2] + 50, p.k)],
        ]),
        [base.x, base.y, m.t, tip.x, tip.y, m.t + 0.12]
      );
      P.detail(() => {
        path(ctx, [base, ml, tip, mr]);
        ctx.strokeStyle = "rgba(0,0,0,0.35)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      });
    }
  }

  // ---------- ivory satin ribbon tied around the stems ----------
  // {x, y}: centre of the knot; t: when it appears
  function ribbon(P, o) {
    const ctx = P.ctx;
    const t = o.t == null ? 0.12 : o.t;
    ctx.save();
    ctx.translate(o.x - 500, o.y - 1003);
    const satin = (x0, x1) =>
      lin(x0, 0, x1, 0, [
        [0, rgb(140, 130, 110)], [0.25, rgb(228, 220, 198)], [0.5, rgb(250, 246, 232)],
        [0.75, rgb(222, 212, 190)], [1, rgb(132, 122, 104)],
      ]);
    path(ctx, [{ x: 488, y: 1004 }, { x: 506, y: 1012 }, { x: 468, y: 1126 }, { x: 458, y: 1110 }, { x: 444, y: 1116 }]);
    P.fill(satin(444, 506), t);
    path(ctx, [{ x: 494, y: 1012 }, { x: 512, y: 1004 }, { x: 562, y: 1118 }, { x: 548, y: 1106 }, { x: 538, y: 1124 }]);
    P.fill(satin(494, 562), t);
    ctx.beginPath();
    ctx.moveTo(442, 976);
    ctx.quadraticCurveTo(500, 990, 558, 976);
    ctx.lineTo(561, 1030);
    ctx.quadraticCurveTo(500, 1044, 439, 1030);
    ctx.closePath();
    P.fill(satin(439, 561), t);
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
    ctx.beginPath();
    ctx.ellipse(500, 1003, 16, 14, 0, 0, Math.PI * 2);
    P.fill(satin(484, 516), t);
    ctx.restore();
  }

  // ---------- rose ----------
  // r: {x, y, R, tilt, rot, t, col?: {deep, mid, lip} rgb arrays, petals: [{ring, a, span, w}]}
  const ROSE_RINGS = [0.2, 0.34, 0.5, 0.67, 0.84, 1.0];
  function rosePetals(rng) {
    const out = [];
    ROSE_RINGS.forEach((ring, i) => {
      const n = [3, 4, 4, 5, 5, 6][i];
      const off = rng() * Math.PI * 2;
      for (let k = 0; k < n; k++) {
        out.push({ ring, a: off + (k / n) * Math.PI * 2 + (rng() - 0.5) * 0.4, span: ((Math.PI * 2) / n) * (1.25 + rng() * 0.25), w: rng() });
      }
    });
    return out;
  }
  const ROSE_RED = { deep: [64, 0, 10], mid: [176, 18, 36], lip: [250, 92, 102] };
  function rose(P, r) {
    const ctx = P.ctx;
    const col = r.col || ROSE_RED;
    const ct = Math.cos(r.tilt), sn = Math.sin(r.tilt);
    const cr = Math.cos(r.rot), sr = Math.sin(r.rot);
    const T = (x, y, z) => {
      const y1 = y * ct + z * sn;
      const X = x * cr - y1 * sr, Y = x * sr + y1 * cr;
      return { x: r.x + X, y: r.y - Y };
    };
    const lightA = Math.atan2(LIGHT[1], LIGHT[0]);
    // dark halo so neighbouring roses read as separate heads
    const halo = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      halo.push(T(Math.cos(a) * r.R * 1.1, Math.sin(a) * r.R * 1.1, r.R * 0.04));
    }
    path(ctx, halo);
    P.fill(rgb(col.deep[0] * 0.28, col.deep[1] * 0.28, col.deep[2] * 0.28), r.t); // red: (18,0,3) as before
    const petals = r.petals.slice().sort((a, b) => b.ring - a.ring); // outer first
    for (const p of petals) {
      const ro = p.ring * r.R, ri = ro * 0.55;
      const zo = r.R * 0.42 * (1 - p.ring) + r.R * 0.05, zi = zo + r.R * 0.12;
      const N = 12, pts = [];
      for (let i = 0; i <= N; i++) {
        const a = p.a - p.span / 2 + (p.span * i) / N;
        const wob = 1 + 0.05 * Math.sin(i * 1.7 + p.w * 6);
        pts.push(T(Math.cos(a) * ro * wob, Math.sin(a) * ro * wob, zo));
      }
      for (let i = N; i >= 0; i--) {
        const a = p.a - p.span * 0.4 + (p.span * 0.8 * i) / N;
        pts.push(T(Math.cos(a) * ri, Math.sin(a) * ri, zi));
      }
      const br = (0.72 + 0.28 * Math.cos(p.a - lightA)) * (0.75 + 0.25 * p.ring);
      const c0 = T(0, 0, zi), c1 = T(Math.cos(p.a) * ro, Math.sin(p.a) * ro, zo);
      path(ctx, pts);
      P.fill(
        lin(c0.x, c0.y, c1.x, c1.y, [
          [0, rgb(col.deep[0], col.deep[1], col.deep[2], br)],
          [0.55, rgb(col.mid[0], col.mid[1], col.mid[2], br)],
          [1, rgb(col.lip[0], col.lip[1], col.lip[2], br)],
        ]),
        [c0.x, c0.y, r.t + p.ring * 0.16, c1.x, c1.y, r.t + 0.06 + p.ring * 0.2]
      );
      P.detail(() => {
        const lip = pts.slice(0, N + 1);
        line(ctx, lip);
        ctx.strokeStyle = `rgba(${col.lip[0] + 20},${col.lip[1] + 60},${col.lip[2] + 60},0.55)`;
        ctx.lineWidth = r.R * 0.035;
        ctx.stroke();
        path(ctx, pts);
        ctx.strokeStyle = `rgba(${(col.deep[0] * 0.45) | 0},${(col.deep[1] * 0.45) | 0},${(col.deep[2] * 0.45) | 0},0.6)`; // near-black for red, rosy for pink
        ctx.lineWidth = Math.max(1.2, r.R * 0.022);
        ctx.stroke();
      });
    }
    // tight spiral at the heart
    const c = T(0, 0, r.R * 0.55);
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, r.R * 0.14, r.R * 0.14 * Math.max(0.5, ct), r.rot, 0, Math.PI * 2);
    P.fill(rgb(col.deep[0], col.deep[1], col.deep[2]), r.t);
    P.detail(() => {
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const a = i * 0.45, rr = r.R * 0.13 * (i / 40);
        const q = T(Math.cos(a) * rr, Math.sin(a) * rr, r.R * 0.55);
        if (i) ctx.lineTo(q.x, q.y);
        else ctx.moveTo(q.x, q.y);
      }
      ctx.strokeStyle = `rgba(${col.lip[0]},${col.lip[1]},${col.lip[2]},0.7)`;
      ctx.lineWidth = r.R * 0.03;
      ctx.stroke();
    });
  }

  // ---------- eucalyptus sprig (round silver-green leaves on a thin stem) ----------
  // e: {x, y, ang, L, t, leaves: [{u, side, r, shade}]}
  function eucalyptusLeaves(rng, n) {
    return Array.from({ length: n }, (_, i) => ({ u: 0.15 + (0.85 * i) / n, side: i % 2 ? 1 : -1, r: 0.6 + rng() * 0.4, shade: 0.75 + rng() * 0.35 }));
  }
  function eucalyptus(P, e) {
    const ctx = P.ctx;
    const dx = Math.cos(e.ang), dy = Math.sin(e.ang);
    const end = { x: e.x + dx * e.L, y: e.y + dy * e.L };
    ctx.beginPath();
    ctx.moveTo(e.x, e.y);
    ctx.lineTo(end.x, end.y);
    P.stroke(rgb(120, 110, 90), [e.x, e.y, e.t, end.x, end.y, e.t + 0.06], 4);
    for (const l of e.leaves) {
      const s = e.L * l.u;
      const rr = e.L * 0.11 * l.r * (1.15 - l.u * 0.4);
      const cx = e.x + dx * s - dy * l.side * rr * 0.9, cy = e.y + dy * s + dx * l.side * rr * 0.9;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rr, rr * 0.92, e.ang, 0, Math.PI * 2);
      P.fill(
        lin(cx - rr, cy - rr, cx + rr, cy + rr, [[0, rgb(170, 196, 178, l.shade)], [1, rgb(104, 136, 120, l.shade)]]),
        e.t + 0.04 + l.u * 0.06
      );
      P.detail(() => {
        ctx.beginPath();
        ctx.ellipse(cx, cy, rr, rr * 0.92, e.ang, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(0,0,0,0.5)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      });
    }
  }

  // ---------- paper wrap (cone): draw part "back" before flowers, "front" after ----------
  // w: {x, y (top centre), w (top width), h, color: [r,g,b], t, part}
  function wrap(P, o) {
    const ctx = P.ctx;
    const c = o.color || [196, 160, 112];
    const bw = o.w * 0.28;
    const t = o.t == null ? 0.06 : o.t;
    if (o.part === "back") {
      path(ctx, [
        { x: o.x - o.w / 2, y: o.y }, { x: o.x, y: o.y - o.h * 0.08 }, { x: o.x + o.w / 2, y: o.y },
        { x: o.x + bw / 2, y: o.y + o.h }, { x: o.x - bw / 2, y: o.y + o.h },
      ]);
      P.fill(lin(o.x - o.w / 2, 0, o.x + o.w / 2, 0, [[0, rgb(c[0], c[1], c[2], 0.5)], [0.5, rgb(c[0], c[1], c[2], 0.72)], [1, rgb(c[0], c[1], c[2], 0.45)]]), t);
      return;
    }
    const top = o.y + o.h * 0.14;
    const pts = [
      { x: o.x - o.w * 0.48, y: top }, { x: o.x - o.w * 0.1, y: top + o.h * 0.1 }, { x: o.x, y: top + o.h * 0.2 },
      { x: o.x + o.w * 0.12, y: top + o.h * 0.08 }, { x: o.x + o.w * 0.48, y: top - o.h * 0.02 },
      { x: o.x + bw / 2, y: o.y + o.h }, { x: o.x - bw / 2, y: o.y + o.h },
    ];
    path(ctx, pts);
    P.fill(
      lin(o.x - o.w / 2, 0, o.x + o.w / 2, 0, [[0, rgb(c[0], c[1], c[2], 0.7)], [0.35, rgb(c[0], c[1], c[2], 1.05)], [0.7, rgb(c[0], c[1], c[2], 0.92)], [1, rgb(c[0], c[1], c[2], 0.62)]]),
      t
    );
    P.detail(() => {
      ctx.strokeStyle = "rgba(0,0,0,0.35)";
      ctx.lineWidth = 3;
      for (const f of [-0.25, 0.05, 0.3]) {
        ctx.beginPath();
        ctx.moveTo(o.x + o.w * f, top + o.h * 0.1);
        ctx.lineTo(o.x + bw * f * 0.6, o.y + o.h);
        ctx.stroke();
      }
      path(ctx, pts);
      ctx.strokeStyle = "rgba(0,0,0,0.6)";
      ctx.lineWidth = 3;
      ctx.stroke();
    });
  }

  // ---------- tulip: 3 back + 3 front cupped petals ----------
  // o: {x, y (base of the cup), R, ang (0 = straight up), color: [r,g,b], t}
  function tulip(P, o) {
    const ctx = P.ctx;
    const ux = Math.sin(o.ang), uy = -Math.cos(o.ang); // up
    const rx = -uy, ry = ux; // right
    const S = (x, v) => ({ x: o.x + rx * x + ux * v, y: o.y + ry * x + uy * v });
    const R = o.R, h = R * 1.25, c = o.color;
    const petal = (cx, w, hh, lean, br, tt) => {
      const b0 = S(cx * 0.35, 0), tip = S(cx + lean, hh);
      const l = S(cx - w * 1.15, hh * 0.38), r = S(cx + w * 1.15, hh * 0.38);
      ctx.beginPath();
      ctx.moveTo(b0.x, b0.y);
      ctx.quadraticCurveTo(l.x, l.y, tip.x, tip.y);
      ctx.quadraticCurveTo(r.x, r.y, b0.x, b0.y);
      ctx.closePath();
      P.fill(
        lin(b0.x, b0.y, tip.x, tip.y, [
          [0, rgb(c[0] * 0.55 + 40, c[1] * 0.55 + 50, c[2] * 0.4 + 20, br)],
          [0.35, rgb(c[0], c[1], c[2], br * 0.92)],
          [1, rgb(c[0] + 20, c[1] + 20, c[2] + 20, br)],
        ]),
        [b0.x, b0.y, tt, tip.x, tip.y, tt + 0.1]
      );
      P.detail(() => {
        const m0 = S(cx * 0.5, hh * 0.15), m1 = S(cx + lean * 0.8, hh * 0.85);
        ctx.beginPath();
        ctx.moveTo(m0.x, m0.y);
        ctx.lineTo(m1.x, m1.y);
        ctx.strokeStyle = `rgba(255,255,255,${0.18 * br})`;
        ctx.lineWidth = R * 0.05;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(b0.x, b0.y);
        ctx.quadraticCurveTo(l.x, l.y, tip.x, tip.y);
        ctx.quadraticCurveTo(r.x, r.y, b0.x, b0.y);
        ctx.strokeStyle = "rgba(0,0,0,0.6)";
        ctx.lineWidth = Math.max(1.5, R * 0.03);
        ctx.stroke();
      });
    };
    petal(-R * 0.3, R * 0.3, h * 0.98, -R * 0.08, 0.68, o.t);
    petal(R * 0.3, R * 0.3, h * 0.98, R * 0.08, 0.68, o.t);
    petal(0, R * 0.32, h * 1.04, 0, 0.62, o.t);
    petal(-R * 0.36, R * 0.3, h * 0.9, -R * 0.12, 0.88, o.t + 0.04);
    petal(R * 0.36, R * 0.3, h * 0.9, R * 0.12, 0.88, o.t + 0.04);
    petal(0, R * 0.36, h, 0, 1.0, o.t + 0.06);
  }

  // ---------- twine tie around stems ----------
  // o: {x, y, w, t}
  function twine(P, o) {
    const ctx = P.ctx;
    const t = o.t == null ? 0.1 : o.t;
    for (let i = 0; i < 4; i++) {
      const y = o.y - 12 + i * 8;
      ctx.beginPath();
      ctx.moveTo(o.x - o.w / 2, y);
      ctx.quadraticCurveTo(o.x, y + 8, o.x + o.w / 2, y);
      P.stroke(rgb(176, 136, 84, 0.85 + i * 0.05), t, 5);
    }
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(o.x, o.y);
      ctx.bezierCurveTo(o.x + s * 30, o.y - 40, o.x + s * 70, o.y - 20, o.x + s * 50, o.y + 6);
      ctx.bezierCurveTo(o.x + s * 36, o.y + 18, o.x + s * 14, o.y + 8, o.x, o.y);
      P.stroke(rgb(190, 150, 96), t, 4);
      ctx.beginPath();
      ctx.moveTo(o.x, o.y + 4);
      ctx.quadraticCurveTo(o.x + s * 20, o.y + 50, o.x + s * 34, o.y + 90);
      P.stroke(rgb(176, 136, 84), t, 4);
    }
  }

  // ---------- envelope tucked into the bouquet ----------
  const ENVELOPE_RGB = { cream: [236, 224, 196], pink: [240, 170, 190], sage: [170, 190, 150], blue: [122, 172, 238], white: [252, 252, 248] };
  // o: {x, y (centre), w, color: "cream"|"pink"|"sage"|"blue", t = 0.95}
  function envelope(P, o) {
    const ctx = P.ctx;
    const c = ENVELOPE_RGB[o.color] || ENVELOPE_RGB.cream;
    const t = o.t == null ? 0.95 : o.t;
    const w = o.w, h = w / 1.45;
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(-0.12);
    ctx.beginPath();
    ctx.rect(-w / 2, -h / 2, w, h);
    P.fill(lin(-w / 2, -h / 2, w / 2, h / 2, [[0, rgb(c[0], c[1], c[2], 1.05)], [1, rgb(c[0], c[1], c[2], 0.82)]]), t);
    P.detail(() => {
      ctx.strokeStyle = "rgba(0,0,0,0.55)";
      ctx.lineWidth = Math.max(2, w * 0.03);
      ctx.beginPath();
      ctx.rect(-w / 2, -h / 2, w, h);
      ctx.stroke();
      // flap
      ctx.beginPath();
      ctx.moveTo(-w / 2, -h / 2);
      ctx.lineTo(0, h * 0.08);
      ctx.lineTo(w / 2, -h / 2);
      ctx.stroke();
      // bottom folds
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.moveTo(-w / 2, h / 2);
      ctx.lineTo(-w * 0.08, -h * 0.02);
      ctx.moveTo(w / 2, h / 2);
      ctx.lineTo(w * 0.08, -h * 0.02);
      ctx.stroke();
      ctx.globalAlpha = 1;
      // seal
      ctx.beginPath();
      ctx.arc(0, h * 0.08, w * 0.08, 0, Math.PI * 2);
      ctx.fillStyle = "rgb(120,24,40)";
      ctx.fill();
    });
    ctx.restore();
  }

  root.Flora = {
    rgb, lin, path, line, LIGHT, leaf, bud, STYLES, bloomParts, bloom, mumPetals, mum, ribbon,
    rosePetals, rose, eucalyptusLeaves, eucalyptus, wrap, tulip, twine, ENVELOPE_RGB, envelope,
  };
})(typeof window !== "undefined" ? window : globalThis);
