// Smoke cases. url is relative to the site root.
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

export const cases = [
  { name: "bloom-white-lilies", url: "bloom.html?b=white-lilies", waitMs: 11000 },
  { name: "bloom-garden-mix", url: "bloom.html?b=garden-mix", waitMs: 11000 },
  { name: "bloom-pink-lily", url: "bloom.html?b=pink-lily", waitMs: 11000 },
  { name: "bloom-red-roses", url: "bloom.html?b=red-roses", waitMs: 11000 },
  { name: "bloom-spider-lily", url: "bloom.html?b=spider-lily", waitMs: 11000 },
  { name: "bloom-tulips", url: "bloom.html?b=tulips", waitMs: 11000 },
  {
    name: "bloom-decorate",
    url: "tests/visual/fixtures/decorate.html",
    waitMs: 11000,
    check: async (page) => {
      const tint = await page.evaluate(() => {
        const p = window.__engine.toScreen(500, 1030);
        const c = document.querySelector("canvas"), k = c.width / c.clientWidth;
        const d = c.getContext("2d").getImageData(Math.round((p.x - 8) * k), Math.round((p.y - 8) * k), Math.round(16 * k), Math.round(16 * k)).data;
        let r = 0, g = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) if (Math.max(d[i], d[i + 1], d[i + 2]) > 60) { r += d[i]; g += d[i + 1]; n++; }
        return n ? (r - g) / n : -999;
      });
      assert(tint > 30, `decorate tint r-g=${tint.toFixed(1)} not > 30`);
    },
  },
];
