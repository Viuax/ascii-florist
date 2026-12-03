/*
 * Critters: animals that share the bouquet's scene, drawn in the same dots.
 *   AsciiBloom.create(canvas, {..., critters: Critters.create({ avoid: () => [rect, ...] })})
 *
 * A betta swims behind the bouquet. It grows out of a glint, bobs with its
 * head tipped up, turns right round now and then, and every couple of
 * seconds a colour wave runs from its gills to the tips of its fins, leaving
 * the next colours behind it. A white pigeon flies over the flowers now and
 * then. Blue morphos and monarchs flutter in, settle on a flower (swaying
 * with it, wings slowly opening and closing) and fly off again.
 *
 * Each animal is painted small, one pixel per grid cell, and the engine turns
 * that into dots (api.dots). Nothing appears until the bouquet has formed.
 */
(function (root) {
  "use strict";
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const ease = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p));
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
      // screen position of a cell of this canvas (for reveal masks)
      cell: (api, i, j) => [left + (i + 0.5) * api.cellW, top + (j + 0.5) * api.cellH],
      end(api, o) {
        opt.behind = !!o.behind;
        opt.cover = !!o.cover;
        opt.reveal = o.reveal || null;
        opt.alpha = o.alpha == null ? 1 : o.alpha;
        api.dots(cv, left, top, opt);
      },
    };
  }

  // ---------------------------------------------------------------- betta --
  // The fish's colours, in the order the waves bring them.
  const PALETTES = [
    { body: [38, 84, 214], head: [120, 200, 245], fin: [190, 64, 166], edge: [238, 150, 212] }, // blue, pink fins
    { body: [212, 60, 38], head: [242, 128, 70], fin: [224, 100, 42], edge: [248, 170, 96] }, // flame
    { body: [22, 130, 158], head: [70, 182, 212], fin: [176, 158, 52], edge: [224, 208, 112] }, // teal, olive-gold fins
    { body: [34, 154, 70], head: [110, 212, 132], fin: [160, 40, 76], edge: [224, 122, 152] }, // green, crimson fins
    { body: [150, 208, 232], head: [222, 242, 252], fin: [146, 184, 206], edge: [224, 236, 244] }, // ice
    { body: [228, 126, 34], head: [248, 188, 112], fin: [34, 94, 200], edge: [100, 172, 238] }, // orange, blue fins
    { body: [70, 50, 204], head: [142, 122, 242], fin: [32, 166, 148], edge: [146, 104, 206] }, // indigo, teal fins edged violet
    { body: [204, 160, 90], head: [238, 216, 162], fin: [196, 150, 78], edge: [238, 206, 142] }, // gold
  ];
  const BEAT = 2.3, WAVE = 0.95;

  // A fin: a rippling fan out of (ox, oy) between angles a0 and a1, with rays.
  function fin(x, ox, oy, a0, a1, R, t, ph, pal, alpha) {
    const n = 26, pts = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, a = a0 + (a1 - a0) * u;
      const r = R * (1 + 0.035 * Math.sin(a * 5 + t * 2.6 + ph) + 0.02 * Math.sin(a * 9 - t * 3.8 + ph)) * (0.78 + 0.22 * Math.sin(Math.PI * u));
      pts.push([ox + Math.cos(a) * r, oy + Math.sin(a) * r]);
    }
    x.globalAlpha = alpha == null ? 1 : alpha;
    x.beginPath();
    x.moveTo(ox, oy);
    for (const p of pts) x.lineTo(p[0], p[1]);
    x.closePath();
    const g = x.createRadialGradient(ox, oy, 0, ox, oy, R * 1.05);
    g.addColorStop(0, col(pal.fin, 0.7));
    g.addColorStop(0.55, col(pal.fin));
    g.addColorStop(1, col(pal.edge));
    x.fillStyle = g;
    x.fill();
    x.strokeStyle = col(pal.fin, 0.45, 0.7);
    x.lineWidth = 0.03;
    x.stroke();
    // rays: darker spokes from the root to the edge
    x.strokeStyle = col(pal.fin, 0.55, 0.65);
    x.lineWidth = 0.022;
    x.beginPath();
    for (let i = 1; i < n; i += 2) {
      x.moveTo(ox, oy);
      x.lineTo(pts[i][0], pts[i][1]);
    }
    x.stroke();
    x.globalAlpha = 1;
  }

  // The fish in its own frame: nose at +x, one unit from the root of the tail to the nose.
  function drawBetta(x, pal, t) {
    const sway = 0.14 * Math.sin(t * 1.9), breathe = 1 + 0.05 * Math.sin(t * 1.3);
    // tail: a huge half-moon fan behind
    fin(x, -0.4, 0.02, Math.PI - 1.62 + sway, Math.PI + 1.58 + sway, 0.86 * breathe, t, 0, pal);
    // dorsal fin standing up and sweeping back, anal fin hanging down and back
    const dk = { fin: pal.fin.map((v) => v * 0.9), edge: pal.edge };
    fin(x, 0.04, -0.1, Math.PI + 0.42 + sway * 0.5, Math.PI + 1.66, 0.78 * breathe, t, 1.7, dk);
    fin(x, 0.1, 0.08, Math.PI / 2 + 0.18, Math.PI - 0.3 + sway * 0.5, 0.84 * breathe, t, 3.1, dk);
    // body
    x.beginPath();
    x.moveTo(0.78, 0.0);
    x.quadraticCurveTo(0.7, -0.11, 0.5, -0.16);
    x.quadraticCurveTo(0.16, -0.22, -0.16, -0.14);
    x.quadraticCurveTo(-0.32, -0.1, -0.42, -0.07);
    x.lineTo(-0.42, 0.08);
    x.quadraticCurveTo(-0.14, 0.16, 0.22, 0.16);
    x.quadraticCurveTo(0.58, 0.13, 0.78, 0.0);
    x.closePath();
    const g = x.createLinearGradient(-0.42, 0, 0.78, 0);
    g.addColorStop(0, col(pal.body, 0.8));
    g.addColorStop(0.55, col(pal.body));
    g.addColorStop(0.8, col(pal.head, 0.9));
    g.addColorStop(1, col(pal.head));
    x.fillStyle = g;
    x.fill();
    // a darker back, a lighter belly
    const v = x.createLinearGradient(0, -0.2, 0, 0.16);
    v.addColorStop(0, "rgba(0,0,0,0.28)");
    v.addColorStop(0.5, "rgba(0,0,0,0)");
    v.addColorStop(1, "rgba(255,255,255,0.12)");
    x.fillStyle = v;
    x.fill();
    // ventral fins: two long strands hanging from under the gills
    x.lineCap = "round";
    for (let k = 0; k < 2; k++) {
      const s = Math.sin(t * 2 + k * 1.3) * 0.08;
      x.strokeStyle = col(k ? pal.edge : pal.fin);
      x.lineWidth = 0.05 - k * 0.012;
      x.beginPath();
      x.moveTo(0.36 - k * 0.05, 0.13);
      x.quadraticCurveTo(0.32 - k * 0.06 + s, 0.45, 0.22 - k * 0.08 + s * 1.6, 0.82 - k * 0.06);
      x.stroke();
    }
    // gill plate, pectoral fin, eye
    x.strokeStyle = col(pal.head, 1.15, 0.9);
    x.lineWidth = 0.035;
    x.beginPath();
    x.moveTo(0.47, -0.13);
    x.quadraticCurveTo(0.37, 0.0, 0.43, 0.13);
    x.stroke();
    fin(x, 0.4, 0.05, Math.PI - 0.5 + Math.sin(t * 5) * 0.2, Math.PI + 0.35, 0.2, t, 5, { fin: pal.head, edge: pal.edge }, 0.8);
    x.fillStyle = "rgb(8,8,12)";
    x.beginPath();
    x.arc(0.63, -0.045, 0.036, 0, TAU);
    x.fill();
    x.fillStyle = "rgba(255,255,255,0.9)";
    x.beginPath();
    x.arc(0.645, -0.055, 0.013, 0, TAU);
    x.fill();
  }

  function Betta() {
    const P = painter();
    let s = null;
    return {
      reset() {
        s = null;
      },
      draw(api, t, dt) {
        const W = api.W, H = api.H, S = clamp(Math.min(W, H) * 0.15, 34, 140);
        if (!s) s = { x: W * 0.22, y: H * 0.2, yaw: 0, dir: 1, turn: null, born: t, nextTurn: t + rnd(16, 24), nextBreath: t + 4, breathQ: 0, nextB: 0, beat: -1, glinted: false };
        const age = t - s.born, GROW = 2.2, growing = age < GROW + 0.4;
        // swim: steady along, slower while growing in or turning round
        const speed = clamp(W * 0.03, 16, 46) * (growing ? 0 : s.turn ? 0.3 : 1);
        s.x += s.dir * speed * dt;
        const margin = S * 1.1;
        if (!s.turn && !growing && ((s.dir > 0 && s.x > W - margin) || (s.dir < 0 && s.x < margin) || t > s.nextTurn)) s.turn = { t0: t, from: s.yaw };
        if (s.turn) {
          const p = (t - s.turn.t0) / 1.7;
          s.yaw = s.turn.from + Math.PI * ease(p);
          if (p >= 1) {
            s.yaw = s.turn.from + Math.PI;
            s.dir = -s.dir;
            s.turn = null;
            s.nextTurn = t + rnd(16, 26);
          }
        }
        const ty = H * (0.2 + 0.07 * Math.sin(t * 0.11 + 0.5) + 0.03 * Math.sin(t * 0.27));
        s.y += (ty - s.y) * Math.min(1, dt * 0.8);
        const y = s.y + S * 0.08 * Math.sin(t * 1.25);
        let sx = Math.cos(s.yaw);
        if (Math.abs(sx) < 0.2) sx = (sx < 0 ? -1 : 1) * 0.2;
        const face = sx < 0 ? -1 : 1;
        // head tipped up, nodding as it bobs
        const pitch = (-0.2 + 0.1 * Math.sin(t * 0.5) - 0.12 * Math.cos(t * 1.25)) * face;
        const cs = Math.cos(pitch), sn = Math.sin(pitch);
        const at = (lx, ly) => [s.x + cs * lx * sx * S - sn * ly * S, y + sn * lx * sx * S + cs * ly * S];
        const nose = at(0.78, 0), gill = at(0.42, 0), mid = at(-0.3, 0);

        // colours: on every beat a wave leaves the gills and the next palette follows it
        const beat = Math.floor(t / BEAT), into = t - beat * BEAT, n = PALETTES.length;
        const cur = PALETTES[((beat % n) + n) % n], prev = PALETTES[(((beat - 1) % n) + n) % n];
        const waving = into < WAVE;
        if (beat !== s.beat) {
          if (s.beat >= 0 && beat % 3 === 0 && !growing) api.burst(gill[0], gill[1], [col(cur.fin, 1.2), col(cur.edge, 1.15), col(cur.head, 1.1)]);
          s.beat = beat;
        }

        const x = P.begin(api, mid[0], mid[1], S * 2.9, S * 2.6);
        const paint = (pal) => {
          x.save();
          x.translate(s.x, y);
          x.rotate(pitch);
          x.scale(sx * S, S);
          drawBetta(x, pal, t);
          x.restore();
        };
        paint(waving ? prev : cur);
        if (waving) {
          const R = 1.8 * ease(into / WAVE);
          x.save();
          x.translate(s.x, y);
          x.rotate(pitch);
          x.scale(sx * S, S);
          x.beginPath();
          x.ellipse(0.42, 0, R, R, 0, 0, TAU);
          x.restore();
          x.save();
          x.clip();
          paint(cur);
          x.restore();
          // a bright band rides the front of the wave
          x.save();
          x.globalCompositeOperation = "source-atop";
          x.translate(s.x, y);
          x.rotate(pitch);
          x.scale(sx * S, S);
          x.strokeStyle = "rgba(255,255,255,0.55)";
          x.lineWidth = 0.16;
          x.beginPath();
          x.ellipse(0.42, 0, R, R, 0, 0, TAU);
          x.stroke();
          x.restore();
        }

        // growing in, like the bouquet: a glint at the nose, then the fish spreads out of it
        let reveal = null;
        if (age < GROW) {
          if (!s.glinted && age > 0.05) {
            s.glinted = true;
            api.glint(nose[0], nose[1], 0.8);
            api.sparks(nose[0], nose[1], 26, S * 0.7);
          }
          const R = Math.max(0, (age - 0.3) / (GROW - 0.3)) * S * 2.3, band = S * 0.14;
          reveal = (i, j) => {
            const c = P.cell(api, i, j), d = Math.hypot(c[0] - nose[0], c[1] - nose[1]);
            return d > R ? 0 : d > R - band ? 2 : 1;
          };
          if (R > 0) for (let k = 0; k < 3; k++) {
            const a = Math.random() * TAU;
            api.sparks(nose[0] + Math.cos(a) * R, nose[1] + Math.sin(a) * R, 1, S * 0.15);
          }
        }
        P.end(api, { behind: true, reveal });

        // a few bubbles from its mouth now and then
        if (!growing && t > s.nextBreath) {
          s.breathQ = 2 + Math.floor(Math.random() * 2);
          s.nextBreath = t + rnd(3.5, 6.5);
        }
        if (s.breathQ > 0 && t > s.nextB) {
          api.bubble(nose[0] + face * S * 0.05, nose[1] - S * 0.04);
          s.breathQ--;
          s.nextB = t + 0.28;
        }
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
      return [g.px + (lx - g.px) * g.cos - (ly - g.py) * g.sin, g.py + (lx - g.px) * g.sin + (ly - g.py) * g.cos];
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
    const o = Object.assign({ fish: true, pigeon: true, morphos: 2, monarchs: 2, avoid: null, phoneAll: false }, options);
    const fish = o.fish ? Betta() : null;
    const birds = o.pigeon ? [Pigeon(7)] : [];
    const flies = [];
    for (let i = 0; i < o.morphos; i++) flies.push({ f: Butterfly(MORPHO, 2.5 + i * 4), first: !i });
    for (let i = 0; i < o.monarchs; i++) flies.push({ f: Butterfly(MONARCH, 4.5 + i * 4), first: !i });
    const taken = new Set();
    let since = null, lastT = 0;
    const reset = () => {
      if (fish) fish.reset();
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
        if (fish && t > since + 0.6) fish.draw(api, t, dt);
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
