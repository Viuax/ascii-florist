import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

load("js/share.js");
load("js/shop-data.js");
const D = globalThis.ShopData;
const S = globalThis.FlowerShare;

test("catalog_shape", () => {
  assert.equal(D.FLOWERS.length, 27);
  for (const id of ["sweet-pea", "freesia", "poppy", "cosmos", "gardenia", "ranunculus"]) assert.ok(D.FLOWER[id], id);
  const cats = new Set(D.CATEGORIES.map((c) => c.id));
  const ids = new Set();
  for (const f of D.FLOWERS) {
    assert.ok(!ids.has(f.id), "dup " + f.id);
    ids.add(f.id);
    assert.ok(cats.has(f.cat), f.id + " category");
    assert.ok(Number.isInteger(f.price) && f.price > 0, f.id + " price");
    assert.ok(f.name && f.blurb && f.size > 0, f.id);
  }
  for (const c of D.CATEGORIES) assert.ok(D.FLOWERS.some((f) => f.cat === c.id), c.id + " empty");
  assert.equal(D.WRAPS.length, 11);
  assert.equal(D.RIBBONS.length, 6);
  assert.equal(D.SHAPES.length, 3);
  for (const id of ["chocolates", "teddy", "polar", "panda", "bunny", "kitten", "perfume", "macarons", "candle", "jewelry", "champagne", "balloon", "bag", "butterfly", "pearls", "banner"]) assert.ok(D.GIFT[id], id);
  for (const g of D.GIFTS) assert.ok(D.GIFT_SECTIONS.some((s) => s.id === g.sect), g.id + " section");
});

test("normalize_clamps_and_cleans", () => {
  const s = D.normalizeSpec({ f: { rose: 30, nope: 3, tulip: -2, daisy: "4.7" }, w: "gold-foil", r: "none", s: "cascade", g: { teddy: "l", bag: "x", fake: 1 } });
  assert.deepEqual(s.f, { rose: 24, daisy: 4 });
  assert.equal(s.w, "blush", "unknown wrap falls back to the default fan");
  assert.equal(s.r, "none");
  assert.equal(s.s, "cascade");
  assert.deepEqual(s.g, { teddy: "l" });
});

test("normalize_caps_total_stems", () => {
  const s = D.normalizeSpec({ f: { rose: 24, peony: 24, tulip: 5 } });
  assert.equal(D.stemCount(s), 40);
  assert.deepEqual(s.f, { rose: 24, peony: 16 });
});

test("one_plush_per_bouquet", () => {
  const s = D.normalizeSpec({ f: { rose: 1 }, g: { panda: "l", bunny: "s", balloon: "pink" } });
  assert.deepEqual(s.g, { panda: "l", balloon: "pink" });
});

test("normalize_garbage", () => {
  for (const g of [null, 5, "x", [], { f: [1, 2] }]) {
    const s = D.normalizeSpec(g);
    assert.deepEqual(s.f, {});
    assert.equal(s.w, "blush");
  }
});

test("price_spec", () => {
  const s = D.normalizeSpec({ f: { rose: 3, lavender: 2 }, w: "lilac", r: "satin", s: "cascade", g: { chocolates: "l", banner: "bday" } });
  const p = D.priceSpec(s);
  const expect = 3 * 600 + 2 * 250 + 800 + 300 + 500 + 4500 + 500;
  assert.equal(p.total, expect);
  assert.equal(p.lines.reduce((a, l) => a + l.amount, 0), expect);
});

test("quote_ready_and_custom", () => {
  const r = D.quote({ b: "tulips", to: "Mom", m: "hi", env: "sage" }, S.clampNote);
  assert.equal(r.total, D.READY.tulips);
  assert.deepEqual(r.item, { b: "tulips", to: "Mom", m: "hi", env: "sage" });
  const c = D.quote({ c: { f: { rose: 2 } }, from: "Z" }, S.clampNote);
  assert.equal(c.total, 2 * 600 + 1200 + 500, "default wrap is the blush fan with silk tails");
  assert.equal(c.item.from, "Z");
  assert.equal(D.quote({ c: { f: {} } }, S.clampNote), null, "empty bouquet");
  assert.equal(D.quote({ b: "nope" }, S.clampNote), null);
  assert.equal(D.quote(null, S.clampNote), null);
});

test("money", () => assert.equal(D.money(125000), "₮125,000"));

test("parse_item_link", () => {
  const payload = S.encode({ c: { f: { rose: 2 } }, to: "A", m: "hello" });
  const signed = S.parseLink("#" + payload + ".abc", "");
  assert.equal(signed.sig, "abc");
  assert.equal(signed.payload, payload);
  assert.deepEqual(signed.item.c, { f: { rose: 2 } });
  assert.equal(signed.note.to, "A");
  const prev = S.parseLink(payload, "");
  assert.equal(prev.sig, "");
  const legacy = S.parseLink(new URL(S.makeLink("tulips", { m: "x" }, "https://a.b/")).hash, "?b=tulips");
  assert.equal(legacy.item.b, "tulips");
  assert.equal(legacy.note.m, "x");
  assert.equal(legacy.sig, "");
  assert.equal(S.parseLink("%%%", ""), null);
  // links handed out never contain "#" (Instagram turns it into a hashtag)
  assert.equal(S.itemLink("P", "Q", "https://a.b/x/shop.html"), "https://a.b/x/bloom.html?d=P.Q");
  assert.equal(S.itemLink("P", "", "https://a.b/x/shop.html#old"), "https://a.b/x/bloom.html?d=P");
  const viaQuery = S.parseLink("", "?d=" + payload + ".sig1");
  assert.equal(viaQuery.sig, "sig1");
  assert.deepEqual(viaQuery.item.c, { f: { rose: 2 } });
  assert.equal(viaQuery.note.to, "A");
  assert.deepEqual(S.parseLink("", "?k=abc234"), { code: "abc234" });
});

test("compose_layout", async () => {
  const { load: ld, mulberry32 } = await import("./load.mjs");
  for (const f of ["js/flora.js", "js/flora-shop.js", "js/flora-gifts.js", "js/flora-wraps.js", "js/compose.js"]) ld(f);
  const C = globalThis.Compose;
  const specs = [
    { f: { rose: 7, peony: 3, "babys-breath": 3, eucalyptus: 4 }, w: "blush", r: "satin" },
    { f: { sunflower: 3, lavender: 5 }, s: "loose", g: { teddy: "l", chocolates: "s", bag: "1" } },
    { f: { orchid: 2, calla: 4, iris: 3 }, s: "cascade", g: { banner: "love", butterfly: "1", pearls: "1" } },
    { f: { lavender: 4 }, w: "none", r: "none" },
    { f: { rose: 24, peony: 16 } },
  ];
  for (const spec of specs) {
    const b = C.bouquet(spec);
    const a = JSON.stringify(b.build(mulberry32(b.seed))), c = JSON.stringify(b.build(mulberry32(b.seed)));
    assert.equal(a, c, "deterministic");
    const S = b.build(mulberry32(b.seed));
    const heads = Object.entries(b.spec.f).filter(([id]) => !globalThis.ShopData.FLOWER[id].filler).reduce((s, [, q]) => s + q, 0);
    assert.equal(S.heads.length, heads);
    for (const h of S.heads) {
      assert.ok(h.x > -60 && h.x < 1060 && h.y > -40 && h.y < 1250, `head in frame ${h.id} ${h.x},${h.y}`);
      assert.ok(Number.isFinite(h.t) && h.t >= 0.3 && h.t <= 0.73);
    }
    const e = b.envelopeAnchor;
    assert.ok(e.x > 0 && e.x < b.width && e.y > 0 && e.y < b.height);
  }
  const w0 = C.bouquet({ f: { rose: 1 } }).width;
  assert.equal(w0, 1030, "no gifts: bouquet only");
  const S1 = C.bouquet({ f: { rose: 1 }, g: { teddy: "l", perfume: "1", candle: "rose", balloon: "red", bag: "1" } });
  const sc = S1.build(mulberry32(S1.seed));
  assert.equal(sc.gifts.plan.plush.kind, "teddy");
  assert.ok(sc.gifts.plan.plush.x > 900, "plush sits on the right of the bouquet");
  // drawn after the wrap's front so a hat box can't cover it
  const order = [];
  const F = globalThis.Flora, keep = { plush: F.plush, wrapStyle: F.wrapStyle };
  F.plush = () => order.push("plush");
  F.wrapStyle = (P, w, part) => order.push("wrap-" + part);
  try {
    const box = C.bouquet({ f: { rose: 3 }, w: "black", g: { teddy: "l" } });
    const ctx = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true });
    box.draw({ ctx, fill() {}, stroke() {}, detail() {} }, box.build(mulberry32(box.seed)));
  } finally {
    Object.assign(F, keep);
  }
  assert.ok(order.indexOf("plush") > order.indexOf("wrap-front"), "plush drawn after the wrap front: " + order.join(","));
  assert.equal(sc.gifts.plan.front[0].kind, "perfume", "first gift in the lap");
  assert.ok(Math.abs(sc.gifts.plan.front[0].x - sc.gifts.plan.plush.x) < 0.2 * sc.gifts.plan.plush.h, "lap gift held by the plush");
  for (const it of sc.gifts.plan.front.concat(sc.gifts.plan.back)) assert.ok(it.x > 700 && it.x < S1.width, "gift inside the frame " + it.kind);
  assert.ok(sc.gifts.plan.balloon.cy - 0.8 * sc.gifts.plan.balloon.s > 0, "balloon inside the top");
  for (const f of globalThis.ShopData.FLOWERS) assert.ok(globalThis.Flora.KINDS[f.id] || f.filler, "kind " + f.id);
  for (const k of ["wrap", "ribbon", "shape", "gift"]) {
    const list = { wrap: "WRAPS", ribbon: "RIBBONS", shape: "SHAPES", gift: "GIFTS" }[k];
    for (const it of globalThis.ShopData[list]) assert.ok(C.portrait(k, it.id), k + " " + it.id);
  }
});

test("new_catalog_items", () => {
  assert.ok(D.FLOWER["pink-rose"], "pink garden rose");
  assert.ok(D.WRAP.rolled && D.WRAP.rolled.style === "rolled", "black rolled petal wrap");
  assert.ok(D.WRAP.trim && D.WRAP.trim.style === "trim", "white wrap with black trim");
  assert.ok(D.WRAP.pearl && D.WRAP.pearl.style === "fan", "white and pink fan wrap");
  assert.ok(!D.GIFT.hero, "the hero plush was taken out of the shop");
  assert.ok(D.READY["blush-lilies"] > 0, "ready-made blush lilies & roses has a price");
  assert.ok(D.READY["juliet-cascade"] > 0, "ready-made Juliet & orchid cascade has a price");
  assert.ok(D.READY["money-bouquet"] > 0, "ready-made money bouquet has a price");
  assert.deepEqual(D.BACKDROPS.map((b) => b.id), ["none", "gold", "swan", "swans", "starry"]);
});

test("backdrop_travels_with_the_item", () => {
  const q = D.quote({ c: { f: { rose: 2 } }, m: "hi", bg: "starry" }, S.clampNote);
  assert.equal(q.item.bg, "starry");
  assert.equal(D.quote({ b: "tulips", bg: "swan" }, S.clampNote).item.bg, "swan");
  assert.equal(D.quote({ c: { f: { rose: 2 } }, bg: "nope" }, S.clampNote).item.bg, undefined, "unknown backdrop dropped");
  assert.equal(D.quote({ c: { f: { rose: 2 } }, bg: "none" }, S.clampNote).item.bg, undefined, "plain night needs no field");
  assert.equal(q.total, D.quote({ c: { f: { rose: 2 } }, m: "hi" }, S.clampNote).total, "backgrounds are free");
});
