/*
 * Alive: how bouquets form and move once formed.
 *   AsciiBloom.create(canvas, Alive.options(bouquet, {...your options}))
 * A glint flashes and the bouquet grows out of it, green first, then the
 * flowers, shedding sparkles; a bright wave runs over it once it has formed,
 * while bubbles drift up behind. Then each flower and leaf nods in a soft breeze, a few petals
 * drift off, and gifts move: the plush waves, candles flicker, balloons
 * bob, butterflies flap, ring boxes glint.
 */
(function (root) {
  "use strict";
  const F = root.Flora;

  // Every flower and leaf drawing is tagged, so the engine can tell them apart
  // (only its "mask" painter looks at the tag). A flower drawn inside another
  // flower's drawing (a peony's rose heart) stays part of that flower.
  // Threads fan out from the centre (0), swirl round it like rose petals (1),
  // or scatter in short strokes like little florets (2).
  const SWIRL = new Set(["rose", "pink-rose", "peony", "ranunculus", "gardenia", "carnation"]);
  const SCATTER = new Set(["hydrangea", "babys-breath", "babysBreath", "lavender"]);
  const tag = (fn, mode) => function (P) {
    if (P.part === "flower") return fn.apply(this, arguments);
    const part = P.part, fid = P.fid, fmode = P.fmode;
    P.part = "flower";
    P.fid = P.nextId = (P.nextId || 0) + 1;
    P.fmode = mode;
    try {
      return fn.apply(this, arguments);
    } finally {
      P.part = part;
      P.fid = fid;
      P.fmode = fmode;
    }
  };
  const modeOf = (k) => (SWIRL.has(k) ? 1 : SCATTER.has(k) ? 2 : 0);
  if (F.KINDS) for (const k of Object.keys(F.KINDS)) F.KINDS[k].draw = tag(F.KINDS[k].draw, modeOf(k));
  for (const k of ["rose", "bloom", "tulip", "mum", "leaf", "bud", "eucalyptus", "lavender", "babysBreath"]) if (F[k]) F[k] = tag(F[k], modeOf(k));

  // While "still" is set, gifts are drawn without their moving parts
  // (those are animated separately on top).
  let still = false;
  const orig = { plush: F.plush, candle: F.candle, balloon: F.balloon, butterfly: F.butterfly };
  if (orig.plush) F.plush = (P, o) => orig.plush(P, still ? Object.assign({}, o, { skipArm: -1 }) : o);
  if (orig.candle) F.candle = (P, o) => orig.candle(P, still ? Object.assign({}, o, { noFlame: true }) : o);
  if (orig.balloon) F.balloon = (P, o) => still || orig.balloon(P, o);
  if (orig.butterfly) F.butterfly = (P, o) => still || orig.butterfly(P, o);

  const hash = (i) => {
    const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  // The moving gifts, placed from the bouquet's own layout.
  function sprites(S, b) {
    const plan = S && S.gifts && S.gifts.plan;
    if (!plan) return [];
    const out = [];
    const shift = (fn) => (P) => {
      P.ctx.save();
      P.ctx.translate(b.left || 0, 0);
      fn(P);
      P.ctx.restore();
    };
    // the plush waves every few seconds
    const bear = plan.plush;
    if (bear && orig.plush) {
      out.push({
        box: { x: bear.x - 0.75 * bear.h, y: bear.y - 1.05 * bear.h, w: 0.8 * bear.h, h: 0.9 * bear.h },
        frames: [0, 0.55, 1.1, 1.5, 1.7, 1.9, 2.1].map((a) => shift((P) => orig.plush(P, Object.assign({}, bear, { armOnly: { s: -1, ang: a } })))),
        pick(t, n, since) {
          const k = since % 6.5;
          if (k < 0.45) return Math.round((k / 0.45) * 4);
          if (k < 3.2) return 4 + Math.round((Math.sin(k * 9) * 0.5 + 0.5) * 2);
          if (k < 3.65) return Math.round((1 - (k - 3.2) / 0.45) * 4);
          return 0;
        },
      });
    }
    // candles flicker
    for (const cand of plan.front.filter((i) => i.kind === "candle")) {
      const w = cand.w, h = w * 1.15;
      out.push({
        box: { x: cand.x - w * 0.7, y: cand.y - h - w * 0.95, w: w * 1.4, h: w * 1.0 },
        frames: [[1, 0, 0.32], [1.12, 0.05, 0.4], [0.9, -0.06, 0.26], [1.05, -0.03, 0.36], [0.95, 0.07, 0.3], [1.18, 0, 0.44]]
          .map(([k, sw, gl]) => shift((P) => orig.candle(P, Object.assign({}, cand, { flameOnly: true, flameK: k, flameSway: sw, glow: gl })))),
        pick: (t, n) => Math.floor(hash(Math.floor(t * 11)) * n),
      });
    }
    // the balloon bobs on its string
    if (plan.balloon) {
      const bl = plan.balloon, offs = Array.from({ length: 10 }, (_, i) => Math.sin((i / 9) * Math.PI - Math.PI / 2) * 22);
      out.push({
        box: { x: Math.min(bl.x, bl.cx - bl.s) - 20, y: bl.cy - bl.s - 50, w: Math.abs(bl.cx - bl.x) + bl.s * 2 + 60, h: bl.y - bl.cy + bl.s + 80 },
        frames: offs.map((dy) => shift((P) => orig.balloon(P, Object.assign({}, bl, { cy: bl.cy + dy, cx: bl.cx + dy * 0.3 })))),
        pick: (t, n) => Math.round((Math.sin(t * 1.4) * 0.5 + 0.5) * (n - 1)),
      });
    }
    // the butterfly flaps now and then
    const bf = S.gifts.butterfly;
    if (bf) {
      out.push({
        box: { x: bf.x - bf.s * 1.3, y: bf.y - bf.s * 1.3, w: bf.s * 2.6, h: bf.s * 2.6 },
        frames: [1, 0.82, 0.55, 0.28, 0.55, 0.82].map((k) => shift((P) => {
          P.ctx.save();
          P.ctx.translate(bf.x, bf.y);
          P.ctx.scale(k, 1);
          P.ctx.translate(-bf.x, -bf.y);
          orig.butterfly(P, bf);
          P.ctx.restore();
        })),
        pick: (t, n, since) => (since % 4 < 2.2 ? Math.floor(t * 9) % n : 0),
      });
    }
    // the ring glints
    for (const ring of plan.front.filter((i) => i.kind === "jewelry")) {
      const w = ring.w, gx = ring.x + w * 0.11, gy = ring.y - w * 0.42 - w * 0.45;
      out.push({
        box: { x: gx - w * 0.3, y: gy - w * 0.3, w: w * 0.6, h: w * 0.6 },
        frames: [0, 0.35, 0.7, 1, 0.6, 0.25].map((k) => shift((P) => {
          if (!k) return;
          const r = w * 0.26 * k, q = r * 0.18;
          F.path(P.ctx, [{ x: gx, y: gy - r }, { x: gx + q, y: gy - q }, { x: gx + r, y: gy }, { x: gx + q, y: gy + q }, { x: gx, y: gy + r }, { x: gx - q, y: gy + q }, { x: gx - r, y: gy }, { x: gx - q, y: gy - q }]);
          P.fill(F.rgb(255, 255, 255), 0.9);
        })),
        pick: (t, n, since) => {
          const k = (since % 3.2) / 0.6;
          return k < 1 ? Math.round(k * (n - 1)) : 0;
        },
      });
    }
    return out;
  }

  // A bouquet can set its own staging: where it grows from (growFrom), the
  // look of the drifting specks (motes), a painting behind it that forms with
  // it (painting), finer dots (cellScale), a gentler
  // breeze for heavy flowers (sway), less glow,
  // no fibres over the petals (threads: false), and animals to share the
  // scene (critters: options for js/critters.js, used where it is loaded).
  function stage(b) {
    const out = {};
    if (!b) return out;
    if (b.growFrom) out.growFrom = b.growFrom;
    if (b.motes) out.motes = b.motes;
    if (b.cellScale) out.cellScale = b.cellScale;
    if (b.sway != null) out.sway = b.sway;
    if (b.glow != null) out.glow = b.glow;
    if (b.painting) out.painting = b.painting;
    if (b.paintingMotion) out.paintingMotion = b.paintingMotion;
    if (b.critters && root.Critters) out.critters = root.Critters.create(b.critters);
    return out;
  }

  function options(bouquet, extra) {
    return Object.assign({
      form: "grow", // a glint, then the bouquet grows out of it along its own shape
      ambient: true, // bubbles rise, sparkles and glints come and go, now and then a burst of sparks
      alive: { breeze: true, swap: (withMoving) => (still = !withMoving), sprites: (scene) => sprites(scene, bouquet), threads: !(bouquet && bouquet.threads === false) },
    }, stage(bouquet), extra);
  }

  root.Alive = { options, sprites };
})(typeof window !== "undefined" ? window : globalThis);
