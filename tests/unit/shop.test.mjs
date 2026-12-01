import test from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.mjs";

load("js/share.js");
load("js/shop-data.js");
const D = globalThis.ShopData;
const S = globalThis.FlowerShare;

test("catalog_shape", () => {
  assert.equal(D.FLOWERS.length, 20);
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
  assert.equal(D.WRAPS.length, 8);
  assert.equal(D.RIBBONS.length, 6);
  assert.equal(D.SHAPES.length, 3);
  for (const id of ["chocolates", "teddy", "bag", "butterfly", "pearls", "banner"]) assert.ok(D.GIFT[id], id);
});

test("normalize_clamps_and_cleans", () => {
  const s = D.normalizeSpec({ f: { rose: 30, nope: 3, tulip: -2, daisy: "4.7" }, w: "gold-foil", r: "none", s: "cascade", g: { teddy: "l", bag: "x", fake: 1 } });
  assert.deepEqual(s.f, { rose: 24, daisy: 4 });
  assert.equal(s.w, "kraft");
  assert.equal(s.r, "none");
  assert.equal(s.s, "cascade");
  assert.deepEqual(s.g, { teddy: "l" });
});

test("normalize_caps_total_stems", () => {
  const s = D.normalizeSpec({ f: { rose: 24, peony: 24, tulip: 5 } });
  assert.equal(D.stemCount(s), 40);
  assert.deepEqual(s.f, { rose: 24, peony: 16 });
});

test("normalize_garbage", () => {
  for (const g of [null, 5, "x", [], { f: [1, 2] }]) {
    const s = D.normalizeSpec(g);
    assert.deepEqual(s.f, {});
    assert.equal(s.w, "kraft");
  }
});

test("price_spec", () => {
  const s = D.normalizeSpec({ f: { rose: 3, lavender: 2 }, w: "linen", r: "silk", s: "cascade", g: { chocolates: "l", banner: "bday" } });
  const p = D.priceSpec(s);
  const expect = 3 * 6000 + 2 * 2500 + 12000 + 5000 + 5000 + 45000 + 5000;
  assert.equal(p.total, expect);
  assert.equal(p.lines.reduce((a, l) => a + l.amount, 0), expect);
});

test("quote_ready_and_custom", () => {
  const r = D.quote({ b: "tulips", to: "Mom", m: "hi", env: "sage" }, S.clampNote);
  assert.equal(r.total, D.READY.tulips);
  assert.deepEqual(r.item, { b: "tulips", to: "Mom", m: "hi", env: "sage" });
  const c = D.quote({ c: { f: { rose: 2 } }, from: "Z" }, S.clampNote);
  assert.equal(c.total, 2 * 6000 + 4000 + 3000);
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
  assert.equal(S.itemLink("P", "Q", "https://a.b/x/shop.html"), "https://a.b/x/bloom.html#P.Q");
  assert.equal(S.itemLink("P", "", "https://a.b/x/shop.html"), "https://a.b/x/bloom.html#P");
});

test("compose_layout", async () => {
  const { load: ld, mulberry32 } = await import("./load.mjs");
  for (const f of ["js/flora.js", "js/flora-shop.js", "js/compose.js"]) ld(f);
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
  assert.equal(C.bouquet({ f: { rose: 1 }, g: { teddy: "l" } }).width, 1210);
  for (const f of globalThis.ShopData.FLOWERS) assert.ok(globalThis.Flora.KINDS[f.id] || f.filler, "kind " + f.id);
  for (const k of ["wrap", "ribbon", "shape", "gift"]) {
    const list = { wrap: "WRAPS", ribbon: "RIBBONS", shape: "SHAPES", gift: "GIFTS" }[k];
    for (const it of globalThis.ShopData[list]) assert.ok(C.portrait(k, it.id), k + " " + it.id);
  }
});
