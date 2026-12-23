/*
 * Critters: animals that share the bouquet's scene, drawn in the same dots.
 *   AsciiBloom.create(canvas, {..., critters: Critters.create({ avoid: () => [rect, ...] })})
 *
 * A white pigeon flies over the flowers now and then. Blue morphos and
 * monarchs flutter in, settle on a flower (swaying with it, wings slowly
 * opening and closing) and fly off again.
 *
 * Each animal is painted small, one pixel per grid cell, and the engine turns
 * that into dots (api.dots). Nothing appears until the bouquet has formed.
 */
(function (root) {
  "use strict";
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const col = (c, k, a) => {
    const m = k == null ? 1 : k;
    return `rgba(${Math.round(Math.min(255, c[0] * m))},${Math.round(Math.min(255, c[1] * m))},${Math.round(Math.min(255, c[2] * m))},${a == null ? 1 : a})`;
  };

  // A small canvas painted one pixel per grid cell, in screen coordinates.
  function painter() {
    const cv = document.createElement("canvas");
    const x = cv.getContext("2d", { willReadFrequently: true });
    const opt = {};
    let left = 0, top = 0;
    return {
      begin(api, cx, cy, w, h) {
        const p = api.snap(cx - w / 2, cy - h / 2);
        const cw = Math.max(1, Math.ceil(w / api.cellW) + 2), ch = Math.max(1, Math.ceil(h / api.cellH) + 2);
        if (cv.width !== cw || cv.height !== ch) {
          cv.width = cw;
          cv.height = ch;
        }
        x.setTransform(1, 0, 0, 1, 0, 0);
        x.globalCompositeOperation = "source-over";
        x.globalAlpha = 1;
        x.clearRect(0, 0, cw, ch);
        x.setTransform(1 / api.cellW, 0, 0, 1 / api.cellH, -p.x / api.cellW, -p.y / api.cellH);
        left = p.x;
        top = p.y;
        return x;
      },
      end(api, o) {
        opt.cover = !!o.cover;
        opt.alpha = o.alpha == null ? 1 : o.alpha;
        api.dots(cv, left, top, opt);
      },
    };
  }

  // --------------------------------------------------------------- pigeon --
  // A wing seen from the side: s = sin(stroke angle), up > 0, down < 0. The
  // long flight feathers at the tip stand apart like fingers.
  function wing(x, ox, oy, s, len, c1, c2) {
    const P = [
      [ox + 0.16, oy + 0.02],
      [ox + 0.04, oy - s * len * 0.45],
      [ox - 0.12 * len, oy - s * len * 0.92],
      [ox - 0.3 * len, oy - s * len],
      [ox - 0.46 * len, oy - s * len * 0.88],
      [ox - 0.56 * len, oy - s * len * 0.66],
      [ox - 0.55 * len, oy - s * len * 0.4],
      [ox - 0.36, oy - s * 0.06],
    ];
    x.beginPath();
    x.moveTo(P[0][0], P[0][1]);
    for (const p of P) x.lineTo(p[0], p[1]);
    x.closePath();
    const g = x.createLinearGradient(ox, oy, ox - 0.3 * len, oy - s * len);
    g.addColorStop(0, c1);
    g.addColorStop(1, c2);
    x.fillStyle = g;
    x.fill();
    if (Math.abs(s) < 0.25) return;
    x.save();
    x.globalCompositeOperation = "destination-out";
    x.lineWidth = 0.05;
    x.beginPath();
    for (const [a, b, u] of [[3, 4, 0.5], [4, 5, 0.2], [4, 5, 0.75]]) {
      const e = [P[a][0] + (P[b][0] - P[a][0]) * u, P[a][1] + (P[b][1] - P[a][1]) * u];
      x.moveTo(e[0], e[1]);
      x.lineTo(e[0] + (P[1][0] - e[0]) * 0.28, e[1] + (P[1][1] - e[1]) * 0.28);
    }
    x.stroke();
    x.restore();
  }

  function drawPigeon(x, a) {
    const s = Math.sin(a);
    wing(x, 0.02, -0.08, Math.sin(a * 0.9 + 0.1), 1.05, "rgb(192,198,208)", "rgb(156,162,174)");
    x.beginPath(); // tail, a short fan
    x.moveTo(-0.34, -0.07);
    x.lineTo(-0.72, -0.15);
    x.lineTo(-0.79, -0.02);
    x.lineTo(-0.72, 0.12);
    x.lineTo(-0.34, 0.08);
    x.closePath();
    x.fillStyle = "rgb(222,226,232)";
    x.fill();
    const b = x.createLinearGradient(0, -0.19, 0, 0.21);
    b.addColorStop(0, "rgb(250,250,247)");
    b.addColorStop(1, "rgb(206,210,218)");
    x.fillStyle = b;
    x.beginPath(); // body and full chest
    x.ellipse(0, 0.01, 0.44, 0.18, -0.04, 0, TAU);
    x.ellipse(0.2, 0.03, 0.25, 0.2, 0, 0, TAU);
    x.fill();
    x.beginPath(); // head
    x.ellipse(0.42, -0.12, 0.15, 0.13, -0.3, 0, TAU);
    x.fillStyle = "rgb(250,250,247)";
    x.fill();
    x.beginPath(); // beak
    x.moveTo(0.54, -0.15);
    x.lineTo(0.68, -0.12);
    x.lineTo(0.54, -0.09);
    x.closePath();
    x.fillStyle = "rgb(214,168,158)";
    x.fill();
    x.fillStyle = "rgb(36,26,22)"; // eye
    x.beginPath();
    x.arc(0.47, -0.15, 0.032, 0, TAU);
    x.fill();
    x.strokeStyle = "rgb(226,128,140)"; // feet, tucked up
    x.lineWidth = 0.04;
    x.lineCap = "round";
    x.beginPath();
    x.moveTo(0.02, 0.17);
    x.lineTo(-0.1, 0.24);
    x.stroke();
    wing(x, 0.1, -0.1, s, 1.3, "rgb(252,252,250)", "rgb(212,216,224)");
  }

  function Pigeon(first) {
    const P = painter();
    let s = null, next = null;
    return {
      reset() {
        s = null;
        next = null;
      },
      draw(api, t, dt) {
        const W = api.W, H = api.H;
        if (next == null) next = t + first;
        if (!s) {
          if (t < next) return;
          const S = clamp(Math.min(W, H) * 0.11, 28, 110), dir = Math.random() < 0.5 ? 1 : -1;
          s = { t0: t, S, dir, y0: H * rnd(0.12, 0.42), dy: H * rnd(-0.12, 0.08), speed: clamp(W * 0.2, 110, 300), flap: 0 };
        }
        const S = s.S, run = W + S * 5, u = ((t - s.t0) * s.speed) / run;
        if (u >= 1) {
          s = null;
          next = t + rnd(12, 22);
          return;
        }
        // flaps, with a short glide every so often
        const glide = Math.sin((t - s.t0) * 1.3) > 0.72;
        if (!glide) s.flap += dt * TAU * 3.1;
        const a = glide ? 0.45 + 0.05 * Math.sin(t * 3) : Math.sin(s.flap) * 1.05 + 0.12;
        const px = s.dir > 0 ? -S * 2.5 + run * u : W + S * 2.5 - run * u;
        const py = s.y0 + s.dy * u - Math.sin(Math.PI * u) * H * 0.06 - Math.cos(s.flap) * S * 0.05;
        const tilt = Math.atan2(s.dy - Math.cos(Math.PI * u) * Math.PI * H * 0.06, run) * 0.6;
        const x = P.begin(api, px, py, S * 2.4, S * 3.0);
        x.save();
        x.translate(px, py);
        x.rotate(tilt * s.dir);
        x.scale(s.dir * S, S);
        drawPigeon(x, a);
        x.restore();
        P.end(api, { cover: true });
      },
    };
  }

  // ----------------------------------------------------------- butterflies --
  const MORPHO = { inner: [96, 210, 255], mid: [28, 106, 238], rim: [10, 12, 24], under: [128, 90, 54], spot: [236, 242, 255], size: 1 };
  const MONARCH = { inner: [204, 90, 14], mid: [246, 136, 28], rim: [16, 12, 10], under: [228, 160, 72], spot: [250, 246, 236], vein: true, size: 0.8 };
  const FORE = [[0.04, -0.06], [0.48, -0.62], [0.98, -0.72], [1.02, -0.44], [0.74, -0.02], [0.06, 0.06]];
  const HIND = [[0.04, 0.02], [0.62, 0.06], [0.74, 0.38], [0.52, 0.7], [0.22, 0.8], [0.06, 0.42]];

  // Seen from above, head up; open: 1 wings flat, ~0 folded together.
  function drawButterfly(x, sp, open) {
    const under = open < 0.3;
    for (const side of [-1, 1]) {
      x.save();
      x.scale(side * Math.max(0.06, open), 1);
      for (const shape of [HIND, FORE]) {
        x.beginPath();
        x.moveTo(shape[0][0], shape[0][1]);
        for (const p of shape) x.lineTo(p[0], p[1]);
        x.closePath();
        if (under) x.fillStyle = col(sp.under);
        else {
          const g = x.createRadialGradient(0.05, 0, 0, 0.05, 0, 1.05);
          g.addColorStop(0, col(sp.inner));
          g.addColorStop(0.5, col(sp.mid));
          g.addColorStop(sp.vein ? 0.78 : 0.72, col(sp.mid, 0.85));
          g.addColorStop(sp.vein ? 0.84 : 0.86, col(sp.rim));
          g.addColorStop(1, col(sp.rim));
          x.fillStyle = g;
        }
        x.fill();
        if (!under && sp.vein) {
          x.strokeStyle = col(sp.rim);
          x.lineWidth = 0.06;
          x.stroke();
          x.lineWidth = 0.035;
          x.beginPath();
          for (let i = 1; i < shape.length - 1; i++) {
            x.moveTo(0.06, 0);
            x.lineTo(shape[i][0] * 0.9, shape[i][1] * 0.9);
          }
          x.stroke();
        }
      }
      if (!under) {
        // white spots along the dark margins
        x.fillStyle = col(sp.spot);
        for (const p of [[0.9, -0.6], [0.97, -0.5], [0.85, -0.68], [0.66, 0.66], [0.42, 0.76], [0.72, 0.42]]) {
          x.beginPath();
          x.arc(p[0], p[1], 0.04, 0, TAU);
          x.fill();
        }
      }
      x.restore();
    }
    x.fillStyle = "rgb(30,26,24)"; // body, head, antennae
    x.beginPath();
    x.ellipse(0, 0.05, 0.065, 0.42, 0, 0, TAU);
    x.fill();
    x.beginPath();
    x.arc(0, -0.42, 0.08, 0, TAU);
    x.fill();
    x.strokeStyle = "rgb(30,26,24)";
    x.lineWidth = 0.03;
    x.beginPath();
    x.moveTo(-0.02, -0.46);
    x.lineTo(-0.2, -0.86);
    x.moveTo(0.02, -0.46);
    x.lineTo(0.2, -0.86);
    x.stroke();
  }

  // a point on a quadratic curve
  const quad = (a, c, b, u) => [(1 - u) * (1 - u) * a[0] + 2 * (1 - u) * u * c[0] + u * u * b[0], (1 - u) * (1 - u) * a[1] + 2 * (1 - u) * u * c[1] + u * u * b[1]];

  function Butterfly(sp, first) {
    const P = painter();
    let s = null;
    // where on a flower it sits, following the flower as it sways
    const perch = (g) => {
      const lx = g.cx, ly = g.top + (g.bot - g.top) * 0.38;
      const x = lx - g.px, y = ly - g.py;
      return [g.px + (g.dx || 0) + x * g.cos - y * g.sin, g.py + (g.dy || 0) + x * g.sin + y * g.cos];
    };
    const offscreen = (W, H, S) => {
      const side = Math.floor(Math.random() * 3);
      if (side === 0) return [-S * 2, H * rnd(0.05, 0.6)];
      if (side === 1) return [W + S * 2, H * rnd(0.05, 0.6)];
      return [W * rnd(0.1, 0.9), -S * 2];
    };
    return {
      reset() {
        if (s && s.g) s.taken.delete(s.g);
        s = null;
      },
      draw(api, t, dt, taken, avoid) {
        const W = api.W, H = api.H, S = clamp(Math.min(W, H) * 0.07, 16, 66) * sp.size;
        if (!s) s = { mode: "wait", until: t + first, pos: [-S * 3, -S * 3], head: 0, flap: Math.random() * TAU, taken };
        if (s.mode === "wait") {
          if (t < s.until) return;
          const rects = avoid ? avoid() : [];
          const options = api.flowers().filter((g) => {
            if (g.green || taken.has(g) || g.n < 40) return false;
            const p = perch(g);
            if (p[0] < S * 1.5 || p[0] > W - S * 1.5 || p[1] < S * 1.5 || p[1] > H - S * 1.5) return false;
            return !rects.some((r) => p[0] > r.left - S && p[0] < r.right + S && p[1] > r.top - S && p[1] < r.bottom + S);
          });
          if (!options.length) {
            s.until = t + 2;
            return;
          }
          const g = options[Math.floor(Math.random() * options.length)];
          taken.add(g);
          const from = offscreen(W, H, S), to = perch(g);
          s = Object.assign(s, { mode: "in", g, t0: t, from, ctrl: [(from[0] + to[0]) / 2 + rnd(-0.2, 0.2) * W, Math.min(from[1], to[1]) - H * rnd(0.05, 0.2)], dur: Math.hypot(to[0] - from[0], to[1] - from[1]) / (rnd(90, 140) * Math.max(0.5, S / 50)) + 0.6, ph: Math.random() * TAU });
        }
        // its flower is gone (the bouquet was rebuilt): fly off
        if (s.g && !api.flowers().includes(s.g)) {
          taken.delete(s.g);
          const to = offscreen(W, H, S);
          Object.assign(s, { mode: "out", t0: t, from: s.pos, to, ctrl: [(s.pos[0] + to[0]) / 2, Math.min(s.pos[1], to[1]) - H * 0.1], dur: 2.5, g: null });
        }
        let open = 1, pos;
        if (s.mode === "in" || s.mode === "out") {
          const u = clamp((t - s.t0) / s.dur, 0, 1), e = s.mode === "in" ? 1 - Math.pow(1 - u, 2) : u * u;
          const to = s.mode === "in" ? perch(s.g) : s.to;
          pos = quad(s.from, s.ctrl, to, e);
          // fluttering: a sideways wobble that settles as it lands, and a bounce on every wingbeat
          const calm = s.mode === "in" ? 1 - u : Math.min(1, u * 3);
          const dx = to[0] - s.from[0], dy = to[1] - s.from[1], m = Math.hypot(dx, dy) || 1;
          const wob = Math.sin(u * Math.PI * 5 + s.ph) * S * 0.9 * calm;
          s.flap += dt * TAU * 4.6;
          pos = [pos[0] - (dy / m) * wob, pos[1] + (dx / m) * wob - Math.sin(s.flap) * S * 0.12 * calm];
          open = Math.abs(Math.cos(s.flap));
          const vx = pos[0] - s.pos[0], vy = pos[1] - s.pos[1];
          if (Math.hypot(vx, vy) > 0.3) {
            const want = Math.atan2(vx, -vy);
            let d = want - s.head;
            d = Math.atan2(Math.sin(d), Math.cos(d));
            s.head += d * Math.min(1, dt * 6);
          }
          if (u >= 1) {
            if (s.mode === "in") Object.assign(s, { mode: "perch", t0: t, until: t + rnd(5, 10), tilt: rnd(-0.4, 0.4) });
            else {
              s.mode = "wait";
              s.until = t + rnd(3, 9);
              return;
            }
          }
        } else {
          // perched: sways with its flower, wings slowly opening and closing, now and then a quick flick
          pos = perch(s.g);
          const k = t - s.t0;
          open = 0.6 + 0.4 * Math.sin(k * 1.5);
          if (Math.sin(k * 0.7 + 1) > 0.93) open = Math.abs(Math.cos(k * 14));
          const want = s.tilt + Math.atan2(s.g.sin, s.g.cos);
          s.head += (want - s.head) * Math.min(1, dt * 3);
          if (t > s.until) {
            taken.delete(s.g);
            const to = offscreen(W, H, S);
            Object.assign(s, { mode: "out", t0: t, from: pos, to, ctrl: [pos[0] + rnd(-0.15, 0.15) * W, pos[1] - H * rnd(0.1, 0.25)], dur: Math.hypot(to[0] - pos[0], to[1] - pos[1]) / (rnd(110, 160) * Math.max(0.5, S / 50)) + 0.4, g: null });
          }
        }
        s.pos = pos;
        const x = P.begin(api, pos[0], pos[1], S * 2.5, S * 2.5);
        x.save();
        x.translate(pos[0], pos[1]);
        x.rotate(s.head);
        x.scale(S, S);
        drawButterfly(x, sp, open);
        x.restore();
        P.end(api, { cover: true });
      },
    };
  }

  // ----------------------------------------------------------------- scene --
  function create(options) {
    // phoneAll: phones get every butterfly (normally just one of each kind)
    const o = Object.assign({ pigeon: true, morphos: 2, monarchs: 2, avoid: null, phoneAll: false }, options);
    const birds = o.pigeon ? [Pigeon(7)] : [];
    const flies = [];
    for (let i = 0; i < o.morphos; i++) flies.push({ f: Butterfly(MORPHO, 2.5 + i * 4), first: !i });
    for (let i = 0; i < o.monarchs; i++) flies.push({ f: Butterfly(MONARCH, 4.5 + i * 4), first: !i });
    const taken = new Set();
    let since = null, lastT = 0;
    const reset = () => {
      birds.forEach((b) => b.reset());
      flies.forEach((e) => e.f.reset());
      taken.clear();
      since = null;
    };
    return {
      behind(api, t, dt) {
        // replayed or rebuilt from scratch: everyone leaves and comes back once it has formed
        if (t < lastT - 0.5 || (!api.done && since != null)) reset();
        lastT = t;
        if (!api.done) return;
        if (since == null) since = t;
      },
      front(api, t, dt) {
        if (!api.done || since == null) return;
        // phones get one butterfly of each kind
        const small = !o.phoneAll && api.W * api.H < 500000;
        for (const e of flies) if (!small || e.first) e.f.draw(api, t - since, dt, taken, o.avoid);
        for (const b of birds) b.draw(api, t - since, dt);
      },
    };
  }

  root.Critters = { create };
})(typeof window !== "undefined" ? window : globalThis);
