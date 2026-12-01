/*
 * Compose: turns a shop spec into a bouquet the ASCII engine can draw.
 *   Compose.bouquet(spec)   -> live, mutable bouquet (call .set(spec) then engine.rebuild())
 *   Compose.portrait(kind, id) -> small scene for a product card
 * Bouquet design space: 1000 × 1250, binding point (500, 1000). Gifts add
 * room at the sides.
 */
(function (root) {
  "use strict";
  const F = root.Flora, D = root.ShopData;
  const TAU = Math.PI * 2;
  const BIND = { x: 500, y: 1000 };
  const R0 = 105;

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Where everything goes. Pure: same spec + rng sequence -> same scene.
  function layout(spec, rng) {
    const R = (a, b) => a + rng() * (b - a);
    const heads = [], fill = { eucalyptus: 0, lavender: 0, "babys-breath": 0 };
    for (const [id, q] of Object.entries(spec.f)) {
      const fl = D.FLOWER[id];
      for (let i = 0; i < q; i++) fl.filler ? fill[id]++ : heads.push({ id, size: fl.size });
    }
    const nFill = fill.eucalyptus + fill.lavender + fill["babys-breath"];
    heads.forEach((h) => (h.k = h.size + R(-0.3, 0.3)));
    heads.sort((a, b) => b.k - a.k);

    const shape = spec.s;
    const ratio = shape === "loose" ? 1.3 : 1.15;
    const maxA = shape === "loose" ? 440 : 400;
    const area = Math.max(0.6, heads.reduce((s, h) => s + h.size * h.size, 0) + nFill * 0.15);
    const u = Math.max(0.42, Math.min(1.12, Math.sqrt((0.9 * maxA * (maxA / ratio)) / (R0 * R0 * area))));
    const b = Math.sqrt((area * R0 * R0 * u * u) / 0.9 / ratio), a = b * ratio;
    const C = { x: BIND.x, y: BIND.y - (290 + 0.8 * b) };
    const g = Math.max(u, 0.7); // greenery scale

    const n = heads.length;
    heads.forEach((h, i) => {
      const r = Math.sqrt((i + 0.5) / n), ang = i * 2.39996 + R(-0.25, 0.25);
      h.x = C.x + Math.cos(ang) * r * a * 0.8;
      h.y = C.y + Math.sin(ang) * r * b * 0.8;
      h.R = h.size * R0 * u * R(0.94, 1.06);
    });
    for (let it = 0; it < 50; it++) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const p = heads[i], q = heads[j];
          let dx = q.x - p.x, dy = q.y - p.y;
          const d = Math.hypot(dx, dy) || 0.01, min = (p.R + q.R) * 0.8;
          if (d < min) {
            const push = (min - d) / 2;
            dx /= d; dy /= d;
            p.x -= dx * push; p.y -= dy * push;
            q.x += dx * push; q.y += dy * push;
          }
        }
      }
      for (const h of heads) {
        const e = Math.hypot((h.x - C.x) / a, (h.y - C.y) / b);
        if (e > 1) {
          h.x = C.x + (h.x - C.x) / e;
          h.y = C.y + (h.y - C.y) / e;
        }
      }
    }
    if (shape === "loose") heads.forEach((h) => (h.y += R(-70, 70) * u));
    if (shape === "cascade") {
      heads.forEach((h) => {
        if (h.y <= C.y) return;
        const k = (h.y - C.y) / b;
        h.y = C.y + (h.y - C.y) * 1.9;
        h.x = C.x + (h.x - C.x) * (1 - 0.45 * k);
      });
    }
    heads.forEach((h) => {
      const dx = h.x - C.x, dy = h.y - C.y, d = Math.hypot(dx / a, dy / b);
      h.tilt = Math.min(0.85, 0.12 + 0.6 * d);
      h.dir = Math.atan2(dy, dx);
      h.rot = d < 0.08 ? R(-0.5, 0.5) : Math.atan2(-dx, -dy);
      h.lean = Math.atan2(dx, 640) * 1.1;
      h.depth = h.y + R(-20, 20);
      h.key = Math.hypot(dx, dy) + R(-40, 40);
      h.p = F.KINDS[h.id].parts(rng, h.R);
    });
    heads.slice().sort((p, q) => p.key - q.key).forEach((h, i, arr) => (h.t = 0.3 + (0.42 * i) / Math.max(1, arr.length - 1)));
    heads.sort((p, q) => p.depth - q.depth);

    const arc = (i, m, lo, hi) => lo + ((hi - lo) * (i + 0.5)) / m + R(-0.12, 0.12);
    const fan = n ? 0 : 0.5; // fillers alone fan upward instead of ringing the heads
    const euc = Array.from({ length: fill.eucalyptus }, (_, i) => {
      const ang = arc(i, fill.eucalyptus, -Math.PI - 0.35 + fan * 1.4, 0.35 - fan * 1.4);
      return { x: C.x + Math.cos(ang) * a * 0.5, y: C.y + Math.sin(ang) * b * 0.5 + 40, ang, L: R(270, 350) * g, t: R(0.12, 0.2), leaves: F.eucalyptusLeaves(rng, 9) };
    });
    const lav = Array.from({ length: fill.lavender }, (_, i) => {
      const ang = arc(i, fill.lavender, -Math.PI + 0.2 + fan, -0.2 - fan);
      return { x: C.x + Math.cos(ang) * a * 0.45, y: C.y + Math.sin(ang) * b * 0.45 + 50, ang, L: Math.max(R(0.75, 0.95) * a + 90 * g, R(280, 330) * g), t: R(0.2, 0.3) };
    });
    // keep spray tips inside the frame
    for (const e of euc.concat(lav)) {
      const ty = e.y + Math.sin(e.ang) * e.L;
      if (ty < 25) e.L = Math.max(60, (e.y - 25) / -Math.sin(e.ang));
    }
    const babys = Array.from({ length: fill["babys-breath"] }, (_, i) => {
      const ang = arc(i, fill["babys-breath"], -Math.PI - 0.2, 0.2), r = R(0.6, 0.98);
      return { x: C.x + Math.cos(ang) * a * r, y: C.y + Math.sin(ang) * b * r, r: 85 * g, t: R(0.6, 0.75), front: i % 3 === 2, twigs: F.babysParts(rng) };
    });
    const nLeaves = Math.round(Math.min(26, 6 + n * 0.5));
    const leaves = Array.from({ length: nLeaves }, (_, i) => {
      const ang = arc(i, nLeaves, -Math.PI - 0.2, 0.2);
      return {
        x: C.x + Math.cos(ang) * a * R(0.6, 0.9), y: C.y + Math.sin(ang) * b * R(0.6, 0.9) + 50, ang: ang + R(-0.35, 0.35),
        L: R(110, 165) * g, W: R(46, 62) * g, bend: R(-0.15, 0.15), shade: R(0.55, 0.85), t: R(0.12, 0.2),
      };
    });
    if (shape === "cascade") {
      for (let i = 0; i < 7; i++) {
        const ang = Math.PI / 2 + R(-0.55, 0.55);
        leaves.push({ x: C.x + R(-a * 0.4, a * 0.4), y: C.y + b * R(0.8, 1.3), ang, L: R(170, 240) * g, W: R(44, 58) * g, bend: R(-0.2, 0.2), shade: R(0.6, 0.9), t: R(0.15, 0.25), front: true });
      }
    }
    const stems = heads.map((h) => {
      const x0 = BIND.x + R(-25, 25);
      return { x0, y0: BIND.y, cx: x0 + (h.x - x0) * 0.3, cy: BIND.y - (BIND.y - h.y) * 0.55, x1: h.x, y1: h.y + h.R * 0.3, w: R(7, 10) };
    });
    const nLow = Math.min(14, Math.max(4, n + nFill));
    const low = Array.from({ length: nLow }, (_, i) => ({
      x0: BIND.x - 26 + (52 * i) / nLow, x1: BIND.x - 50 + (100 * i) / nLow + R(-4, 4), y1: R(1205, 1238),
    }));
    const wrapTop = C.y + b * (shape === "cascade" ? 0.45 : 0.62);
    const wrap = spec.w === "none" ? null : Object.assign({ x: BIND.x, y: wrapTop, w: Math.max(300, 2 * a * 0.95), h: 1190 - wrapTop }, D.WRAP[spec.w]);
    const ribbon = spec.r === "none" ? null : Object.assign({ x: BIND.x, y: BIND.y + 5, sheen: spec.r === "velvet" ? 0.4 : 1, t: 0.12 }, D.RIBBON[spec.r]);

    // gifts and toppers
    const gs = spec.g, gifts = {};
    if (gs.teddy) gifts.teddy = { x: 40, y: 1235, h: gs.teddy === "l" ? 520 : 380, t: 0.78 };
    if (gs.bag) gifts.bag = { x: 960, y: 1235, w: 270, h: 320, t: 0.76 };
    if (gs.chocolates) gifts.chocolates = { x: gs.bag ? 860 : 920, y: 1240, w: gs.chocolates === "l" ? 300 : 260, variant: gs.chocolates, t: 0.8 };
    if (gs.butterfly) {
      const top = heads.length ? heads.reduce((p, q) => ((q.x - C.x) - (q.y - C.y) * 0.6 > (p.x - C.x) - (p.y - C.y) * 0.6 ? q : p)) : { x: C.x, y: C.y, R: 80 };
      gifts.butterfly = { x: top.x + top.R * 0.35, y: top.y - top.R * 0.5, s: 70 * g, ang: -0.35, t: 0.86 };
    }
    if (gs.pearls) {
      gifts.pearls = Array.from({ length: 12 }, (_, i) => {
        const ang = i * 2.39996, r = Math.sqrt((i + 0.5) / 12) * 0.85;
        return { x: C.x + Math.cos(ang) * a * r, y: C.y + Math.sin(ang) * b * r, r: 11 * g, t: 0.82 };
      });
    }
    if (gs.banner) gifts.banner = { x0: C.x - a * 0.3, y0: C.y + b * 0.3, x1: C.x - a * 0.5, y1: Math.max(30, C.y - b - 110), variant: gs.banner, t: 0.7 };

    return { C, a, b, u, heads, euc, lav, babys, leaves, stems, low, wrap, ribbon, gifts, shape };
  }

  function render(P, S) {
    const ctx = P.ctx;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const stemColor = F.lin(0, 1230, 0, 300, [[0, F.rgb(56, 96, 52)], [1, F.rgb(98, 146, 84)]]);
    const stemTime = [0, 1230, 0, 0, 300, 0.3];
    if (S.gifts.bag) F.giftBag(P, S.gifts.bag);
    for (const s of S.low) {
      ctx.beginPath();
      ctx.moveTo(s.x0, BIND.y - 10);
      ctx.lineTo(s.x1, s.y1);
      P.stroke(stemColor, stemTime, 9);
    }
    if (S.wrap) F.wrapPaper(P, Object.assign({ part: "back", t: 0.05 }, S.wrap));
    for (const s of S.stems) {
      ctx.beginPath();
      ctx.moveTo(s.x0, s.y0);
      ctx.quadraticCurveTo(s.cx, s.cy, s.x1, s.y1);
      P.stroke(stemColor, stemTime, s.w);
    }
    if (S.gifts.banner) F.banner(P, S.gifts.banner);
    S.euc.forEach((e) => F.eucalyptus(P, e));
    S.lav.forEach((l) => F.lavender(P, l));
    S.leaves.forEach((l) => !l.front && F.leaf(P, l));
    S.babys.forEach((c) => !c.front && F.babysBreath(P, c));
    const cascade = S.shape === "cascade";
    if (cascade && S.wrap) F.wrapPaper(P, Object.assign({ part: "front", t: 0.08 }, S.wrap));
    for (const h of S.heads) F.KINDS[h.id].draw(P, h);
    if (!cascade && S.wrap) F.wrapPaper(P, Object.assign({ part: "front", t: 0.08 }, S.wrap));
    S.leaves.forEach((l) => l.front && F.leaf(P, l));
    S.babys.forEach((c) => c.front && F.babysBreath(P, c));
    if (S.ribbon) F.bow(P, S.ribbon);
    if (S.gifts.pearls) S.gifts.pearls.forEach((p) => F.pearl(P, p));
    if (S.gifts.butterfly) F.butterfly(P, S.gifts.butterfly);
    if (S.gifts.chocolates) F.chocolates(P, S.gifts.chocolates);
    if (S.gifts.teddy) F.teddy(P, S.gifts.teddy);
  }

  function bouquet(spec) {
    const o = { id: "custom", name: "Your bouquet", blurb: "", seed: 7, duration: 7.5, height: 1250 };
    o.set = (s) => {
      o.spec = D.normalizeSpec(s);
      const g = o.spec.g;
      o.left = g.teddy ? (g.teddy === "l" ? 210 : 150) : 0;
      o.right = g.bag ? 130 : g.chocolates ? (g.chocolates === "l" ? 110 : 90) : 0;
      o.width = 1000 + o.left + o.right;
      o.envelopeAnchor = { x: BIND.x + 70 + o.left, y: BIND.y - 70, w: 100 };
      return o;
    };
    o.build = (rng) => layout(o.spec, rng);
    o.draw = (P, S) => {
      P.ctx.save();
      P.ctx.translate(o.left, 0);
      render(P, S);
      P.ctx.restore();
    };
    return o.set(spec);
  }

  // A cropped scene: frame {x, y, w, h} in design units.
  function framed(frame, build, draw, seed) {
    return {
      id: "portrait", seed: seed || 3, duration: 4, width: frame.w, height: frame.h, envelopeAnchor: { x: 0, y: 0, w: 1 },
      build, draw(P, S) {
        P.ctx.save();
        P.ctx.translate(-frame.x, -frame.y);
        draw(P, S);
        P.ctx.restore();
      },
    };
  }
  // Grow a box to the card's 4:5 aspect around its centre.
  function toCard(x0, y0, x1, y1) {
    let w = x1 - x0, h = y1 - y0;
    if (w / h > 0.8) h = w / 0.8;
    else w = h * 0.8;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  }

  function specScene(spec, seed, crop) {
    const s = D.normalizeSpec(spec);
    const S0 = layout(s, mulberry32(seed));
    let frame;
    if (crop === "heads") {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      const add = (x, y, r) => { x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); };
      S0.heads.forEach((h) => (h.id === "lily-of-the-valley" ? add(h.x, h.y - h.R * 0.1, h.R * 1.75) : add(h.x, h.y, h.R * (h.id === "orchid" ? 2.4 : 1.15))));
      S0.euc.forEach((e) => { add(e.x, e.y, 30); add(e.x + Math.cos(e.ang) * e.L, e.y + Math.sin(e.ang) * e.L, 40); });
      S0.lav.forEach((e) => { add(e.x, e.y, 30); add(e.x + Math.cos(e.ang) * e.L, e.y + Math.sin(e.ang) * e.L, 30); });
      S0.babys.forEach((c) => add(c.x, c.y, c.r * 1.3));
      frame = toCard(x0 - 40, y0 - 40, x1 + 40, Math.max(y1 + 120, y0 + 200));
    } else frame = toCard(60, 60, 940, 1245);
    return framed(frame, (rng) => layout(s, rng), render, seed);
  }

  const SAMPLE = { rose: 3, daisy: 3, ranunculus: 2, eucalyptus: 3 };

  function portrait(kind, id) {
    if (kind === "flower" && id === "lily-of-the-valley") {
      // a single raceme, close up, like a studio photo
      const R = 190;
      return framed(toCard(300, 300, 700, 1040), (rng) => ({
        h: { x: 500, y: 640, R, tilt: 0, dir: 0, lean: 0, rot: 0, t: 0.3, p: Object.assign(F.KINDS[id].parts(rng, R), { flip: 1, n: 6 }) },
      }), (P, S) => F.KINDS[id].draw(P, S.h), 9);
    }
    if (kind === "flower") {
      const fl = D.FLOWER[id];
      const q = fl.filler ? 4 : fl.size >= 1.25 || id === "lily-of-the-valley" ? 1 : 3;
      return specScene({ f: { [id]: q }, w: "none", r: "none" }, 11, "heads");
    }
    if (kind === "wrap") return specScene({ f: { rose: 2, daisy: 2, eucalyptus: 3 }, w: id, r: "none" }, 5);
    if (kind === "shape") return specScene({ f: SAMPLE, w: "kraft", r: "twine", s: id }, 5);
    if (kind === "ribbon") {
      const rb = Object.assign({ x: 500, y: 640, s: 1.6, sheen: id === "velvet" ? 0.4 : 1, t: 0.4 }, D.RIBBON[id]);
      return framed(toCard(240, 380, 760, 1010), () => ({}), (P) => {
        const ctx = P.ctx;
        for (let i = 0; i < 9; i++) {
          ctx.beginPath();
          ctx.moveTo(470 + i * 8, 380);
          ctx.lineTo(462 + i * 10, 1000);
          P.stroke(F.rgb(70, 116, 60), 0.1, 10);
        }
        F.bow(P, rb);
      });
    }
    if (kind === "gift") {
      const draws = {
        chocolates: [toCard(300, 520, 780, 1000), (P) => F.chocolates(P, { x: 540, y: 960, w: 380, variant: "s", t: 0.3 })],
        teddy: [toCard(280, 380, 720, 1000), (P) => F.teddy(P, { x: 500, y: 980, h: 580, t: 0.3 })],
        bag: [toCard(300, 440, 720, 1000), (P) => F.giftBag(P, { x: 500, y: 980, w: 300, h: 360, t: 0.3 })],
        butterfly: [toCard(360, 400, 640, 700), (P) => F.butterfly(P, { x: 500, y: 550, s: 120, ang: -0.2, t: 0.3 })],
        pearls: [toCard(380, 420, 620, 700), (P) => [[460, 520], [540, 560], [480, 620], [560, 480], [520, 640]].forEach(([x, y]) => F.pearl(P, { x, y, r: 26, t: 0.3 }))],
        banner: [toCard(260, 300, 640, 900), (P) => F.banner(P, { x0: 560, y0: 880, x1: 600, y1: 330, variant: "bday", t: 0.3 })],
      };
      const [frame, fn] = draws[id];
      return framed(frame, () => ({}), fn);
    }
    return null;
  }

  root.Compose = { bouquet, portrait, layout, mulberry32, BIND };
})(typeof window !== "undefined" ? window : globalThis);
