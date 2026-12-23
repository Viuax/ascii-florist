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
  const LAST = 90; // RAMP.length - 1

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
        sway: 1, // how far the flowers nod in the breeze; <1 for big, heavy ones
        cellScale: 1, // <1: finer dots than the screen size would pick
        fitWidth: 1, // <1 lets the bouquet's outer leaf tips run off narrow screens
        glow: 1.3,
        glyph: "dot", // "dot": fine dots sized by brightness; "ascii": text characters
        scatter: false,
        swirl: 0, // extra turn (radians) characters make around the centre while flying in
        // Once formed, the bouquet comes alive (see js/alive.js):
        //   {breeze: bool, swap(withMovingParts), sprites(scene) -> [{box, frames:[fn(P)], pick(t, n, since)}]}
        alive: null,
        scatterOrder: 0.5, // 0 = every part forms at once, 1 = strictly in drawing order
        // "grow": a glint flashes at one point and the picture grows out of it along
        // its own shape, shedding sparkles, then a bright wave runs over it once.
        form: "fly",
        growFrom: { x: 0.5, y: 0.92 }, // where growth starts, as a share of the picture's box
        ambient: false, // background life: rising bubbles, sparkles, glints, bursts of sparks
        motes: null, // "white": the rising bubbles are small white dots instead of rings
        critters: null, // animals sharing the scene: {behind(api, t, dt), front(api, t, dt)} (js/critters.js)
        // A painting (image URL, same origin) behind the bouquet, covering the whole
        // canvas. It is turned into dots with the bouquet and forms with it: in
        // "grow", both start from the glint and finish together.
        painting: null,
        // Once formed, the painting comes alive on its own layer under the canvas
        // (js/painting-motion.js, given this config): only where that script is
        // loaded, the canvas is fixed or absolutely placed, and motion is welcome.
        paintingMotion: null,
        interactive: false,
        repelRadius: 95, // soft light bloom behind the characters (0 = off)
        onDone: null,
      },
      options
    );
    const bouquet = o.bouquet;
    const ctx = canvas.getContext("2d");
    const layer = document.createElement("canvas");
    const lctx = layer.getContext("2d");
    const wlayer = document.createElement("canvas"); // swaying flowers, redrawn every frame
    const wctx = wlayer.getContext("2d");
    // glow: the settled layer halved a few times then stretched back up = cheap blur
    const glowSteps = [2, 4, 8, 16].map(() => {
      const c = document.createElement("canvas");
      return { c, x: c.getContext("2d") };
    });

    const DOT = o.glyph !== "ascii";
    const painting = o.painting ? Object.assign(new Image(), { src: o.painting }) : null;
    const paintingReady = () => !!painting && painting.complete && painting.naturalWidth > 0;
    // the painting over the whole canvas, cropped to fill it (never stretched);
    // in the time pass it is all "0", which marks its cells apart from the bouquet's
    function paintPainting(x, mode) {
      if (!paintingReady() || mode === "mask") return;
      x.save();
      x.setTransform(1, 0, 0, 1, 0, 0);
      if (mode === "time") {
        x.fillStyle = gray(0);
        x.fillRect(0, 0, W, H);
      } else {
        const iw = painting.naturalWidth, ih = painting.naturalHeight, k = Math.max(W / iw, H / ih);
        x.drawImage(painting, (W - iw * k) / 2, (H - ih * k) / 2, iw * k, ih * k);
      }
      x.restore();
    }
    const TOTAL = (bouquet.duration || 7.5) * o.speed;
    const GROW = o.form === "grow";
    const RISE = GROW ? 0.75 : o.swirl ? 2.6 : o.scatter ? 1.9 : 1.0 * Math.sqrt(o.speed);
    const LEAD = 0.45, FLASH = 1.1, BAND = 0.14; // grow: glint before growth, bright wave after
    const TAU = Math.PI * 2;
    let spriteFrames = [], spriteFrom = 0;
    const JITTER = 0.4 * o.speed;
    const TW_LIFE = 0.8;

    const reduceMotion =
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let W = 0, H = 0, dpr = 1, cellW = 6, cellH = 10, cols = 0, rows = 0, gx = 0, gy = 0;
    // One cell: a character, or a dot whose size follows its brightness (smooth, like a halftone).
    function glyph(cx, ch, x, y, idx, k, round) {
      if (!DOT) {
        cx.fillText(ch, x, y);
        return;
      }
      const sz = Math.max(0.9, cellW * (0.4 + 0.72 * ((idx == null ? 30 : idx) / LAST)) * (k || 1));
      if (round && sz > 2.4) {
        cx.beginPath();
        cx.arc(x + cellW / 2, y + cellH / 2, sz / 2, 0, Math.PI * 2);
        cx.fill();
      } else cx.fillRect(x + (cellW - sz) / 2, y + (cellH - sz) / 2, sz, sz);
    }
    let cells = [], stars = [], active = [], twinkles = [], grid = [], disturbed = [];
    let seedPt = null, geoOrder = [], flashT0 = 0;
    const pointer = { x: 0, y: 0, active: false };
    let ptr = 0, t0 = performance.now(), lastT = 0, done = false, raf = 0, endT = 0;
    let destroyed = false, notified = false;
    let fit = { s: 1, ox: 0, oy: 0 }, focus = null, focusCells = [];
    const toScreen = (x, y) => ({ x: fit.ox + x * fit.s, y: fit.oy + y * fit.s });
    function computeFocus() {
      focusCells = [];
      if (!focus) return;
      const p = toScreen(focus.x, focus.y), r = focus.r * fit.s;
      for (const c of cells) {
        const dx = c.x + cellW / 2 - p.x, dy = c.y + cellH / 2 - p.y;
        if (dx * dx + dy * dy < r * r) focusCells.push(c);
      }
    }

    function setupCanvas() {
      const rect = canvas.getBoundingClientRect();
      W = Math.max(1, rect.width);
      H = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      for (const c of [canvas, layer, wlayer]) {
        c.width = Math.round(W * dpr);
        c.height = Math.round(H * dpr);
      }
      glowSteps.forEach((g, i) => {
        g.c.width = Math.max(1, Math.ceil((W * dpr) / Math.pow(2, i + 1)));
        g.c.height = Math.max(1, Math.ceil((H * dpr) / Math.pow(2, i + 1)));
      });
      cellH = o.cellSize || (DOT ? clamp(Math.round(Math.min(H / 260, W / 190) * o.cellScale), 2, 6) : clamp(Math.round(Math.min(H / 125, W / 80)), 5, 11));
      for (const c of [ctx, lctx, wctx]) {
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        c.font = `bold ${cellH}px ${FONT}`;
        c.textBaseline = "top";
      }
      cellW = DOT ? cellH : ctx.measureText("M").width || cellH * 0.6;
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

      fit = { s, ox, oy };
      const scene = bouquet.build(mulberry32(bouquet.seed || 1));
      const passes = {};
      for (const mode of ["color", "time"]) {
        const c = document.createElement("canvas");
        c.width = cw;
        c.height = ch;
        const x = c.getContext("2d", { willReadFrequently: true });
        x.setTransform(s, 0, 0, s, ox, oy);
        const P = makePainter(x, mode);
        paintPainting(x, mode);
        bouquet.draw(P, scene);
        if (o.decorate) o.decorate(P);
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
          const cn = ((r * 131 + c * 71) % 97) / 97;
          const k = clamp((lum + (cn - 0.5) * 26 - 12) / 230, 0, 1);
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
            reveal: o.scatter ? o.startDelay + (t * o.scatterOrder + rnd() * (1 - o.scatterOrder)) * TOTAL : o.startDelay + t * TOTAL + rnd() * JITTER,
            sx: rnd() * W, sy: rnd() * H, ph: rnd() * 6.28, wch: RAMP[Math.floor(rnd() * RAMP.length)],
            sa: rnd() * TAU, sr: Math.max(W, H) * (0.18 + rnd() * 0.55),
            gi: r * cols + c, ox: 0, oy: 0, dist: false,
            tw: 0, tm: t,
            bg: !!painting && tm <= 1, // the painting's (time pass 0), not the bouquet's
          });
        }
      }
      grid = new Array(rows * cols);
      for (const c of cells) grid[c.gi] = c;
      if (painting && paintingReady()) underPainting(cw, ch);
      if (GROW && cells.length) growOrder(mulberry32(77));
      cells.sort((a, b) => a.reveal - b.reveal);
      paintCells = cells.filter((c) => c.bg);
      endT = cells.length ? cells[cells.length - 1].reveal + RISE : 0;
      if (GROW && cells.length) {
        flashT0 = endT - RISE * 0.4;
        endT = flashT0 + FLASH;
      }
      computeFocus();
    }

    // Under each of the bouquet's cells, the painting's own dot. It grows with the
    // painting and shows there until the bouquet's dot arrives, so no dark
    // shape of the bouquet runs ahead of its flowers while everything forms.
    function underPainting(cw, ch) {
      const pc = document.createElement("canvas");
      pc.width = cw;
      pc.height = ch;
      const px = pc.getContext("2d", { willReadFrequently: true });
      paintPainting(px, "color");
      const pd = px.getImageData(0, 0, cw, ch).data, last = RAMP.length - 1, rnd = mulberry32(99), add = [];
      for (const top of cells) {
        if (top.bg) continue;
        const x0 = Math.floor(top.x), x1 = Math.min(cw, Math.floor(top.x + cellW)), y0 = Math.floor(top.y), y1 = Math.min(ch, Math.floor(top.y + cellH));
        let r = 0, g = 0, b = 0, n = 0;
        for (let y = y0; y < y1; y++) for (let x = x0, i = (y * cw + x0) * 4; x < x1; x++, i += 4, n++) {
          r += pd[i];
          g += pd[i + 1];
          b += pd[i + 2];
        }
        if (!n) continue;
        r /= n; g /= n; b /= n;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lum < 12) continue;
        const row = Math.floor(top.gi / cols), col = top.gi - row * cols;
        const cn = ((row * 131 + col * 71) % 97) / 97;
        const k = clamp((lum + (cn - 0.5) * 26 - 12) / 230, 0, 1), idx = Math.round(Math.pow(k, 0.85) * last);
        const gain = Math.min(255 / Math.max(r, g, b), 1.12);
        const rgb = [r * gain, g * gain, b * gain].map((v) => Math.round(Math.min(255, v)));
        const u = Object.assign({}, top, {
          idx, ch: RAMP[idx], rgb, col: `rgb(${rgb.join(",")})`, hi: `rgb(${rgb.map((v) => Math.min(255, v + 70)).join(",")})`,
          ph: rnd() * 6.28, tm: 0, bg: true, top, under: null,
        });
        top.under = u;
        add.push(u);
      }
      for (const u of add) cells.push(u);
    }

    // Grow: each cell's distance from the seed is measured through the picture,
    // so growth runs along leaves and stems and out into the flowers instead of
    // wiping straight across. Petals (late in the time pass) are slower to cross
    // and blank space slower still, so the green grows first and the flowers fill in.
    function growOrder(rnd) {
      const n = rows * cols;
      // a painting behind the bouquet grows alongside it, timed on its own
      const own = cells.filter((c) => !c.bg), back = cells.filter((c) => c.bg);
      const lead = own.length ? own : cells;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const c of lead) {
        if (c.x < x0) x0 = c.x;
        if (c.x > x1) x1 = c.x;
        if (c.y < y0) y0 = c.y;
        if (c.y > y1) y1 = c.y;
      }
      const f = bouquet.growFrom || o.growFrom || { x: 0.5, y: 0.92 }, tx = x0 + (x1 - x0) * f.x, ty = y0 + (y1 - y0) * f.y;
      let seed = lead[0], best = Infinity;
      for (const c of lead) {
        const d = (c.x - tx) * (c.x - tx) + (c.y - ty) * (c.y - ty);
        if (d < best) {
          best = d;
          seed = c;
        }
      }
      seedPt = { x: seed.x + cellW / 2, y: seed.y + cellH / 2 };
      // the bouquet: blank space (and painting) is slow to cross, so growth runs along its shape
      const cost = new Uint8Array(n).fill(12);
      for (const c of own) cost[c.gi] = 2 + Math.round(clamp(c.tm, 0, 1) * 4);
      const span = TOTAL * 0.8;
      // each part reaches its farthest cell at the end of the span, so both finish together
      const place = (set, D) => {
        let mx = 1;
        for (const c of set) if (D[c.gi] > mx) mx = D[c.gi];
        for (const c of set) {
          c.geo = D[c.gi] / mx;
          c.reveal = o.startDelay + LEAD + Math.pow(c.geo, 0.9) * span + rnd() * 0.035 * span;
        }
      };
      place(own, paths(cost, seed.gi));
      // the painting: an even spread out from the same glint, to the corners
      if (back.length) place(back, paths(new Uint8Array(n).fill(2), seed.gi));
      geoOrder = cells.slice().sort((a, b) => a.geo - b.geo);
    }
    // shortest paths over the grid from one cell, with small whole-number steps (Dial's buckets)
    function paths(cost, from) {
      const n = rows * cols;
      const D = new Int32Array(n).fill(0x7fffffff), NB = 14 * 12 + 1, buckets = Array.from({ length: NB }, () => []);
      const DR = [-1, -1, -1, 0, 0, 1, 1, 1], DC = [-1, 0, 1, -1, 1, -1, 0, 1], WT = [14, 10, 14, 10, 10, 14, 10, 14];
      D[from] = 0;
      buckets[0].push(from);
      for (let cur = 0, pending = 1; pending > 0; cur++) {
        const bk = buckets[cur % NB];
        while (bk.length) {
          const i = bk.pop();
          pending--;
          if (D[i] !== cur) continue;
          const r = (i / cols) | 0, c = i - r * cols;
          for (let k = 0; k < 8; k++) {
            const rr = r + DR[k], cc = c + DC[k];
            if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) continue;
            const j = rr * cols + cc, nd = cur + WT[k] * cost[j];
            if (nd < D[j]) {
              D[j] = nd;
              buckets[nd % NB].push(j);
              pending++;
            }
          }
        }
      }
      return D;
    }

    // Animated parts: each frame is drawn and sampled into characters once.
    function sampleFrame(fn, box, minLum, keepFull) {
      const cw = Math.ceil(W), ch = Math.ceil(H);
      const cv = document.createElement("canvas");
      cv.width = cw;
      cv.height = ch;
      const x = cv.getContext("2d", { willReadFrequently: true });
      x.setTransform(fit.s, 0, 0, fit.s, fit.ox, fit.oy);
      fn(makePainter(x, "color"));
      if (keepFull) keepFull(x.getImageData(0, 0, cw, ch).data);
      const a = toScreen(box.x, box.y), b = toScreen(box.x + box.w, box.y + box.h);
      const c0 = clamp(Math.floor((a.x - gx) / cellW), 0, cols - 1), c1 = clamp(Math.ceil((b.x - gx) / cellW), 0, cols - 1);
      const r0 = clamp(Math.floor((a.y - gy) / cellH), 0, rows - 1), r1 = clamp(Math.ceil((b.y - gy) / cellH), 0, rows - 1);
      const px0 = Math.max(0, Math.floor(gx + c0 * cellW)), py0 = Math.max(0, Math.floor(gy + r0 * cellH));
      const pw = Math.min(cw, Math.ceil(gx + (c1 + 1) * cellW)) - px0, ph = Math.min(ch, Math.ceil(gy + (r1 + 1) * cellH)) - py0;
      if (pw <= 0 || ph <= 0) return [];
      const d = x.getImageData(px0, py0, pw, ph).data, out = [], last = RAMP.length - 1;
      for (let r = r0; r <= r1; r++) {
        const y0 = Math.floor(gy + r * cellH), y1 = Math.min(ch, Math.floor(gy + (r + 1) * cellH));
        for (let c = c0; c <= c1; c++) {
          const xa = Math.floor(gx + c * cellW), xb = Math.min(cw, Math.floor(gx + (c + 1) * cellW));
          let sr = 0, sg = 0, sb = 0, n = 0;
          for (let yy = y0; yy < y1; yy++) {
            for (let xx = xa; xx < xb; xx++) {
              const i = ((yy - py0) * pw + (xx - px0)) * 4;
              if (i < 0 || i >= d.length) continue;
              sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; n++;
            }
          }
          if (!n) continue;
          sr /= n; sg /= n; sb /= n;
          const lum = 0.299 * sr + 0.587 * sg + 0.114 * sb;
          if (lum < (minLum == null ? 45 : minLum)) continue; // faint sprite edges stay see-through
          const noise = ((r * 131 + c * 71) % 97) / 97;
          const k = clamp((lum + (noise - 0.5) * 26 - 12) / 230, 0, 1);
          const idx = Math.round(Math.pow(k, 0.85) * last);
          const mx = Math.max(sr, sg, sb), gain = Math.min(255 / mx, 1.12);
          const rgb = [sr * gain, sg * gain, sb * gain].map((v) => Math.round(Math.min(255, v)));
          out.push({
            x: gx + c * cellW, y: gy + r * cellH, ch: RAMP[idx], idx, rgb, col: `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`,
            hi: `rgb(${rgb.map((v) => Math.min(255, v + 70)).join(",")})`, gi: r * cols + c, tw: 0, dist: false, ox: 0, oy: 0,
          });
        }
      }
      return out;
    }
    let cellsBefore = null, cellsAfter = null, swapped = false;
    let maskPix = null, colorPix = null, threadFrom = 0, threadStrokes = 0, fmodes = new Map();
    let windSet = null, windCells = [], petals = [], lastPetal = 0;
    // a bouquet that can draw itself live (bouquet.live): from the swap on, all of
    // it moves on the wind layer, and its own cells are no longer drawn
    let live = null, liveFrom = 0, liveOwn = null, liveUnder = [], stir = 0;
    let motion = null, motionOn = false, paintCells = [];
    // can the painting move on its own layer from now on?
    function livePainting() {
      if (!o.paintingMotion || reduceMotion || !paintingReady() || !window.PaintingMotion) return false;
      const pos = getComputedStyle(canvas).position;
      if (pos !== "fixed" && pos !== "absolute") return false;
      if (motion === null) motion = window.PaintingMotion.create(canvas, painting, o.paintingMotion) || false;
      return !!motion;
    }
    // How much of each cell a drawing covers (0..1).
    function coverage(draw) {
      const cw = Math.ceil(W), ch = Math.ceil(H);
      const cv = document.createElement("canvas");
      cv.width = cw;
      cv.height = ch;
      const x = cv.getContext("2d", { willReadFrequently: true });
      x.setTransform(fit.s, 0, 0, fit.s, fit.ox, fit.oy);
      draw(makePainter(x, "color"));
      const d = x.getImageData(0, 0, cw, ch).data, out = new Float32Array(rows * cols);
      for (let r = 0; r < rows; r++) {
        const y0 = Math.floor(gy + r * cellH), y1 = Math.min(ch, Math.floor(gy + (r + 1) * cellH));
        for (let c = 0; c < cols; c++) {
          const x0 = Math.floor(gx + c * cellW), x1 = Math.min(cw, Math.floor(gx + (c + 1) * cellW));
          let a = 0, n = 0;
          for (let y = y0; y < y1; y++) for (let xx = x0; xx < x1; xx++, n++) a += d[(y * cw + xx) * 4 + 3];
          out[r * cols + c] = n ? a / n / 255 : 0;
        }
      }
      return out;
    }
    // Which cells are flowers: draw the scene with flowers white and everything else black.
    function maskCells(draw) {
      const cw = Math.ceil(W), ch = Math.ceil(H);
      const cv = document.createElement("canvas");
      cv.width = cw;
      cv.height = ch;
      const x = cv.getContext("2d", { willReadFrequently: true });
      x.setTransform(fit.s, 0, 0, fit.s, fit.ox, fit.oy);
      x.imageSmoothingEnabled = false;
      // Each flower is painted in its own colour: red and green hold a code for it,
      // blue (200-204) how its threads run (fan / swirl / scatter), or (203) that it
      // hangs, like a ribbon, and swings from its top. The codes are spread far
      // apart and kept in a list, so where two flowers' edges blend, the colour in
      // between is not mistaken for a third flower.
      const codes = new Map(); // code -> [flower id, mode]
      const col = (P) => {
        if (P.part !== "flower") return "#000";
        const k = (P.fid * 97) & 0xffff, mode = P.fmode || 0;
        codes.set(k, [P.fid, mode]);
        return `rgb(${k & 255},${k >> 8},${200 + mode})`;
      };
      const P = {
        ctx: x, mode: "mask", part: "other", fid: 0, nextId: 0,
        fill() {
          x.fillStyle = col(this);
          x.fill();
          // silk takes its half-covered edge dots along, or they'd hang in the air behind it
          if (this.part === "flower" && this.fmode >= 3) this.stroke(0, 0, 0);
        },
        stroke(c, t, lw) { x.lineWidth = lw + (this.part === "flower" && this.fmode >= 3 ? (cellW * 1.7) / fit.s : 0); x.strokeStyle = col(this); x.stroke(); },
        detail() {},
      };
      draw(P);
      // cell -> id of the flower or leaf covering it (fully covered pixels only)
      const d = x.getImageData(0, 0, cw, ch).data, map = new Map();
      const silk = [...codes].filter(([, e]) => e[1] >= 3).map(([k, e]) => ({ r: k & 255, g: k >> 8, b: 200 + e[1], id: e[0] }));
      // the flower a pixel belongs to, or -1
      const idAt = (i) => {
        const e = d[i + 2] >= 200 && d[i + 2] <= 204 && codes.get(d[i] + d[i + 1] * 256);
        if (e && e[1] === d[i + 2] - 200) return e[0];
        // silk is painted in many overlapping slices, whose blended edges round its
        // code off by a step or two (never as far as a flower's own 200)
        for (const s of silk) if (Math.abs(d[i] - s.r) < 3 && Math.abs(d[i + 1] - s.g) < 3 && Math.abs(d[i + 2] - s.b) < 3) return s.id;
        return -1;
      };
      maskPix = { d, cw, ch, idAt };
      for (const [id, mode] of codes.values()) fmodes.set(id, mode);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          for (const [fx, fy] of [[0.5, 0.5], [0.25, 0.3], [0.75, 0.3], [0.25, 0.7], [0.75, 0.7]]) {
            const px = Math.min(cw - 1, Math.floor(gx + (c + fx) * cellW)), py = Math.min(ch - 1, Math.floor(gy + (r + fy) * cellH));
            const i = (py * cw + px) * 4;
            const id = idAt(i);
            if (id >= 0) {
              map.set(r * cols + c, id);
              break;
            }
          }
        }
      }
      return map;
    }
    // A soft breeze: the overall strength drifts, with an occasional gentle gust.
    const gustAt = (t) => 0.8 + 0.2 * Math.sin(t * 0.5) + 0.35 * Math.pow(Math.max(0, Math.sin(t * 0.23 + 1.3)), 6);
    let groups = new Map();
    function buildGroups() {
      groups = new Map();
      for (const c of windCells) {
        let g = groups.get(c.fid);
        if (!g) groups.set(c.fid, (g = { n: 0, sx: 0, sy: 0, top: 1e9, bot: -1e9, left: 1e9, right: -1e9, cells: [] }));
        g.n++;
        g.cells.push(c);
        g.left = Math.min(g.left, c.x);
        g.right = Math.max(g.right, c.x + cellW);
        g.sx += c.x + cellW / 2;
        g.sy += c.y + cellH / 2;
        g.top = Math.min(g.top, c.y);
        g.bot = Math.max(g.bot, c.y + cellH);
      }
      for (const [id, g] of groups) {
        const h = (Math.sin(id * 12.9898) * 43758.5453) % 1, h2 = (Math.sin(id * 78.233) * 12345.678) % 1;
        g.cx = g.sx / g.n;
        g.cy = g.sy / g.n;
        const half = Math.max(cellH, (g.bot - g.top) / 2);
        // each head nods around a point on its stem, below it
        g.px = g.cx;
        g.py = g.cy + half * 1.8;
        g.ph = Math.abs(h) * 6.283;
        g.w = 1.3 + Math.abs(h2) * 0.9;
        g.amp = 0.045 + Math.abs(h2) * 0.035; // radians: a few degrees
        if (fmodes.get(id) === 3) {
          // a hanging ribbon swings from where it is tied, a little quicker, longer ones less far
          let sx = 0, n = 0;
          for (const c of g.cells) if (c.y < g.top + cellH * 4) {
            sx += c.x + cellW / 2;
            n++;
          }
          g.px = n ? sx / n : g.cx;
          g.py = g.top;
          g.w = 1.7 + Math.abs(h2) * 1.1;
          g.amp = 0.02;
          g.wave = { side: 0, from: g.top, len: Math.max(1, g.bot - g.top), size: 0.2 };
        } else if (fmodes.get(id) === 4) {
          // a bow's loop flutters from the knot, the side nearer the bouquet's middle
          const right = g.cx < fit.ox + (bouquet.width * fit.s) / 2;
          g.px = right ? g.right : g.left;
          g.py = g.cy;
          g.amp = 0.05;
          g.wave = { side: right ? -1 : 1, from: g.px, len: Math.max(1, g.right - g.left), size: 0.12 };
        }
        g.cos = 1;
        g.sin = 0;
      }
    }
    /*
     * Thread pictures: each flower and leaf redrawn as thousands of fine
     * strokes in its own colours, fanning out from its centre, with a glowing
     * hairy fringe, faint connecting threads and speckles on pink/red petals.
     */
    function buildThreads() {
      threadStrokes = 0;
      if (!maskPix || !colorPix) return;
      const { d: md, cw } = maskPix, cd = colorPix;
      const ch = maskPix.ch;
      const scale = clamp(Math.min(W, H) / 700, 0.55, 1.6);
      const idAt = (x, y) => {
        if (x < 0 || y < 0 || x >= cw || y >= ch) return -1;
        return maskPix.idAt((y * cw + x) * 4);
      };
      // how many strokes the whole picture can afford
      let area = 0;
      for (const g of groups.values()) area += (g.right - g.left) * (g.bot - g.top);
      const CAP = W * H > 600000 ? 46000 : 26000;
      const step = 2, keep = Math.min(1, CAP / Math.max(1, area / (step * step) * 0.75));
      const rnd = mulberry32(4242);
      for (const [fid, g] of groups) {
        const pad = Math.ceil(10 * scale);
        const x0 = Math.max(0, Math.floor(g.left) - pad), y0 = Math.max(0, Math.floor(g.top) - pad);
        const x1 = Math.min(cw - 1, Math.ceil(g.right) + pad), y1 = Math.min(ch - 1, Math.ceil(g.bot) + pad);
        const w = x1 - x0, h = y1 - y0;
        if (w < 4 || h < 4) continue;
        const cv = document.createElement("canvas");
        cv.width = Math.ceil(w * dpr);
        cv.height = Math.ceil(h * dpr);
        const x = cv.getContext("2d");
        x.setTransform(dpr, 0, 0, dpr, -x0 * dpr, -y0 * dpr);
        x.lineCap = "round";
        const inner = [], edge = [];
        for (let yy = y0; yy <= y1; yy += step) {
          for (let xx = x0; xx <= x1; xx += step) {
            if (idAt(xx, yy) !== fid) continue;
            const e = idAt(xx + 3, yy) !== fid || idAt(xx - 3, yy) !== fid || idAt(xx, yy + 3) !== fid || idAt(xx, yy - 3) !== fid;
            (e ? edge : inner).push(xx, yy);
          }
        }
        if (!inner.length) continue;
        const mode = fmodes.get(fid) || 0; // 0 fan out, 1 swirl round (roses), 2 scatter (florets)
        const colAt = (xx, yy) => {
          const i = (yy * cw + xx) * 4;
          return [cd[i], cd[i + 1], cd[i + 2]];
        };
        // faint threads strung across the flower, behind everything
        x.lineWidth = 0.5;
        x.strokeStyle = "rgba(210,210,220,0.10)";
        x.beginPath();
        const nConn = Math.min(14, 3 + Math.floor(inner.length / 400));
        for (let k = 0; k < nConn; k++) {
          const a = 2 * Math.floor(rnd() * (inner.length / 2)), b = 2 * Math.floor(rnd() * (inner.length / 2));
          x.moveTo(inner[a], inner[a + 1]);
          x.lineTo(inner[b] + (rnd() - 0.5) * 40 * scale, inner[b + 1] + (rnd() - 0.5) * 40 * scale);
        }
        x.stroke();
        // the fibres
        x.lineWidth = 0.75;
        for (let k = 0; k < inner.length; k += 2) {
          if (rnd() > keep) continue;
          const px = inner[k], py = inner[k + 1];
          const c = colAt(px, py), lum = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
          if (lum < 16) continue;
          const base = Math.atan2(py - g.cy, px - g.cx);
          const ang = mode === 1 ? base + Math.PI / 2 + 0.35 + (rnd() - 0.5) * 0.5 : mode === 2 ? rnd() * Math.PI * 2 : base + (rnd() - 0.5) * 0.7;
          const len = (mode === 2 ? 1.6 + rnd() * 2.2 : 2.2 + rnd() * 4) * scale, j = 0.88 + rnd() * 0.26;
          x.strokeStyle = `rgba(${Math.min(255, c[0] * j) | 0},${Math.min(255, c[1] * j) | 0},${Math.min(255, c[2] * j) | 0},0.9)`;
          x.beginPath();
          x.moveTo(px - Math.cos(ang) * len * 0.5, py - Math.sin(ang) * len * 0.5);
          x.lineTo(px + Math.cos(ang) * len * 0.5, py + Math.sin(ang) * len * 0.5);
          x.stroke();
          threadStrokes++;
          // speckles on pink, magenta and red petals
          if (c[0] > 150 && c[1] < 120 && rnd() < 0.025) {
            x.fillStyle = "rgba(90,8,36,0.75)";
            x.beginPath();
            x.arc(px, py, 0.8 * scale, 0, Math.PI * 2);
            x.fill();
          }
        }
        // the glowing, hairy fringe
        x.lineWidth = 0.6;
        for (let k = 0; k < edge.length; k += 2) {
          if (rnd() > Math.min(1, keep * 1.4)) continue;
          const px = edge[k], py = edge[k + 1];
          const c = colAt(px, py);
          const ang = Math.atan2(py - g.cy, px - g.cx) + (rnd() - 0.5) * 0.9;
          const len = (mode === 1 ? 1.8 + rnd() * 3.5 : 2.5 + rnd() * 6) * scale;
          x.strokeStyle = `rgba(${(255 + c[0]) >> 1},${(244 + c[1]) >> 1},${(250 + c[2]) >> 1},0.6)`;
          x.beginPath();
          x.moveTo(px, py);
          x.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len);
          x.stroke();
          threadStrokes++;
        }
        g.thread = { cv, x0, y0, w, h };
      }
      // ASCII stays crisp at each flower's border and fades inside
      for (const c of windCells) {
        const n = [c.gi - 1, c.gi + 1, c.gi - cols, c.gi + cols];
        c.edge = n.some((k) => !windSet.has(k) || windSet.get(k) !== c.fid);
      }
    }
    // Each flower's dots drawn once into its own picture (full, and dimmed
    // inside where threads cover it); the breeze then only rotates pictures.
    function buildGroupPictures() {
      const dimIn = DOT ? 0.88 : 0.18; // dots stay bright under the threads, so light flowers keep their colour
      const ps = Math.min(dpr, 1.25); // pictures don't need full retina resolution
      for (const g of groups.values()) {
        // one picture covers the flower's dots and its threads
        const T = g.thread;
        const x0 = Math.floor(T ? Math.min(T.x0, g.left - 2) : g.left - 2), y0 = Math.floor(T ? Math.min(T.y0, g.top - 2) : g.top - 2);
        const x1 = Math.ceil(T ? Math.max(T.x0 + T.w, g.right + 2) : g.right + 2), y1 = Math.ceil(T ? Math.max(T.y0 + T.h, g.bot + 2) : g.bot + 2);
        const w = x1 - x0, h = y1 - y0;
        const make = (dim) => {
          const cv = document.createElement("canvas");
          cv.width = Math.max(1, Math.ceil(w * ps));
          cv.height = Math.max(1, Math.ceil(h * ps));
          const x = cv.getContext("2d");
          x.setTransform(ps, 0, 0, ps, -x0 * ps, -y0 * ps);
          x.font = ctx.font;
          x.textBaseline = "top";
          for (const c of g.cells) {
            if (motionOn) {
              // over the moving painting a swaying flower carries its own dark ground,
              // so the painting shows where it moves away from, not through it
              if (!c.back) c.back = `rgb(${c.rgb.map((v) => Math.round(v * 0.3)).join(",")})`;
              x.globalAlpha = 1;
              x.fillStyle = c.back;
              x.fillRect(c.x, c.y, cellW, cellH);
            }
            x.globalAlpha = dim && !c.edge ? dimIn : 1;
            x.fillStyle = c.col;
            glyph(x, c.ch, c.x, c.y, c.idx);
          }
          if (dim && T) {
            x.globalAlpha = 1;
            x.drawImage(T.cv, T.x0, T.y0, T.w, T.h);
          }
          return cv;
        };
        g.pic = { x0, y0, w, h, full: make(false), dim: T ? make(true) : null };
      }
    }

    // How far silk is pushed aside at a point: a wave that runs from where it is
    // tied to its free end, growing on the way. A hanging tail moves sideways
    // (v is y), a bow's loop up and down (v is x).
    function rippleAt(g, v, t, gust) {
      const w = g.wave, u = clamp(((v - w.from) * (w.side || 1)) / w.len, 0, 1);
      return w.len * w.size * gust * Math.pow(u, 1.3) * (Math.sin(t * g.w * 1.25 + g.ph - u * 5) + 0.35 * Math.sin(t * g.w * 2.1 + g.ph * 2 - u * 9));
    }
    // the picture in strips one dot wide, each pushed by the wave
    function drawRipple(g, P, cv) {
      const kx = cv.width / P.w, ky = cv.height / P.h;
      if (g.wave.side) {
        for (let x = g.left; x < g.right; x += cellW) {
          const w = cellW + 0.4;
          wctx.drawImage(cv, (x - P.x0) * kx, 0, w * kx, cv.height, x, P.y0 + g.ripple(x), w, P.h);
        }
      } else {
        for (let y = g.top; y < g.bot; y += cellH) {
          const h = cellH + 0.4;
          wctx.drawImage(cv, 0, (y - P.y0) * ky, cv.width, h * ky, P.x0 + g.ripple(y), y, P.w, h);
        }
      }
    }

    // the live bouquet, in the page's own dots on the page's own grid; the
    // flowers' groups follow it, so whatever sits on them moves along
    function drawLive(t) {
      if (!liveFrom) liveFrom = t;
      const k = clamp((t - liveFrom) / 2.5, 0, 1), on = o.interactive && pointer.active;
      stir += ((on ? 1 : 0) - stir) * (on ? 0.12 : 0.05);
      if (on) live.at = { x: (pointer.x - fit.ox) / fit.s, y: (pointer.y - fit.oy) / fit.s, r: (o.repelRadius * 1.2) / fit.s };
      const b = live.box, px = (v) => Math.round(v * dpr) / dpr, bx = px(fit.ox + b.x * fit.s), by = px(fit.oy + b.y * fit.s);
      const pic = live.render({
        scale: fit.s * dpr, cell: cellW * dpr, grid: [(gx - bx) * dpr, (gy - by) * dpr], t: t - liveFrom, k: k * k * (3 - 2 * k),
        pointer: live.at ? Object.assign({ on: stir }, live.at) : null,
      });
      if (!pic) return;
      wctx.clearRect(0, 0, W, H);
      wctx.globalAlpha = 1;
      wctx.drawImage(pic, bx, by, pic.width / dpr, pic.height / dpr);
      for (const g of groups.values()) {
        const h = g.head;
        g.cos = Math.cos(h ? h.a : 0);
        g.sin = Math.sin(h ? h.a : 0);
        g.dx = h ? h.dx * fit.s : 0;
        g.dy = h ? h.dy * fit.s : 0;
      }
    }

    function drawWind(t) {
      if (live) return drawLive(t);
      const gust = gustAt(t);
      for (const g of groups.values()) {
        const a = g.amp * (g.wave ? 1 : o.sway) * (Math.sin(t * g.w + g.ph) * gust + 0.35 * (gust - 0.8) * 2);
        g.cos = Math.cos(a);
        g.sin = Math.sin(a);
        if (g.wave) g.ripple = (v) => rippleAt(g, v, t, gust);
      }
      wctx.clearRect(0, 0, W, H);
      if (!threadFrom) threadFrom = t;
      const fade = clamp((t - threadFrom) / 1.6, 0, 1); // threads grow in over the letters
      const R = o.repelRadius;
      for (const g of groups.values()) {
        const near = o.interactive && (g.moving || (pointer.active && pointer.x > g.left - R && pointer.x < g.right + R && pointer.y > g.top - R && pointer.y < g.bot + R));
        const P = g.pic;
        if (P) {
          wctx.save();
          wctx.translate(g.px, g.py);
          wctx.transform(g.cos, g.sin, -g.sin, g.cos, 0, 0);
          wctx.translate(-g.px, -g.py);
          if (P.dim && fade > 0) {
            if (fade < 1) {
              wctx.globalAlpha = 1 - fade;
              wctx.drawImage(P.full, P.x0, P.y0, P.w, P.h);
            }
            wctx.globalAlpha = fade;
            wctx.drawImage(P.dim, P.x0, P.y0, P.w, P.h);
          } else {
            wctx.globalAlpha = 1;
            if (g.wave) drawRipple(g, P, P.full);
            else wctx.drawImage(P.full, P.x0, P.y0, P.w, P.h);
          }
          wctx.restore();
        }
        if (!near) continue;
        // the cursor or a finger pushes swaying dots aside: only the dots it
        // touches are lifted out of the picture and drawn where they're pushed
        let moving = false;
        for (const c of g.cells) {
          let rx = c.x + cellW / 2 - g.px, ry = c.y + cellH / 2 - g.py;
          if (g.wave) {
            if (g.wave.side) ry += g.ripple(c.x);
            else rx += g.ripple(c.y);
          }
          const x = g.px + rx * g.cos - ry * g.sin - cellW / 2, y = g.py + rx * g.sin + ry * g.cos - cellH / 2;
          let tx = 0, ty = 0;
          if (pointer.active) {
            const dx = x + cellW / 2 - pointer.x, dy = y + cellH / 2 - pointer.y;
            if (dx * dx + dy * dy < R * R) {
              const d = Math.hypot(dx, dy) || 1, f = 1 - d / R, push = (f * R * 0.75 + f * f * R * 0.5) * (0.55 + (c.ph / 6.28) * 0.9);
              tx = (dx / d) * push;
              ty = (dy / d) * push;
            }
          }
          if (!tx && !ty && !c.ox && !c.oy) continue;
          c.ox += (tx - c.ox) * (tx || ty ? 0.22 : 0.07);
          c.oy += (ty - c.oy) * (tx || ty ? 0.22 : 0.07);
          if (Math.abs(c.ox) + Math.abs(c.oy) > 0.3) moving = true;
          else c.ox = c.oy = 0;
          wctx.globalCompositeOperation = "destination-out";
          wctx.globalAlpha = 1;
          wctx.fillRect(x - 0.5, y - 0.5, cellW + 1, cellH + 1);
          wctx.globalCompositeOperation = "source-over";
          wctx.globalAlpha = g.thread && !c.edge ? 1 - (DOT ? 0.12 : 0.82) * fade : 1;
          wctx.fillStyle = c.col;
          glyph(wctx, c.ch, x + c.ox, y + c.oy, c.idx);
        }
        g.moving = moving;
      }
      wctx.globalAlpha = 1;
    }
    // loose petals blown off the flowers
    const PETAL_CH = "o*'`.";
    function drawPetals(t, dt) {
      if (!windCells.length) return;
      const g = gustAt(t);
      if (petals.length < 10 && t - lastPetal > 0.9 / g) {
        lastPetal = t;
        const src = windCells[Math.floor(Math.random() * windCells.length)];
        if (src.rgb[0] > src.rgb[1] * 1.4 || src.rgb[1] > 200) {
          petals.push({ x: src.x, y: src.y, vx: (18 + Math.random() * 26) * (W / 1200 + 0.5), vy: 6 + Math.random() * 14, born: t, life: 4 + Math.random() * 3, ph: Math.random() * 6.28, col: src.col, s: 1, ch: PETAL_CH[Math.floor(Math.random() * PETAL_CH.length)] });
        }
      }
      ctx.shadowBlur = cellH * 0.8;
      const font = ctx.font;
      for (let i = petals.length - 1; i >= 0; i--) {
        const p = petals[i], age = t - p.born;
        if (age > p.life || p.x > W + 20) { petals.splice(i, 1); continue; }
        p.x += p.vx * g * dt;
        p.y += (p.vy + Math.sin(age * 3 + p.ph) * 18) * dt;
        ctx.globalAlpha = Math.min(1, age * 2) * Math.min(1, (p.life - age) / 1.2);
        ctx.shadowColor = ctx.fillStyle = p.col;
        // petals tumble: the glyph thins as it turns edge-on
        ctx.font = `bold ${Math.round(cellH * p.s)}px ${FONT}`;
        if (DOT) {
          // a tumbling petal: an oval that thins as it turns
          const rx = cellW * 1.6 * (0.35 + 0.65 * Math.abs(Math.sin(age * 4 + p.ph))), ry = cellW * 1.1;
          ctx.beginPath();
          ctx.ellipse(p.x + Math.sin(age * 2 + p.ph) * cellW * 2, p.y, rx, ry, age * 1.5 + p.ph, 0, Math.PI * 2);
          ctx.fill();
        } else ctx.fillText(Math.sin(age * 4 + p.ph) > -0.4 ? p.ch : "'", p.x + Math.sin(age * 2 + p.ph) * cellW, p.y);
      }
      ctx.font = font;
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
    }
    // ---- sparkles, glints, bubbles and bursts of sparks (grow + ambient) ----
    const FX = { sparks: [], glints: [], bubbles: [], streaks: [], seeded: false, nextGlint: 0, nextBurst: 0, nextBreath: 0 };
    const fxK = () => clamp(Math.min(W, H) / 900, 0.35, 1.2); // size of the effects
    const areaK = () => clamp((W * H) / 1.3e6, 0.12, 1.3); // how many of them
    const SPARK_CH = "+*.";
    const WHITE = o.motes === "white";
    function fxReset(keepBubbles) {
      FX.sparks = [];
      FX.glints = [];
      FX.streaks = [];
      FX.seeded = false;
      FX.nextGlint = FX.nextBurst = FX.nextBreath = 0;
      if (keepBubbles) FX.bubbles = FX.bubbles.filter((b) => !b.breath);
      else {
        FX.bubbles = [];
        if (!o.ambient || reduceMotion) return;
        const nb = Math.round(clamp((W * H) / (WHITE ? 26000 : 42000), 3, WHITE ? 64 : 40));
        for (let i = 0; i < nb; i++) FX.bubbles.push(newBubble(Math.random() * H));
      }
    }
    function newBubble(y, x, breath, born) {
      const k = Math.max(0.6, fxK());
      return {
        x: x == null ? Math.random() * W : x, y,
        r: (WHITE ? 0.5 + Math.random() * 1.1 : 1.3 + Math.random() * 2) * k * (breath ? 1.15 : 1),
        vy: (breath ? 28 + Math.random() * 22 : 7 + Math.random() * 16) * k,
        amp: (breath ? 6 : 3) + Math.random() * 7, w: 0.6 + Math.random() * 1.2, ph: Math.random() * TAU,
        a: breath ? 0.5 + Math.random() * 0.3 : WHITE ? 0.3 + Math.random() * 0.5 : 0.12 + Math.random() * 0.28,
        ch: Math.random() < 0.7 ? "o" : "0", breath: !!breath, born: born || 0,
      };
    }
    function addSpark(x, y, t, vx, vy) {
      if (FX.sparks.length > 700) return;
      const u = Math.random();
      FX.sparks.push({ x, y, vx, vy, born: t, life: 0.5 + Math.random() * 1.1, ph: Math.random() * TAU, kind: u < 0.62 ? 0 : u < 0.86 ? 1 : 2, grey: Math.random() < 0.25 });
    }
    function addGlint(x, y, t, size) {
      FX.glints.push({ x, y, born: t, life: 0.8 + 0.5 * size, s: size });
    }
    function sparkAround(x, y, t, n, radius) {
      const k = fxK();
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, d = radius * Math.pow(Math.random(), 0.7), v = (4 + Math.random() * 14) * k;
        addSpark(x + Math.cos(a) * d, y + Math.sin(a) * d, t, Math.cos(a) * v, Math.sin(a) * v);
      }
    }
    // cells born this frame shed sparkles into the dark just past the growth
    // front (not over the picture, where they would vanish), drifting on outward
    function growSparks(i0, i1, t, dt) {
      const k = fxK(), want = Math.min(i1 - i0, Math.floor(200 * areaK() * dt + Math.random()));
      for (let n = 0, tries = 0; n < want && tries < want * 4; tries++) {
        const c = cells[i0 + Math.floor(Math.random() * (i1 - i0))];
        const a = Math.random() * TAU, d = (8 + 60 * Math.pow(Math.random(), 1.4)) * k, v = (5 + Math.random() * 10) * k;
        const x = c.x + cellW / 2 + Math.cos(a) * d, y = c.y + cellH / 2 + Math.sin(a) * d;
        const gc = Math.floor((x - gx) / cellW), gr = Math.floor((y - gy) / cellH);
        const under = gc >= 0 && gc < cols && gr >= 0 && gr < rows && grid[gr * cols + gc];
        if (under && under.reveal <= t) continue; // already grown there
        let vx = Math.cos(a) * v, vy = Math.sin(a) * v;
        if (seedPt) {
          const dx = c.x - seedPt.x, dy = c.y - seedPt.y, m = Math.hypot(dx, dy) || 1;
          vx += (dx / m) * 10 * k;
          vy += (dy / m) * 10 * k;
        }
        addSpark(x, y, t, vx, vy);
        n++;
      }
    }
    // where effects rise from: the picture's cells (and the moving painting's, which have left them)
    const fxPool = () => (motionOn && paintCells.length && Math.random() < 0.55 ? paintCells : cells);
    const pickCell = (n, better) => {
      const pool = fxPool();
      let best = pool[Math.floor(Math.random() * pool.length)];
      for (let i = 1; i < n; i++) {
        const c = pool[Math.floor(Math.random() * pool.length)];
        if (better(c, best)) best = c;
      }
      return best;
    };
    const brightCell = () => pickCell(14, (a, b) => a.idx > b.idx);
    // once formed: loose sparkles, a glint now and then, a few bubbles let go, a burst of sparks
    function ambientEvents(t, dt) {
      if (!o.ambient || reduceMotion || !done || !cells.length) return;
      const k = fxK();
      if (!FX.nextGlint) {
        FX.nextGlint = t + 1.2;
        FX.nextBreath = t + 2.4;
        FX.nextBurst = t + 3.6;
      }
      let n = 5 * areaK() * dt;
      for (; n > 0; n -= 1) {
        if (Math.random() >= n) continue;
        const pool = fxPool(), c = pool[Math.floor(Math.random() * pool.length)];
        sparkAround(c.x + cellW / 2, c.y + cellH / 2, t, 1, 26 * k);
      }
      if (t > FX.nextGlint) {
        const c = brightCell();
        addGlint(c.x + cellW / 2, c.y + cellH / 2, t, 0.4 + Math.random() * 0.25);
        FX.nextGlint = t + 3.5 + Math.random() * 4;
      }
      if (t > FX.nextBreath) {
        const c = pickCell(24, (a, b) => a.y < b.y);
        const m = 3 + Math.floor(Math.random() * 3);
        for (let i = 0; i < m; i++) FX.bubbles.push(newBubble(c.y + i * 10 * k, c.x + cellW / 2 + (Math.random() - 0.5) * 8 * k, true, t + i * 0.22));
        FX.nextBreath = t + 4.5 + Math.random() * 4;
      }
      if (t > FX.nextBurst) {
        const c0 = brightCell();
        burstAt(c0.x + cellW / 2, c0.y + cellH / 2, t, () => (Math.random() < 0.5 ? c0.hi : cells[Math.floor(Math.random() * cells.length)].hi));
        FX.nextBurst = t + 7.5 + Math.random() * 6;
      }
    }
    // sparks flying out in every direction from one point, each a coloured streak
    function burstAt(x, y, t, colour) {
      const k = fxK(), m = Math.round(24 + 24 * Math.min(1, areaK()));
      for (let i = 0; i < m; i++) {
        const a = Math.random() * TAU, v = (220 + Math.random() * 420) * k;
        FX.streaks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, born: t, life: 1.1 + Math.random() * 1.3, col: colour(i) });
      }
      addGlint(x, y, t, 0.35);
      sparkAround(x, y, t, 10, 30 * k);
    }
    // bubbles drift up behind the picture (the ones a flower let go are drawn in front)
    function drawBubbles(t, dt, front) {
      if (!FX.bubbles.length) return;
      ctx.lineWidth = 1;
      for (let i = FX.bubbles.length - 1; i >= 0; i--) {
        const b = FX.bubbles[i];
        if ((b.breath || !!painting) !== front) continue;
        if (t < b.born) continue;
        b.y -= b.vy * dt;
        if (b.y < -14) {
          if (b.breath) {
            FX.bubbles.splice(i, 1);
            continue;
          }
          Object.assign(b, newBubble(H + 10));
        }
        const x = b.x + Math.sin(t * b.w + b.ph) * b.amp;
        ctx.globalAlpha = b.a * (b.breath ? Math.min(1, (t - b.born) * 3) : 1);
        const col = WHITE ? "#ffffff" : b.breath ? "#d6e6ff" : "#7d8ea8";
        if (DOT && WHITE) {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(x, b.y, b.r, 0, TAU);
          ctx.fill();
        } else if (DOT) {
          ctx.strokeStyle = col;
          ctx.beginPath();
          ctx.arc(x, b.y, b.r, 0, TAU);
          ctx.stroke();
        } else {
          ctx.fillStyle = col;
          ctx.fillText(b.ch, x, b.y);
        }
      }
      ctx.globalAlpha = 1;
    }
    // a bold little "+", "*" or "." like the reel's, drawn as strokes in dot mode
    function drawSpark(x, y, kind, s, th) {
      if (!DOT) return ctx.fillText(SPARK_CH[kind], x - cellW / 2, y - cellH / 2);
      const h = th / 2;
      if (kind === 2) return ctx.fillRect(x - h, y - h, th, th);
      ctx.fillRect(x - s, y - h, s * 2, th);
      ctx.fillRect(x - h, y - s, th, s * 2);
      if (kind === 1) {
        const q = s * 0.62;
        ctx.fillRect(x - q - h, y - q - h, th, th);
        ctx.fillRect(x + q - h, y - q - h, th, th);
        ctx.fillRect(x - q - h, y + q - h, th, th);
        ctx.fillRect(x + q - h, y + q - h, th, th);
      }
    }
    const STREAK_CH = ["-", "\\", "|", "/"];
    function drawFx(t, dt) {
      const k = fxK(), s = clamp(4.2 * k, 2, 5), th = clamp(1.5 * k, 1, 1.6);
      drawBubbles(t, dt, true);
      const sp = FX.sparks, damp = Math.exp(-1.2 * dt);
      for (let i = sp.length - 1; i >= 0; i--) {
        const p = sp[i], age = t - p.born;
        if (age > p.life || age < 0) {
          sp[i] = sp[sp.length - 1];
          sp.pop();
          continue;
        }
        p.vx *= damp;
        p.vy *= damp;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        // sparkles flicker between white and grey as they fade
        ctx.globalAlpha = Math.pow(1 - age / p.life, 0.7) * (0.6 + 0.4 * Math.abs(Math.sin(age * 9 + p.ph))) * Math.min(1, age * 12);
        ctx.fillStyle = p.grey ? "#9a9da6" : "#f6f8ff";
        drawSpark(p.x, p.y, p.kind, s, th);
      }
      const st = FX.streaks, sdamp = Math.exp(-1.2 * dt);
      ctx.lineWidth = 1;
      for (let i = st.length - 1; i >= 0; i--) {
        const p = st[i], q = (t - p.born) / p.life;
        if (q >= 1 || q < 0) {
          st[i] = st[st.length - 1];
          st.pop();
          continue;
        }
        p.vx *= sdamp;
        p.vy = p.vy * sdamp + 16 * k * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        ctx.globalAlpha = (1 - q) * 0.9;
        if (DOT) {
          ctx.strokeStyle = p.col;
          ctx.beginPath();
          ctx.moveTo(p.x - p.vx * 0.14, p.y - p.vy * 0.14);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          ctx.fillStyle = "#fff";
          ctx.fillRect(p.x - 0.75, p.y - 0.75, 1.5, 1.5);
        } else {
          const a = ((Math.atan2(p.vy, p.vx) % Math.PI) + Math.PI) % Math.PI;
          ctx.fillStyle = p.col;
          ctx.fillText(STREAK_CH[Math.round(a / (Math.PI / 4)) % 4], p.x - cellW / 2, p.y - cellH / 2);
          ctx.globalAlpha *= 0.5;
          ctx.fillText("'", p.x - p.vx * 0.06 - cellW / 2, p.y - p.vy * 0.06 - cellH / 2);
        }
      }
      // glint: a bright core, a long dashed ray across and shorter ones up, down and aslant
      for (let i = FX.glints.length - 1; i >= 0; i--) {
        const g = FX.glints[i], q = (t - g.born) / g.life;
        if (q >= 1 || q < 0) {
          FX.glints.splice(i, 1);
          continue;
        }
        const I = q < 0.18 ? q / 0.18 : Math.pow(1 - (q - 0.18) / 0.82, 1.6);
        const L = 170 * k * g.s * (0.6 + 0.4 * I), V = L * 0.5, Dg = L * 0.16;
        const ray = (x0, y0, x1, y1) => {
          const gr = ctx.createLinearGradient(x0, y0, x1, y1);
          gr.addColorStop(0, "rgba(220,236,255,0)");
          gr.addColorStop(0.5, "rgba(236,246,255,0.95)");
          gr.addColorStop(1, "rgba(220,236,255,0)");
          ctx.strokeStyle = gr;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();
        };
        ctx.globalAlpha = I;
        const dash = Math.max(2, 4 * k);
        ctx.setLineDash([dash, dash * 1.6]);
        ray(g.x - L, g.y + 0.5, g.x + L, g.y + 0.5);
        ctx.setLineDash([]);
        ray(g.x + 0.5, g.y - V, g.x + 0.5, g.y + V);
        ray(g.x - Dg, g.y - Dg, g.x + Dg, g.y + Dg);
        ray(g.x - Dg, g.y + Dg, g.x + Dg, g.y - Dg);
        const R = 9 * k * g.s * I + 1, rg = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, R);
        rg.addColorStop(0, "rgba(255,255,255,1)");
        rg.addColorStop(0.35, "rgba(190,230,255,0.75)");
        rg.addColorStop(1, "rgba(120,190,255,0)");
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(g.x, g.y, R, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // grow: once everything has formed, one bright wave runs out from the seed
    function drawFlash(t) {
      if (!GROW || t < flashT0 || t > endT || !geoOrder.length || reduceMotion) return;
      const F = ((t - flashT0) / FLASH) * (1 + BAND), lo = F - BAND;
      let a = 0, b = geoOrder.length;
      while (a < b) {
        const m = (a + b) >> 1;
        if (geoOrder[m].geo < lo) a = m + 1;
        else b = m;
      }
      ctx.fillStyle = "#fff";
      for (let i = a; i < geoOrder.length; i++) {
        const c = geoOrder[i];
        if (c.geo > F) break;
        if (c.top && c.top.on) continue;
        ctx.globalAlpha = 0.7 * Math.sin(((c.geo - lo) / BAND) * Math.PI);
        glyph(ctx, c.ch, c.x, c.y, c.idx);
      }
      ctx.globalAlpha = 1;
    }

    /*
     * Critters (js/critters.js) live on the same grid as the bouquet. Each one is
     * painted small, one pixel per cell, and drawDots turns that into dots (or
     * characters): every cell's size follows its brightness and its colour is
     * brightened the way the bouquet's is. The dots are stamped in white onto a
     * scratch canvas and coloured in a single draw, so a large animal stays cheap.
     *   behind: skip cells the bouquet covers, so the animal passes behind it
     *   cover:  black out the cells under the animal first, so nothing shows through
     *   reveal(i, j): 0 hidden, 1 shown, 2 shown white (just grown)
     */
    function drawDots(src, x0, y0, opt) {
      const w = src.width, h = src.height, S = opt.cache || (opt.cache = {});
      if (!w || !h) return;
      const c0 = Math.round((x0 - gx) / cellW), r0 = Math.round((y0 - gy) / cellH);
      const d = src.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, w, h).data;
      if (!S.col || S.col.width !== w || S.col.height !== h) {
        S.col = document.createElement("canvas");
        S.col.width = w;
        S.col.height = h;
        S.cx = S.col.getContext("2d");
        S.img = S.cx.createImageData(w, h);
        S.mask = document.createElement("canvas");
        S.mask.width = w;
        S.mask.height = h;
        S.mx = S.mask.getContext("2d");
        S.mimg = S.mx.createImageData(w, h);
      }
      const bw = Math.ceil(w * cellW), bh = Math.ceil(h * cellH);
      if (!S.box || S.bw !== bw || S.bh !== bh || S.dpr !== dpr || S.font !== ctx.font) {
        S.box = S.box || document.createElement("canvas");
        S.box.width = Math.max(1, Math.ceil(bw * dpr));
        S.box.height = Math.max(1, Math.ceil(bh * dpr));
        S.bx = S.box.getContext("2d");
        S.bw = bw;
        S.bh = bh;
        S.dpr = dpr;
        S.font = ctx.font;
      }
      const out = S.img.data, mask = S.mimg.data, bx = S.bx, last = RAMP.length - 1;
      out.fill(0);
      mask.fill(0);
      bx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bx.globalCompositeOperation = "source-over";
      bx.clearRect(0, 0, bw, bh);
      bx.fillStyle = "#fff";
      bx.font = ctx.font;
      bx.textBaseline = "top";
      let any = false;
      for (let j = 0; j < h; j++) {
        const r = r0 + j;
        if (r < 0 || r >= rows) continue;
        for (let i = 0; i < w; i++) {
          const c = c0 + i;
          if (c < 0 || c >= cols) continue;
          const p = (j * w + i) * 4, a = d[p + 3];
          if (a < 50) continue;
          if (opt.behind && grid[r * cols + c]) continue;
          const st = opt.reveal ? opt.reveal(i, j) : 1;
          if (!st) continue;
          if (opt.cover) mask[p + 3] = 255;
          const af = a / 255, sr = d[p] * af, sg = d[p + 1] * af, sb = d[p + 2] * af;
          const lum = 0.299 * sr + 0.587 * sg + 0.114 * sb;
          if (lum < 10) continue;
          const noise = ((r * 131 + c * 71) % 97) / 97;
          const idx = Math.round(Math.pow(clamp((lum + (noise - 0.5) * 26 - 12) / 230, 0, 1), 0.85) * last);
          const gain = st === 2 ? 0 : Math.min(255 / Math.max(sr, sg, sb), 1.12);
          out[p] = st === 2 ? 255 : sr * gain;
          out[p + 1] = st === 2 ? 255 : sg * gain;
          out[p + 2] = st === 2 ? 255 : sb * gain;
          out[p + 3] = 255;
          glyph(bx, RAMP[idx], i * cellW, j * cellH, idx);
          any = true;
        }
      }
      const X = gx + c0 * cellW, Y = gy + r0 * cellH;
      if (opt.cover) {
        S.mx.putImageData(S.mimg, 0, 0);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(S.mask, X, Y, w * cellW, h * cellH);
        ctx.imageSmoothingEnabled = true;
      }
      if (!any) return;
      // colour every white dot with its cell's colour in one go
      S.cx.putImageData(S.img, 0, 0);
      bx.setTransform(1, 0, 0, 1, 0, 0);
      bx.globalCompositeOperation = "source-in";
      bx.imageSmoothingEnabled = false;
      bx.drawImage(S.col, 0, 0, w * cellW * dpr, h * cellH * dpr);
      ctx.globalAlpha = opt.alpha == null ? 1 : opt.alpha;
      ctx.drawImage(S.box, X, Y, bw, bh);
      ctx.globalAlpha = 1;
    }
    const critterApi = {
      get W() { return W; },
      get H() { return H; },
      get cellW() { return cellW; },
      get cellH() { return cellH; },
      get done() { return done; },
      get dot() { return DOT; },
      // where a picture painted at screen position (x, y) lands on the grid
      snap: (x, y) => ({ x: gx + Math.floor((x - gx) / cellW) * cellW, y: gy + Math.floor((y - gy) / cellH) * cellH }),
      dots: drawDots,
      // the flowers and leaves that sway, with their live tilt (cos, sin about px, py)
      flowers: () => {
        const out = [];
        for (const g of groups.values()) {
          if (g.green == null) {
            let r = 0, gg = 0, b = 0;
            const step = Math.max(1, Math.floor(g.cells.length / 40));
            for (let i = 0; i < g.cells.length; i += step) {
              r += g.cells[i].rgb[0];
              gg += g.cells[i].rgb[1];
              b += g.cells[i].rgb[2];
            }
            g.green = gg > r * 1.02 && gg > b;
          }
          out.push(g);
        }
        return out;
      },
      glint: (x, y, size) => addGlint(x, y, lastT, size),
      sparks: (x, y, n, radius) => sparkAround(x, y, lastT, n, radius),
      bubble: (x, y) => FX.bubbles.push(newBubble(y, x, true, lastT)),
      burst: (x, y, colours) => burstAt(x, y, lastT, () => colours[Math.floor(Math.random() * colours.length)]),
    };

    let spriteList = [];
    function resetAlive() {
      cellsBefore = cells;
      cellsAfter = null;
      swapped = false;
      spriteFrom = 0;
      spriteList = [];
      spriteFrames = [];
      windSet = null;
      windCells = [];
      live = liveOwn = null;
      liveFrom = 0;
      liveUnder = [];
      petals = [];
      threadFrom = 0;
      threadStrokes = 0;
      groups = new Map();
      fmodes = new Map();
    }
    // Built once the bouquet has formed (not on every rebuild while someone edits):
    // the picture without the moving parts, which flowers sway, and the sprite frames.
    function buildAlive() {
      const A = o.alive;
      const scene = bouquet.build(mulberry32(bouquet.seed || 1));
      A.swap(false);
      motionOn = livePainting(); // then the painting leaves this canvas
      live = A.breeze && !reduceMotion && bouquet.live ? bouquet.live(scene) : null;
      try {
        cellsAfter = sampleFrame((P) => {
          paintPainting(P.ctx, "color");
          bouquet.draw(P, scene);
          if (o.decorate) o.decorate(P);
        }, { x: -1e4, y: -1e4, w: 2e4, h: 2e4 }, 12, (d) => (colorPix = d));
        if (motionOn) {
          // the bouquet keeps the cells it mostly covers; the moving painting takes the rest
          const own = coverage((P) => {
            bouquet.draw(P, scene);
            if (o.decorate) o.decorate(P);
          });
          cellsAfter = cellsAfter.filter((c) => own[c.gi] > 0.5);
        }
        windSet = A.breeze ? maskCells((P) => bouquet.draw(P, scene)) : null;
        if (live) {
          liveOwn = coverage((P) => bouquet.draw(P, scene));
          // what shows where the live bouquet moves away from its place
          if (!motionOn) liveUnder = sampleFrame((P) => {
            paintPainting(P.ctx, "color");
            if (o.decorate) o.decorate(P);
          }, { x: -1e4, y: -1e4, w: 2e4, h: 2e4 }, 12);
        }
      } finally {
        A.swap(true);
      }
      spriteList = (A.sprites && A.sprites(scene)) || [];
      spriteFrames = spriteList.map((sp) => sp.frames.map((fn) => sampleFrame(fn, sp.box)));
    }
    function doSwap() {
      if (swapped) return;
      buildAlive();
      swapped = true;
      cells = cellsAfter.map((c) => Object.assign({}, c, { tw: 0, dist: false, ph: ((c.gi * 7919) % 628) / 100 }));
      twinkles = [];
      lctx.clearRect(0, 0, W, H);
      windCells = [];
      for (const c of cells) {
        if (windSet && windSet.has(c.gi)) {
          c.dist = true; // swaying cells live on their own layer and skip the twinkle
          c.fid = windSet.get(c.gi);
          windCells.push(c);
        } else if (live && liveOwn[c.gi] > 0) c.dist = true;
        else drawLayer(c);
      }
      for (const c of liveUnder) if (liveOwn[c.gi] > 0) drawLayer(c);
      buildGroups();
      if (live) {
        const near = (g, h) => Math.hypot(g.cx - fit.ox - h.x * fit.s, g.cy - fit.oy - h.y * fit.s);
        for (const g of groups.values()) {
          g.head = live.heads.find((h) => near(g, h) < h.R * fit.s * 0.4) || null;
          g.px = g.cx;
          g.py = g.cy;
        }
      } else {
        if (o.alive.threads !== false) buildThreads();
        buildGroupPictures();
      }
      maskPix = colorPix = null; // only needed while building
      computeFocus();
      if (motionOn) {
        // the moving painting takes over its cells, around the bouquet's; it also
        // runs under the swaying flowers, to show wherever they move away from
        const covered = new Uint8Array(rows * cols);
        for (const c of cells) if (!c.dist) covered[c.gi] = 255;
        motion.layout({ W, H, dpr, cell: cellW, gx, gy, cols, rows, covered, glow: o.glow });
        motion.show();
      }
    }
    function unswap() {
      if (motion) motion.hide();
      motionOn = false;
      if (cellsBefore) cells = cellsBefore;
      resetAlive();
      wctx.clearRect(0, 0, W, H);
    }
    function drawSprites(t) {
      if (!spriteFrames.length || !swapped) return;
      if (!spriteFrom) spriteFrom = t;
      spriteList.forEach((sp, i) => {
        const frames = spriteFrames[i];
        const f = frames[spriteFrom ? clamp(sp.pick(t, frames.length, t - spriteFrom) | 0, 0, frames.length - 1) : 0];
        const off = { dx: 0, dy: 0 };
        if (!sp.wind && !DOT) for (const c of f) {
          ctx.fillStyle = "#000";
          ctx.fillRect(c.x - 0.5, c.y, cellW + 1, cellH);
        }
        // a soft glow so moving parts match the rest of the picture
        ctx.shadowBlur = cellH * 1.2;
        for (const c of f) {
          ctx.shadowColor = c.col;
          ctx.fillStyle = c.col;
          glyph(ctx, c.ch, c.x + off.dx, c.y + off.dy, c.idx);
        }
        ctx.shadowBlur = 0;
      });
      ctx.globalAlpha = 1;
    }

    function drawLayer(c) {
      if (c.top && c.top.on) return; // the bouquet's dot is here now
      if (c.under) clearLayerCell(c); // take the painting's dot away from under it
      lctx.fillStyle = c.col;
      glyph(lctx, c.ch, c.x, c.y, c.idx, 1, true);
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
      for (const c of cells) {
        c.tw = 0;
        c.on = false;
      }
      while (ptr < cells.length && cells[ptr].reveal <= t) {
        const c = cells[ptr++];
        c.on = true;
        if (t - c.reveal >= RISE) drawLayer(c);
        else active.push(c);
      }
      done = ptr >= cells.length && active.length === 0 && (!GROW || t >= endT);
    }

    function tick(now) {
      if (destroyed) return;
      raf = requestAnimationFrame(tick);
      const t = (now - t0) / 1000;
      const dt = Math.min(0.1, Math.max(0, t - lastT));
      lastT = t;

      const born0 = ptr;
      while (ptr < cells.length && cells[ptr].reveal <= t) {
        cells[ptr].on = true;
        active.push(cells[ptr++]);
      }
      if (GROW && !reduceMotion) {
        if (ptr > born0) growSparks(born0, ptr, t, dt);
        // it starts with a glint and a puff of sparkles where the picture will grow from
        if (seedPt && !FX.seeded && t >= o.startDelay && t < o.startDelay + LEAD + 0.5) {
          FX.seeded = true;
          addGlint(seedPt.x, seedPt.y, t, 1);
          sparkAround(seedPt.x, seedPt.y, t, 12 + Math.round(60 * areaK()), 80 * fxK());
        }
      }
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
        glyph(ctx, s.ch, s.x, s.y, 6);
      }
      ctx.globalAlpha = 1;
      drawBubbles(t, dt, false);
      if (o.critters && !reduceMotion) o.critters.behind(critterApi, t, dt);

      if (o.scatter && !GROW && ptr < cells.length) {
        ctx.fillStyle = "#9a998f";
        ctx.globalAlpha = 0.5 * Math.min(1, t / 0.8);
        for (let i = ptr; i < cells.length; i++) {
          const c = cells[i];
          if (o.swirl) {
            const a = c.sa + t * 0.35, r = c.sr * (1 + 0.05 * Math.sin(t * 1.3 + c.ph));
            glyph(ctx, c.wch, W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r, 14);
          } else glyph(ctx, c.wch, c.sx + Math.sin(t * 0.8 + c.ph) * 6, c.sy + Math.cos(t * 0.6 + c.ph) * 6, 14);
        }
        ctx.globalAlpha = 1;
      }

      if (windCells.length) drawWind(t);
      if (o.glow > 0) {
        let src = layer;
        glowSteps.forEach((g, i) => {
          g.x.clearRect(0, 0, g.c.width, g.c.height);
          g.x.drawImage(src, 0, 0, g.c.width, g.c.height);
          if (i === 0 && windCells.length) g.x.drawImage(wlayer, 0, 0, g.c.width, g.c.height);
          src = g.c;
        });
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
      if (windCells.length) ctx.drawImage(wlayer, 0, 0, W, H);

      // characters still rising into place
      const rise = cellH * 3.2;
      for (const c of active) {
        if (c.top && c.top.on) continue;
        const p = (t - c.reveal) / RISE;
        const e = easeOut(p);
        if (p < 0.72) {
          if (!c.g || Math.random() < 0.3) c.g = RAMP[Math.floor(Math.random() * RAMP.length)];
        } else c.g = c.ch;
        ctx.globalAlpha = Math.min(1, p * 1.8);
        ctx.fillStyle = p < 0.55 ? c.hi : c.col;
        if (GROW) {
          // born in place: a white spark that cools into its colour
          ctx.globalAlpha = Math.min(1, p * 6);
          ctx.fillStyle = p < 0.2 ? "#fff" : p < 0.55 ? c.hi : c.col;
          glyph(ctx, p < 0.5 ? c.g : c.ch, c.x, c.y, c.idx, 1 + 0.7 * (1 - e));
        } else if (o.swirl) {
          // spiral in: angle and radius both travel to the target, plus one extra turn
          const q = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
          const a0 = c.sa + c.reveal * 0.35, tx = c.x - W / 2, ty = c.y - H / 2;
          let da = (((Math.atan2(ty, tx) - a0) % TAU) + TAU) % TAU;
          const a = a0 + (da + o.swirl) * q, r = c.sr + (Math.hypot(tx, ty) - c.sr) * q;
          ctx.globalAlpha = 0.45 + 0.55 * Math.min(1, p * 1.4);
          glyph(ctx, c.g, W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r, c.idx);
        } else if (o.scatter) {
          const q = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
          ctx.globalAlpha = 0.5 + 0.5 * Math.min(1, p * 1.5);
          glyph(ctx, c.g, c.sx + (c.x - c.sx) * q, c.sy + (c.y - c.sy) * q, c.idx);
        } else glyph(ctx, c.g, c.x, c.y + (1 - e) * rise, c.idx);
      }
      ctx.globalAlpha = 1;
      drawFlash(t);

      if (!done && ptr >= cells.length && active.length === 0 && (!GROW || t >= endT)) done = true;
      if (done && o.alive && !swapped && !reduceMotion) doSwap();
      if (done && !notified) {
        notified = true;
        if (o.onDone) o.onDone();
      }

      if (o.interactive && done) repel(t);

      // gentle shimmer once the bouquet is complete
      if (done && o.twinkle && cells.length) {
        const spawn = (pool, rate) => {
          let n = pool.length * rate * dt;
          while (n > 0) {
            if (Math.random() < n) {
              const c = pool[Math.floor(Math.random() * pool.length)];
              if (!c.tw && !c.dist && c.idx > 4) {
                c.tw = t;
                clearLayerCell(c);
                twinkles.push(c);
              }
            }
            n -= 1;
          }
        };
        if (focusCells.length) spawn(focusCells, 0.012 * 8);
        let n = cells.length * 0.012 * dt;
        while (n > 0) {
          if (Math.random() < n) {
            const c = cells[Math.floor(Math.random() * cells.length)];
            if (!c.tw && !c.dist && c.idx > 4) {
              c.tw = t;
              clearLayerCell(c);
              twinkles.push(c);
            }
          }
          n -= 1;
        }
        for (let i = twinkles.length - 1; i >= 0; i--) {
          const c = twinkles[i];
          if (!c.tw || c.dist) {
            c.tw = 0;
            twinkles[i] = twinkles[twinkles.length - 1];
            twinkles.pop();
            continue;
          }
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
          glyph(ctx, p > 0.85 ? c.ch : c.g2, c.x, c.y, c.idx, 1 + 0.35 * Math.sin(p * Math.PI), true);
        }
      }
      drawSprites(t);
      drawPetals(t, dt);
      if (o.critters && !reduceMotion) o.critters.front(critterApi, t, dt);
      ambientEvents(t, dt);
      drawFx(t, dt);
    }

    function repel(t) {
      const R = o.repelRadius;
      if (pointer.active) {
        const c0 = Math.max(0, Math.floor((pointer.x - gx - R) / cellW));
        const c1 = Math.min(cols - 1, Math.floor((pointer.x - gx + R) / cellW));
        const r0 = Math.max(0, Math.floor((pointer.y - gy - R) / cellH));
        const r1 = Math.min(rows - 1, Math.floor((pointer.y - gy + R) / cellH));
        for (let r = r0; r <= r1; r++) {
          for (let c = c0; c <= c1; c++) {
            const cell = grid[r * cols + c];
            if (!cell || cell.dist) continue;
            const dx = cell.x + cellW / 2 - pointer.x, dy = cell.y + cellH / 2 - pointer.y;
            if (dx * dx + dy * dy < R * R) {
              cell.dist = true;
              cell.tw = 0;
              cell.ox = cell.oy = 0;
              clearLayerCell(cell);
              disturbed.push(cell);
            }
          }
        }
      }
      for (let i = disturbed.length - 1; i >= 0; i--) {
        const c = disturbed[i];
        const dx = c.x + cellW / 2 - pointer.x, dy = c.y + cellH / 2 - pointer.y;
        const d = Math.hypot(dx, dy) || 1;
        const inside = pointer.active && d < R;
        let tx = 0, ty = 0;
        if (inside) {
          const f = 1 - d / R;
          const push = (f * R * 0.75 + f * f * R * 0.5) * (0.55 + (c.ph / 6.28) * 0.9) + f * 10;
          const a = Math.atan2(dy, dx) + (c.ph - 3.14) * 0.22;
          tx = Math.cos(a) * push;
          ty = Math.sin(a) * push;
        }
        const k = inside ? 0.22 : 0.07;
        c.ox += (tx - c.ox) * k;
        c.oy += (ty - c.oy) * k;
        const m = Math.hypot(c.ox, c.oy);
        if (!inside && m < 0.4) {
          c.dist = false;
          clearLayerCell(c);
          drawLayer(c);
          disturbed[i] = disturbed[disturbed.length - 1];
          disturbed.pop();
          continue;
        }
        if (m > 5 && (!c.g3 || Math.random() < 0.15)) c.g3 = RAMP[Math.floor(Math.random() * RAMP.length)];
        ctx.fillStyle = m > 10 ? c.hi : c.col;
        ctx.globalAlpha = Math.max(0.45, 1 - m / (R * 1.6));
        glyph(ctx, m > 5 ? c.g3 : c.ch, c.x + c.ox, c.y + c.oy, c.idx);
      }
      ctx.globalAlpha = 1;
    }

    if (o.interactive) {
      const setP = (x, y) => {
        const rect = canvas.getBoundingClientRect();
        pointer.x = x - rect.left;
        pointer.y = y - rect.top;
        pointer.active = true;
      };
      window.addEventListener("pointermove", (e) => setP(e.clientX, e.clientY), { passive: true });
      window.addEventListener("pointerdown", (e) => setP(e.clientX, e.clientY), { passive: true });
      window.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") pointer.active = false; });
      document.addEventListener("pointerleave", () => (pointer.active = false));
      window.addEventListener("blur", () => (pointer.active = false));
    }

    function start(atT) {
      for (const c of disturbed) c.dist = false;
      disturbed = [];
      t0 = performance.now() - atT * 1000;
      lastT = atT;
      syncTo(atT);
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(tick);
    }

    function build() {
      setupCanvas();
      rasterize();
      resetAlive();
      fxReset(false);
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

    function begin() {
      build();
      if (reduceMotion) {
        o.twinkle = false;
        start(endT + 0.01);
      } else start(0);
    }
    // with a painting, start once it has loaded (or failed: then the bouquet alone)
    if (painting && !paintingReady()) {
      painting.addEventListener("load", begin, { once: true });
      painting.addEventListener("error", begin, { once: true });
    } else begin();

    return {
      replay() {
        done = false;
        notified = false;
        fxReset(true);
        unswap();
        start(0);
      },
      showFinal() {
        unswap();
        start(endT + 0.01);
      },
      rebuild() {
        build();
        start(done ? endT + 0.01 : (performance.now() - t0) / 1000);
      },
      get done() {
        return done;
      },
      get grid() {
        return { glyph: DOT ? "dot" : "ascii", cellW, cellH, cells: cells.length };
      },
      get alive() {
        let threads = 0;
        for (const g of groups.values()) if (g.thread) threads++;
        return { live: !!live, breeze: windCells.length, sprites: spriteList.length, threads, strokes: threadStrokes };
      },
      get scale() {
        return fit.s;
      },
      toScreen,
      setFocus(f) {
        focus = f;
        computeFocus();
      },
      destroy() {
        destroyed = true;
        if (motion) motion.destroy();
        cancelAnimationFrame(raf);
        window.removeEventListener("resize", onResize);
      },
    };
  }

  window.AsciiBloom = { create, RAMP };
})();
