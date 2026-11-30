/*
 * ASCII bloom engine.
 *
 * A bouquet draws itself twice onto hidden canvases:
 *   1. a "color" pass  – the real picture (petals, stems, shading)
 *   2. a "time" pass   – the same shapes painted in grey, where brightness
 *                        encodes *when* that part should appear (0 → 1)
 * The engine samples both into a character grid and animates every
 * character rising into place at its own moment.
 */
(function () {
  "use strict";

  // Characters sorted from sparse → dense (dim → bright).
  const RAMP =
    ".`'-:_,^=;><+!rc*/z?sLTv)J7(|Fi{C}fI31tlu[neoZ5Yxjya]2ESwqkP6h9d4VpOGbUAKXHm8RD#$Bg0MNWQ%&@";
  const FONT =
    "Menlo, 'SF Mono', Monaco, Consolas, 'DejaVu Sans Mono', 'Courier New', monospace";
  const STAR_CHARS = "..··'*+.";

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const easeOut = (p) => 1 - Math.pow(1 - p, 3);

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function gray(t) {
    const v = Math.round(clamp(t, 0, 1) * 254) + 1;
    return `rgb(${v},${v},${v})`;
  }

  // The painter hides the two-pass trick from bouquet authors.
  //   P.fill(color, time)        – color: css string or (ctx)=>gradient
  //   P.stroke(color, time, lw)  – time: number, or [x0,y0,t0, x1,y1,t1]
  //   P.detail(fn)               – decorative overlays, colour pass only
  function makePainter(ctx, mode) {
    const style = (color, time) => {
      if (mode === "color") return typeof color === "function" ? color(ctx) : color;
      if (typeof time === "number") return gray(time);
      const [x0, y0, t0, x1, y1, t1] = time;
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, gray(t0));
      g.addColorStop(1, gray(t1));
      return g;
    };
    return {
      ctx,
      mode,
      fill(color, time) {
        ctx.fillStyle = style(color, time);
        ctx.fill();
      },
      stroke(color, time, lw) {
        ctx.lineWidth = lw;
        ctx.strokeStyle = style(color, time);
        ctx.stroke();
      },
      detail(fn) {
        if (mode === "color") {
          ctx.save();
          fn();
          ctx.restore();
        }
      },
    };
  }

  function create(canvas, options) {
    const o = Object.assign(
      {
        speed: 1, // >1 slower, <1 faster
        reserveBottom: 0, // px (or fn(W,H)) kept free under the bouquet
        padding: 14,
        twinkle: true,
        stars: true,
        startDelay: 0.5,
        cellSize: null,
        fitWidth: 1, // <1 lets the bouquet's outer leaf tips run off narrow screens
        glow: 1.3, // soft light bloom behind the characters (0 = off)
        onDone: null,
      },
      options
    );
    const bouquet = o.bouquet;
    const ctx = canvas.getContext("2d");
    const layer = document.createElement("canvas");
    const lctx = layer.getContext("2d");
    // glow: the settled layer halved a few times then stretched back up = cheap blur
    const glowSteps = [2, 4, 8, 16].map(() => {
      const c = document.createElement("canvas");
      return { c, x: c.getContext("2d") };
    });

    const TOTAL = (bouquet.duration || 7.5) * o.speed;
    const RISE = 1.0 * Math.sqrt(o.speed);
    const JITTER = 0.4 * o.speed;
    const TW_LIFE = 0.8;

    const reduceMotion =
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let W = 0, H = 0, dpr = 1, cellW = 6, cellH = 10, cols = 0, rows = 0, gx = 0, gy = 0;
    let cells = [], stars = [], active = [], twinkles = [];
    let ptr = 0, t0 = performance.now(), lastT = 0, done = false, raf = 0, endT = 0;
    let destroyed = false, notified = false;

    function setupCanvas() {
      const rect = canvas.getBoundingClientRect();
      W = Math.max(1, rect.width);
      H = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      for (const c of [canvas, layer]) {
        c.width = Math.round(W * dpr);
        c.height = Math.round(H * dpr);
      }
      glowSteps.forEach((g, i) => {
        g.c.width = Math.max(1, Math.ceil((W * dpr) / Math.pow(2, i + 1)));
        g.c.height = Math.max(1, Math.ceil((H * dpr) / Math.pow(2, i + 1)));
      });
      cellH = o.cellSize || clamp(Math.round(Math.min(H / 125, W / 80)), 5, 11);
      for (const c of [ctx, lctx]) {
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        c.font = `bold ${cellH}px ${FONT}`;
        c.textBaseline = "top";
      }
      cellW = ctx.measureText("M").width || cellH * 0.6;
      cols = Math.floor(W / cellW);
      rows = Math.floor(H / cellH);
      gx = (W - cols * cellW) / 2;
      gy = (H - rows * cellH) / 2;
    }

    function rasterize() {
      const cw = Math.ceil(W), ch = Math.ceil(H);
      const reserve =
        typeof o.reserveBottom === "function" ? o.reserveBottom(W, H) : o.reserveBottom;
      const availW = W - o.padding * 2;
      const availH = Math.max(50, H - reserve - o.padding * 2);
      const s = Math.min(availW / (bouquet.width * o.fitWidth), availH / bouquet.height);
      const ox = (W - bouquet.width * s) / 2;
      const oy = o.padding + (availH - bouquet.height * s) / 2;

      const scene = bouquet.build(mulberry32(bouquet.seed || 1));
      const passes = {};
      for (const mode of ["color", "time"]) {
        const c = document.createElement("canvas");
        c.width = cw;
        c.height = ch;
        const x = c.getContext("2d", { willReadFrequently: true });
        x.setTransform(s, 0, 0, s, ox, oy);
        bouquet.draw(makePainter(x, mode), scene);
        passes[mode] = x.getImageData(0, 0, cw, ch).data;
      }
      const cd = passes.color, td = passes.time;

      const rnd = mulberry32(1234);
      cells = [];
      stars = [];
      const last = RAMP.length - 1;
      for (let r = 0; r < rows; r++) {
        const y0 = Math.floor(gy + r * cellH), y1 = Math.min(ch, Math.floor(gy + (r + 1) * cellH));
        for (let c = 0; c < cols; c++) {
          const x0 = Math.floor(gx + c * cellW), x1 = Math.min(cw, Math.floor(gx + (c + 1) * cellW));
          let sr = 0, sg = 0, sb = 0, n = 0, tm = 0;
          for (let y = y0; y < y1; y++) {
            let i = (y * cw + x0) * 4;
            for (let x = x0; x < x1; x++, i += 4) {
              sr += cd[i];
              sg += cd[i + 1];
              sb += cd[i + 2];
              if (td[i] > tm) tm = td[i];
              n++;
            }
          }
          const noise = rnd();
          const x = gx + c * cellW, y = gy + r * cellH;
          if (!n) continue;
          sr /= n; sg /= n; sb /= n;
          const lum = 0.299 * sr + 0.587 * sg + 0.114 * sb;
          if (lum < 12) {
            if (o.stars && noise < 0.0045) {
              stars.push({
                x, y,
                ch: STAR_CHARS[Math.floor(rnd() * STAR_CHARS.length)],
                a: 0.2 + rnd() * 0.45,
                ph: rnd() * 6.283,
                sp: 0.5 + rnd() * 1.5,
                reveal: rnd() * TOTAL * 0.6,
              });
            }
            continue;
          }
          const k = clamp((lum + (noise - 0.5) * 26 - 12) / 230, 0, 1);
          const idx = Math.round(Math.pow(k, 0.85) * last);
          const mx = Math.max(sr, sg, sb);
          const gain = Math.min(255 / mx, 1.12);
          const rgb = [sr * gain, sg * gain, sb * gain].map((v) => Math.round(Math.min(255, v)));
          const t = tm > 0 ? (tm - 1) / 254 : 0;
          cells.push({
            x, y, idx,
            ch: RAMP[idx],
            rgb,
            col: `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`,
            hi: `rgb(${rgb.map((v) => Math.min(255, v + 70)).join(",")})`,
            reveal: o.startDelay + t * TOTAL + rnd() * JITTER,
            tw: 0,
          });
        }
      }
      cells.sort((a, b) => a.reveal - b.reveal);
      endT = cells.length ? cells[cells.length - 1].reveal + RISE : 0;
    }

    function drawLayer(c) {
      lctx.fillStyle = c.col;
      lctx.fillText(c.ch, c.x, c.y);
    }
    function clearLayerCell(c) {
      lctx.clearRect(c.x - 0.5, c.y, cellW + 1, cellH);
    }

    // Rebuild the settled layer as it should look at time t.
    function syncTo(t) {
      lctx.clearRect(0, 0, W, H);
      active = [];
      twinkles = [];
      ptr = 0;
      for (const c of cells) c.tw = 0;
      while (ptr < cells.length && cells[ptr].reveal <= t) {
        const c = cells[ptr++];
        if (t - c.reveal >= RISE) drawLayer(c);
        else active.push(c);
      }
      done = ptr >= cells.length && active.length === 0;
    }

    function tick(now) {
      if (destroyed) return;
      raf = requestAnimationFrame(tick);
      const t = (now - t0) / 1000;
      const dt = Math.min(0.1, Math.max(0, t - lastT));
      lastT = t;

      while (ptr < cells.length && cells[ptr].reveal <= t) active.push(cells[ptr++]);
      // settle finished characters before drawing the layer so nothing blinks
      for (let i = active.length - 1; i >= 0; i--) {
        if (t - active[i].reveal >= RISE) {
          drawLayer(active[i]);
          active[i] = active[active.length - 1];
          active.pop();
        }
      }

      ctx.clearRect(0, 0, W, H);

      // starfield
      ctx.fillStyle = "#c9c9c0";
      for (const s of stars) {
        if (t < s.reveal) continue;
        const fade = Math.min(1, (t - s.reveal) / 1.5);
        ctx.globalAlpha = s.a * fade * (0.5 + 0.5 * Math.sin(t * s.sp + s.ph));
        ctx.fillText(s.ch, s.x, s.y);
      }
      ctx.globalAlpha = 1;

      if (o.glow > 0) {
        let src = layer;
        for (const g of glowSteps) {
          g.x.clearRect(0, 0, g.c.width, g.c.height);
          g.x.drawImage(src, 0, 0, g.c.width, g.c.height);
          src = g.c;
        }
        const small = glowSteps[glowSteps.length - 2].c; // 1/8 scale
        const smaller = src; // 1/16 scale
        ctx.globalCompositeOperation = "lighter";
        let g = o.glow;
        while (g > 0) {
          ctx.globalAlpha = Math.min(1, g);
          ctx.drawImage(g > 1 ? smaller : small, 0, 0, W, H);
          g -= 1;
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      }
      ctx.drawImage(layer, 0, 0, W, H);

      // characters still rising into place
      const rise = cellH * 3.2;
      for (const c of active) {
        const p = (t - c.reveal) / RISE;
        const e = easeOut(p);
        if (p < 0.72) {
          if (!c.g || Math.random() < 0.3) c.g = RAMP[Math.floor(Math.random() * RAMP.length)];
        } else c.g = c.ch;
        ctx.globalAlpha = Math.min(1, p * 1.8);
        ctx.fillStyle = p < 0.55 ? c.hi : c.col;
        ctx.fillText(c.g, c.x, c.y + (1 - e) * rise);
      }
      ctx.globalAlpha = 1;

      if (!done && ptr >= cells.length && active.length === 0) done = true;
      if (done && !notified) {
        notified = true;
        if (o.onDone) o.onDone();
      }

      // gentle shimmer once the bouquet is complete
      if (done && o.twinkle && cells.length) {
        let n = cells.length * 0.012 * dt;
        while (n > 0) {
          if (Math.random() < n) {
            const c = cells[Math.floor(Math.random() * cells.length)];
            if (!c.tw && c.idx > 4) {
              c.tw = t;
              clearLayerCell(c);
              twinkles.push(c);
            }
          }
          n -= 1;
        }
        for (let i = twinkles.length - 1; i >= 0; i--) {
          const c = twinkles[i];
          const p = (t - c.tw) / TW_LIFE;
          if (p >= 1) {
            c.tw = 0;
            clearLayerCell(c);
            drawLayer(c);
            twinkles[i] = twinkles[twinkles.length - 1];
            twinkles.pop();
            continue;
          }
          if (!c.g2 || Math.random() < 0.2) {
            c.g2 = RAMP[clamp(c.idx + Math.round((Math.random() - 0.5) * 16), 0, RAMP.length - 1)];
          }
          ctx.fillStyle = Math.sin(p * Math.PI) > 0.5 ? c.hi : c.col;
          ctx.fillText(p > 0.85 ? c.ch : c.g2, c.x, c.y);
        }
      }
    }

    function start(atT) {
      t0 = performance.now() - atT * 1000;
      lastT = atT;
      syncTo(atT);
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(tick);
    }

    function build() {
      setupCanvas();
      rasterize();
    }

    let resizeTimer = 0;
    function onResize() {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        const t = (performance.now() - t0) / 1000;
        build();
        start(done ? Math.max(t, endT) : t);
      }, 150);
    }
    window.addEventListener("resize", onResize);

    build();
    if (reduceMotion) {
      o.twinkle = false;
      start(endT + 0.01);
    } else start(0);

    return {
      replay() {
        done = false;
        notified = false;
        start(0);
      },
      showFinal() {
        start(endT + 0.01);
      },
      rebuild() {
        build();
        start(done ? endT + 0.01 : (performance.now() - t0) / 1000);
      },
      get done() {
        return done;
      },
      destroy() {
        destroyed = true;
        cancelAnimationFrame(raf);
        window.removeEventListener("resize", onResize);
      },
    };
  }

  window.AsciiBloom = { create, RAMP };
})();
