// Loads the browser scripts into this Node process (window = globalThis).
import fs from "node:fs";
import vm from "node:vm";
globalThis.window = globalThis;
const root = new URL("../../", import.meta.url);
export function load(rel) {
  const p = new URL(rel, root);
  if (fs.existsSync(p)) vm.runInThisContext(fs.readFileSync(p, "utf8"), { filename: rel });
}
export function loadAll() {
  for (const f of ["js/share.js", "js/flora.js", "js/catalog.js", "js/shop-data.js", "js/flora-shop.js", "js/flora-gifts.js", "js/flora-wraps.js", "js/compose.js"]) load(f);
  for (const f of fs.readdirSync(new URL("js/bouquets/", root)).filter((f) => f.endsWith(".js"))) load("js/bouquets/" + f);
}
export function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
