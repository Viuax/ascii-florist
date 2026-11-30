// Smoke cases. url is relative to the site root.
import { load } from "../unit/load.mjs";
load("js/share.js");
const S = globalThis.FlowerShare;
const letterHash = () => new URL(S.makeLink("garden-mix", { to: "Mom", m: "line one\n" + "x".repeat(60), from: "Z", env: "sage" }, "https://x.io/")).hash;
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

export const cases = [
  {
    name: "bloom-letter",
    url: () => "bloom.html?b=garden-mix" + letterHash(),
    waitMs: 12000,
    check: async (page) => {
      const box = await page.$eval("#envelope", (e) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; });
      assert(box[0] >= 44 && box[1] >= 44, "envelope target " + box);
      await page.click("#envelope");
      await new Promise((r) => setTimeout(r, 6000));
      const r = await page.evaluate(() => {
        const el = document.querySelector("#letter");
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { text: el.textContent, inside: b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight, vis: getComputedStyle(el).opacity > 0.9 };
      });
      assert(r && r.vis, "letter not visible");
      for (const t of ["for Mom", "line one", "— Z"]) assert(r.text.includes(t), "letter missing " + t);
      assert(r.inside, "letter card outside viewport");
    },
  },
  {
    name: "bloom-no-note",
    url: "bloom.html?b=tulips",
    waitMs: 11000,
    check: async (page) => assert(!(await page.$("#envelope")), "envelope shown without a note"),
  },
  {
    name: "bloom-garbage",
    url: "bloom.html?b=tulips#%%%",
    waitMs: 11000,
    check: async (page) => assert(!(await page.$("#envelope")), "envelope shown for a garbage hash"),
  },
  {
    name: "bloom-unknown",
    url: "bloom.html?b=nope",
    waitMs: 4000,
    sizes: ["desktop"],
    check: async (page) => assert((await page.evaluate(() => window.__bouquetId)) === "white-lilies", "unknown id must fall back to white-lilies"),
  },
  {
    name: "send",
    url: "send.html?b=tulips",
    waitMs: 2500,
    check: async (page) => {
      await page.type("#m", "a".repeat(200), { delay: 0 });
      const count = await page.$eval("#mcount", (e) => e.textContent.trim());
      const len = await page.$eval("#m", (e) => e.value.length);
      assert(count === "150 / 150", "counter shows " + count);
      assert(len === 150, "textarea holds " + len);
      await page.click('[data-env="pink"]');
      await page.click("#make");
      const note = await page.evaluate(() => FlowerShare.readNote(new URL(document.querySelector("#url").textContent).hash.slice(1)));
      assert(JSON.stringify(note) === JSON.stringify({ to: "", m: "a".repeat(150), from: "", env: "pink" }), "note " + JSON.stringify(note));
    },
  },
  {
    name: "gallery",
    url: "gallery.html",
    waitMs: 2500,
    lit: false,
    check: async (page) => {
      const hrefs = await page.$$eval(".card", (els) => els.map((e) => e.getAttribute("href")));
      const ids = ["white-lilies", "garden-mix", "pink-lily", "red-roses", "spider-lily", "tulips"];
      assert(hrefs.length === 6, `expected 6 cards, got ${hrefs.length}`);
      assert(JSON.stringify(hrefs) === JSON.stringify(ids.map((i) => "send.html?b=" + i)), "card hrefs: " + hrefs.join(","));
      await page.evaluate(() => document.querySelector(".card:last-child").scrollIntoView());
      await new Promise((r) => setTimeout(r, 6000));
      const r = await page.$eval(".card:last-child canvas", (c) => {
        const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
        let lit = 0, n = 0;
        for (let i = 0; i < d.length; i += 28) { n++; if (d[i] > 40 || d[i + 1] > 40 || d[i + 2] > 40) lit++; }
        return lit / n;
      });
      assert(r > 0.02, `last card canvas lit ${r.toFixed(4)}`);
    },
  },
  {
    name: "landing",
    url: "index.html",
    waitMs: 13000,
    check: async (page) => {
      const r = await page.evaluate(() => {
        const vis = (el) => el && getComputedStyle(el).opacity > 0.9 && el.getBoundingClientRect().width > 0;
        const left = document.querySelector(".side.left"), right = document.querySelector(".side.right");
        const a = left?.getBoundingClientRect(), b = right?.getBoundingClientRect();
        return {
          leftLink: vis(left) && !!left.querySelector('a[href="gallery.html"]'),
          rightSoon: !!right && right.textContent.includes("coming soon") && !right.querySelector("a[href]"),
          overlap: !!(a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom),
        };
      });
      assert(r.leftLink, "left side with gallery link not visible");
      assert(r.rightSoon, "right side must say coming soon with no link");
      assert(!r.overlap, "side panels overlap");
    },
  },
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
