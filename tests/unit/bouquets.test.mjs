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
  assert.deepEqual(globalThis.Catalog?.ORDER, ["money-bouquet", "juliet-cascade", "blush-lilies", "white-lilies", "garden-mix", "pink-lily", "red-roses", "spider-lily", "tulips"]);
});
test("juliet_cascade_staging", () => {
  // black stage, white drifting dots, two blue morphos (also on phones), finer dots
  const b = globalThis.BOUQUETS["juliet-cascade"];
  assert.equal(b.motes, "white");
  assert.deepEqual(b.critters, { pigeon: false, morphos: 2, monarchs: 0, phoneAll: true });
  assert.ok(b.cellScale > 0 && b.cellScale < 1);
  assert.equal(b.threads, false);
  const items = b.build(mulberry32(b.seed)).items, kinds = new Set(items.map((i) => i.kind));
  for (const k of ["lily", "bud", "grass", "jasmine", "ribbon", "wrap"]) assert.ok(kinds.has(k), k);
  assert.equal(items.filter((i) => i.kind === "lily").length, 7, "seven giant lilies");
  assert.deepEqual(items.filter((i) => i.kind === "ribbon" && i.sway).map((i) => i.sway), [3, 3, 3, 4, 4], "three tails and two loops ripple");
});
test("juliet_cascade_painting", async () => {
  // the owner's painting ships with the site (a same-origin JPEG the engine can read)
  const fs = await import("node:fs");
  const b = globalThis.BOUQUETS["juliet-cascade"];
  assert.match(b.painting, /^img\/[\w-]+\.jpg$/);
  const buf = fs.readFileSync(new URL("../../" + b.painting, import.meta.url));
  assert.equal(buf.readUInt16BE(0), 0xffd8, "JPEG");
});
test("juliet_cascade_painting_motion", () => {
  // the painting's moving parts are described in its own 0..1 coordinates
  const m = globalThis.BOUQUETS["juliet-cascade"].paintingMotion;
  const inside = ([x, y]) => x >= 0 && x <= 1 && y >= 0 && y <= 1;
  assert.ok(m.lights.length >= 3 && m.lights.length <= 10);
  for (const l of m.lights.concat(m.swirls)) assert.ok(inside(l) && l[2] > 0 && l[3] !== 0, String(l));
  for (const line of [m.sky, m.shore]) {
    assert.ok(line.every(inside));
    assert.ok(line.every((p, i) => !i || p[0] >= line[i - 1][0]), "left to right");
  }
  // the sky ends above the water everywhere
  for (let u = 0; u <= 1; u += 0.05) {
    const at = (l) => { let y = l[0][1]; for (let i = 1; i < l.length; i++) if (u >= l[i - 1][0]) y = l[i - 1][1] + (l[i][1] - l[i - 1][1]) * Math.min(1, (u - l[i - 1][0]) / (l[i][0] - l[i - 1][0] || 1)); return y; };
    assert.ok(at(m.sky) < at(m.shore), "u=" + u);
  }
});
test("juliet_cascade_music", async () => {
  // its record's music and cover ship with the site
  const fs = await import("node:fs");
  const m = globalThis.BOUQUETS["juliet-cascade"].music;
  for (const f of [m.src, m.cover]) assert.ok(fs.existsSync(new URL("../../" + f, import.meta.url)), f);
  assert.ok(m.title);
  assert.equal(BOUQUETS["juliet-cascade"].whisper, "promise to keep it between us");
  assert.equal(BOUQUETS["juliet-cascade"].reply, false);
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
