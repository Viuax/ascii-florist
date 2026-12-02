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
  const R0 = 125;

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /*
   * Gifts sit together on the bouquet's right, like a bouquet set down next
   * to a big plush: the plush sits behind the bouquet's edge, one gift rests
   * in its lap, the rest line up at its feet; bag and champagne stand behind,
   * the balloon floats above. Pure (no rng), so the frame width is known
   * before drawing.
   */
  const PLUSH_H = { s: 560, l: 760, xl: 960 };
  const FRONT = [["perfume", () => 230], ["chocolates", (v) => (v === "l" ? 340 : 300)], ["macarons", (v) => (v === "12" ? 340 : 300)], ["jewelry", () => 210], ["candle", () => 170]];
  function giftPlan(g) {
    const out = { back: [], plush: null, front: [], balloon: null, right: 1000 };
    const ext = (x) => (out.right = Math.max(out.right, x));
    const pid = D.GIFTS.find((x) => x.group === "plush" && g[x.id]);
    const H = pid ? PLUSH_H[g[pid.id]] : 0, px = 850 + 0.24 * H;
    if (pid) {
      out.plush = { kind: pid.id, x: px, y: 1245, h: H, t: 0.74 };
      ext(px + 0.44 * H);
    }
    let bx = pid ? px + 0.28 * H : 840;
    if (g.champagne) {
      out.back.push({ kind: "champagne", x: bx + 60, y: 1240, h: 560, t: 0.72 });
      ext(bx + 200);
      bx += 170;
    }
    if (g.bag) {
      out.back.push({ kind: "bag", x: bx + 150, y: 1240, w: 320, h: 380, t: 0.72 });
      ext(bx + 330);
    }
    const items = FRONT.filter(([id]) => g[id]).map(([id, w]) => ({ kind: id, variant: g[id], w: w(g[id]) }));
    let first = 0;
    if (pid && items.length) {
      const it = items[0];
      // held at the plush's side, like a box tucked under one arm
      it.w = Math.min(it.w * 0.8, 0.3 * H);
      it.x = px + 0.14 * H;
      it.y = 1245 - 0.13 * H;
      first = 1;
    }
    let fx = pid ? px + 0.34 * H : 770;
    for (let i = first; i < items.length; i++) {
      const it = items[i];
      it.x = fx + it.w / 2;
      it.y = 1248;
      fx += it.w + 26;
      ext(fx);
    }
    items.forEach((it, i) => (it.t = 0.8 + i * 0.02));
    out.front = items;
    if (g.balloon) {
      const ax = pid ? px + 0.33 * H : 760, ay = pid ? 1245 - 0.34 * H : 1010;
      const cx = ax + 110, cy = Math.max(150, ay - 560);
      out.balloon = { x: ax, y: ay, cx, cy, s: 240, variant: g.balloon, t: 0.86 };
      ext(cx + 150);
    }
    out.right = Math.round(out.right + 30);
    return out;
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
    const maxA = shape === "loose" ? 450 : 420;
    const area = Math.max(0.6, heads.reduce((s, h) => s + h.size * h.size, 0) + nFill * 0.15);
    // packed densely (heads overlap a little), like a florist's face of blooms
    const u = Math.max(0.5, Math.min(1.1, Math.sqrt((1.05 * maxA * (maxA / ratio)) / (R0 * R0 * area))));
    const b = Math.sqrt((area * R0 * R0 * u * u) / 1.05 / ratio), a = b * ratio;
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
          const d = Math.hypot(dx, dy) || 0.01, min = (p.R + q.R) * 0.74;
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
    const wd = D.WRAP[spec.w];
    const wrap = spec.w === "none" ? null : { style: wd.style, color: wd.color, c2: wd.c2 || wd.color, texture: wd.texture, C, a, b, bind: BIND, bottom: 1190, t: 0.05 };
    const ribbon = spec.r === "none" ? null : Object.assign({ x: BIND.x, y: BIND.y + 5, sheen: spec.r === "velvet" ? 0.4 : 1, t: 0.12 }, D.RIBBON[spec.r]);
    if (ribbon && wrap && wrap.style === "box") {
      // the bow sits on the front of the box
      const top = C.y + b * 0.55;
      Object.assign(ribbon, { x: BIND.x + a * 0.45, y: top + (1220 - top) * 0.35 });
    }

    // gifts and toppers
    const gs = spec.g, gifts = { plan: giftPlan(gs) };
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
    const plan = S.gifts.plan;
    const item = (it) => {
      if (it.kind === "bag") F.giftBag(P, it);
      else if (it.kind === "champagne") F.champagne(P, it);
      else if (it.kind === "chocolates") F.chocolates(P, it);
      else F[it.kind](P, it);
    };
    plan.back.forEach(item);
    const boxed = S.wrap && S.wrap.style === "box";
    if (!boxed) for (const s of S.low) {
      ctx.beginPath();
      ctx.moveTo(s.x0, BIND.y - 10);
      ctx.lineTo(s.x1, s.y1);
      P.stroke(stemColor, stemTime, 9);
    }
    if (S.wrap) F.wrapStyle(P, S.wrap, "back");
    if (!boxed) for (const s of S.stems) {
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
    if (cascade && S.wrap) F.wrapStyle(P, S.wrap, "front");
    for (const h of S.heads) F.KINDS[h.id].draw(P, h);
    if (!cascade && S.wrap) F.wrapStyle(P, S.wrap, "front");
    S.leaves.forEach((l) => l.front && F.leaf(P, l));
    S.babys.forEach((c) => c.front && F.babysBreath(P, c));
    if (S.ribbon) F.bow(P, S.ribbon);
    if (S.gifts.pearls) S.gifts.pearls.forEach((p) => F.pearl(P, p));
    if (S.gifts.butterfly) F.butterfly(P, S.gifts.butterfly);
    // the plush sits in front of the wrap (a hat box or wide paper must never hide it)
    if (plan.plush) F.plush(P, plan.plush);
    if (plan.balloon) F.balloon(P, plan.balloon);
    plan.front.forEach(item);
  }

  function bouquet(spec) {
    const o = { id: "custom", name: "Your bouquet", blurb: "", seed: 7, duration: 7.5, height: 1250 };
    o.set = (s) => {
      o.spec = D.normalizeSpec(s);
      o.left = 0;
      o.width = giftPlan(o.spec.g).right;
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
    } else frame = toCard(0, 0, 1000, 1250);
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
    if (kind === "wrap") return specScene({ f: { rose: 4, peony: 1, daisy: 2, "babys-breath": 2 }, w: id, r: id === "black" ? "gold" : "silk" }, 5);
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
      const g = D.GIFT[id];
      if (g.group === "plush") {
        return framed(toCard(150, 90, 850, 1010), () => ({}), (P) => F.plush(P, { kind: id, x: 500, y: 1000, h: 700, t: 0.3 }));
      }
      const v = g.variants[0].id;
      const draws = {
        chocolates: [toCard(300, 520, 780, 1000), (P) => F.chocolates(P, { x: 540, y: 960, w: 380, variant: "s", t: 0.3 })],
        perfume: [toCard(250, 460, 760, 1000), (P) => F.perfume(P, { x: 520, y: 970, w: 300, t: 0.3 })],
        macarons: [toCard(270, 520, 760, 1000), (P) => F.macarons(P, { x: 515, y: 960, w: 400, variant: v, t: 0.3 })],
        candle: [toCard(320, 420, 680, 1000), (P) => F.candle(P, { x: 500, y: 970, w: 300, variant: v, t: 0.3 })],
        jewelry: [toCard(300, 520, 700, 1000), (P) => F.jewelry(P, { x: 500, y: 960, w: 340, variant: v, t: 0.3 })],
        champagne: [toCard(300, 340, 760, 1000), (P) => F.champagne(P, { x: 440, y: 980, h: 620, t: 0.3 })],
        bag: [toCard(300, 440, 720, 1000), (P) => F.giftBag(P, { x: 500, y: 980, w: 300, h: 360, t: 0.3 })],
        balloon: [toCard(330, 260, 670, 980), (P) => F.balloon(P, { x: 470, y: 960, cx: 500, cy: 480, s: 300, variant: v, t: 0.3 })],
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
