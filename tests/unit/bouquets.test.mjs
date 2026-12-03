import test from "node:test";
import assert from "node:assert/strict";
import { loadAll, mulberry32 } from "./load.mjs";

loadAll();
const ids = Object.keys(globalThis.BOUQUETS);

test("flora_loaded", () => {
  for (const fn of ["rgb", "lin", "path", "line", "leaf", "bud", "bloom", "bloomParts", "mum", "ribbon"]) {
    assert.equal(typeof globalThis.Flora?.[fn], "function", fn);
  }
  for (const s of ["lilyWhite", "lilyPink", "lilyPinkDeep", "alstroWhite", "alstroPink"]) assert.ok(globalThis.Flora.STYLES[s], s);
});

for (const id of ids) {
  test(`contract_${id}`, () => {
    const b = globalThis.BOUQUETS[id];
    assert.equal(b.id, id);
    assert.equal(typeof b.name, "string");
    assert.equal(typeof b.blurb, "string");
    assert.ok(b.width > 0 && b.height > 0);
    assert.equal(typeof b.build, "function");
    assert.equal(typeof b.draw, "function");
    const a = b.envelopeAnchor;
    assert.ok(a && a.x >= 0 && a.x <= b.width && a.y >= 0 && a.y <= b.height && a.w > 0, "envelopeAnchor");
  });
  test(`deterministic_${id}`, () => {
    const b = globalThis.BOUQUETS[id];
    assert.equal(JSON.stringify(b.build(mulberry32(b.seed))), JSON.stringify(b.build(mulberry32(b.seed))));
  });
}

test("catalog_order", () => {
  assert.deepEqual(globalThis.Catalog?.ORDER, ["juliet-cascade", "blush-lilies", "white-lilies", "garden-mix", "pink-lily", "red-roses", "spider-lily", "tulips"]);
});
test("juliet_cascade_staging", () => {
  // black stage, white drifting dots, two blue morphos (also on phones), finer dots
  const b = globalThis.BOUQUETS["juliet-cascade"];
  assert.equal(b.motes, "white");
  assert.deepEqual(b.critters, { fish: false, pigeon: false, morphos: 2, monarchs: 0, phoneAll: true });
  assert.ok(b.cellScale > 0 && b.cellScale < 1);
  assert.equal(b.threads, false);
  const kinds = new Set(b.build(mulberry32(b.seed)).items.map((i) => i.kind));
  for (const k of ["juliet", "peony", "orchid", "lotv", "delph", "ribbon", "silkWrap"]) assert.ok(kinds.has(k), k);
});
test("catalog_fallback", () => {
  assert.equal(globalThis.Catalog.get("nope").id, "white-lilies");
  assert.equal(globalThis.Catalog.get("garden-mix").id, "garden-mix");
  assert.equal(globalThis.Catalog.get("pink-lily").id, "pink-lily");
});

for (const id of ["red-roses", "spider-lily", "tulips"]) {
  test(`registered_${id}`, () => assert.ok(globalThis.BOUQUETS[id], id + " not registered"));
}
test("flora_rose_wrap", () => {
  assert.equal(typeof globalThis.Flora.rose, "function");
  assert.equal(typeof globalThis.Flora.wrap, "function");
  assert.equal(typeof globalThis.Flora.eucalyptus, "function");
});

test("flora_spider_style", () => assert.ok(globalThis.Flora.STYLES.spiderLily));

test("flora_tulip_twine", () => {
  assert.equal(typeof globalThis.Flora.tulip, "function");
  assert.equal(typeof globalThis.Flora.twine, "function");
});

test("flora_envelope", () => assert.equal(typeof globalThis.Flora.envelope, "function"));
