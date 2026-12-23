// Smoke cases. url is relative to the site root.
import { load } from "../unit/load.mjs";
load("js/share.js");
const S = globalThis.FlowerShare;
const letterHash = () => new URL(S.makeLink("garden-mix", { to: "Mom", m: "line one\n" + "x".repeat(60), from: "Z", env: "sage" }, "https://x.io/")).hash;
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

const custom = (spec, note) => S.encode(Object.assign({ c: spec }, note || {}));
async function paidLink(ctx, payload) {
  const api = ctx.base + "api";
  const o = await (await fetch(api + "/orders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ payload }) })).json();
  await fetch(api + "/orders/" + o.id + "/demo-pay", { method: "POST" });
  const got = await (await fetch(api + "/orders/" + o.id)).json();
  return { payload: got.payload, sig: got.sig };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// On phones the preview is sticky at the top; centre the target before tapping it.
async function tap(page, sel) {
  await page.$eval(sel, (e) => e.scrollIntoView({ block: "center" }));
  await page.click(sel);
}

export const cases = [
  {
    name: "shop",
    url: "shop.html",
    waitMs: 2500,
    canvas: "#preview",
    lit: false,
    check: async (page, size, { litRatio }) => {
      await page.evaluate(() => localStorage.clear());
      await page.reload();
      await sleep(1500);
      const cards = await page.$$eval('[data-kind="flower"]', (e) => e.length);
      assert(cards === 27, "27 flower cards, got " + cards);
      assert(await page.$eval("#buy", (b) => b.disabled), "buy disabled with no flowers");
      for (let i = 0; i < 3; i++) await tap(page, '[data-kind="flower"][data-id="rose"] [data-act="inc"]');
      await tap(page, '[data-kind="flower"][data-id="daisy"] canvas');
      assert((await page.$eval('[data-id="rose"] output', (e) => e.textContent)) === "3", "rose qty 3");
      assert((await page.$eval('[data-id="daisy"] output', (e) => e.textContent)) === "1", "tap card adds one daisy");
      await tap(page, "#t-gifts");
      await tap(page, '[data-kind="gift"][data-id="teddy"] [data-variant="s"]');
      await tap(page, "#t-wrap");
      await tap(page, '[data-kind="wrap"][data-id="lilac"] [data-pick]');
      const total = await page.$eval("#total", (e) => e.textContent);
      // 3 roses + 1 daisy + lilac collar + silk tails (default) + small teddy
      assert(total === "₮" + (1800 + 300 + 800 + 500 + 3500).toLocaleString("en-US"), "total " + total);
      const lines = await page.$$eval("#lines li", (e) => e.length);
      assert(lines === 5, "5 summary lines, got " + lines);
      await tap(page, '#lines button[aria-label="remove Daisy"]');
      assert((await page.$eval('[data-id="daisy"] output', (e) => e.textContent)) === "0", "daisy removed");
      await sleep(2500);
      const r = await litRatio(page, "#preview");
      assert(r > 0.02, "preview lit " + r.toFixed(4));
      await page.reload();
      await sleep(800);
      assert((await page.$eval('[data-id="rose"] output', (e) => e.textContent)) === "3", "draft survives reload");
      await page.evaluate(() => scrollTo(0, 0));
      await page.click("#t-card");
      await page.type("#to", "Mom");
      const buy = size.name === "phone" ? "#barBuy" : "#buy";
      await Promise.all([page.waitForNavigation(), page.click(buy)]);
      const item = await page.evaluate(() => FlowerShare.decode(location.hash.slice(1)));
      assert(item && item.c && item.c.f.rose === 3 && item.c.w === "lilac" && item.c.g.teddy === "s" && item.to === "Mom", "checkout item " + JSON.stringify(item));
    },
  },
  {
    name: "shop-save",
    url: "shop.html",
    waitMs: 1500,
    lit: false,
    check: async (page) => {
      await page.evaluate(() => localStorage.clear());
      await page.reload();
      await sleep(800);
      assert(await page.$eval("#save", (b) => b.disabled), "save disabled with no flowers");
      for (let i = 0; i < 3; i++) await tap(page, '[data-kind="flower"][data-id="rose"] [data-act="inc"]');
      await tap(page, "#t-gifts");
      await tap(page, '[data-kind="gift"][data-id="teddy"] [data-variant="l"]');
      await tap(page, "#save");
      await page.reload();
      await sleep(800);
      assert((await page.$eval("#t-saved", (e) => e.textContent)).includes("(1)"), "saved tab shows 1");
      await tap(page, "#reset");
      assert((await page.$eval('[data-id="rose"] output', (e) => e.textContent)) === "0", "reset");
      await tap(page, "#t-saved");
      const name = await page.$eval('[data-kind="saved"] h3', (e) => e.textContent);
      assert(name === "3 Rose + Teddy bear", "saved name: " + name);
      await tap(page, '[data-kind="saved"] [data-act="open"]');
      assert((await page.$eval('[data-id="rose"] output', (e) => e.textContent)) === "3", "opened design restores roses");
      assert(await page.evaluate(() => __shop.spec.g.teddy === "l"), "opened design restores the teddy");
      await tap(page, "#t-saved");
      await tap(page, '[data-kind="saved"] [data-act="remove"]');
      assert((await page.$eval("#t-saved", (e) => e.textContent)) === "saved", "removed");
    },
  },
  {
    name: "checkout-flow",
    url: () => "checkout.html#" + custom({ f: { tulip: 5, eucalyptus: 2 }, g: { banner: "bday" } }, { to: "Ana", m: "happy day" }),
    waitMs: 1500,
    lit: false,
    check: async (page) => {
      const pay = await page.$eval("#pay", (b) => b.textContent);
      // 5 tulips + 2 eucalyptus + blush fan + silk tails + banner
      assert(pay === "pay ₮5,200", "pay label " + pay);
      await Promise.all([page.waitForNavigation(), page.click("#pay")]);
      assert(page.url().includes("pay-demo.html?order="), "demo payment page: " + page.url());
      await sleep(800);
      await Promise.all([page.waitForNavigation(), page.click("#pay")]);
      await page.waitForSelector("#s-paid:not([hidden])", { timeout: 8000 });
      const link = await page.$eval("#url", (e) => e.textContent);
      assert(/^http:\/\/localhost:\d+\/[a-hjkmnp-z2-9]{6}$/.test(link), "paid short link " + link);
      await page.goto(link);
      await sleep(11000);
      const r = await page.evaluate(() => ({ v: window.__verified, tag: !!document.querySelector("#preview-tag"), env: !!document.querySelector("#envelope"), occ: document.querySelector("#occasion")?.textContent }));
      assert(r.v === true, "link verifies");
      assert(!r.tag, "no preview tag on a paid link");
      assert(r.env, "envelope on a paid link with a note");
      assert(r.occ === "happy birthday", "occasion " + r.occ);
      await page.waitForSelector("#reply.show", { timeout: 10000 });
      assert((await page.$eval("#reply a", (a) => a.textContent)) === "send flowers back →", "reply link on a paid link");
    },
  },
  {
    name: "free-short-link",
    free: "api",
    url: () => "checkout.html#" + custom({ f: { tulip: 6 } }, { to: "Bo", m: "short" }),
    waitMs: 1500,
    lit: false,
    check: async (page) => {
      await page.click("#pay");
      await page.waitForSelector("#s-paid:not([hidden])", { timeout: 5000 });
      const link = await page.$eval("#url", (e) => e.textContent);
      assert(/^http:\/\/localhost:\d+\/[a-hjkmnp-z2-9]{6}$/.test(link), "short link: " + link);
      await page.goto(link);
      await sleep(12000);
      const r = await page.evaluate(() => ({ url: location.href, id: window.__bouquetId, tag: !!document.querySelector("#preview-tag"), env: !!document.querySelector("#envelope") }));
      assert(r.url.includes("bloom.html?k="), "lands on the bouquet: " + r.url);
      assert(r.id === "custom" && r.env && !r.tag, "bouquet with envelope, no preview tag " + JSON.stringify(r));
    },
  },
  {
    name: "free-links",
    free: true,
    url: () => "checkout.html#" + custom({ f: { "lily-of-the-valley": 5, rose: 3 } }, { to: "Bo", m: "test" }),
    waitMs: 1500,
    lit: false,
    check: async (page) => {
      assert((await page.$eval("#pay", (b) => b.textContent)) === "get the link · free", "free button");
      await page.click("#pay");
      await page.waitForSelector("#s-paid:not([hidden])", { timeout: 4000 });
      const link = await page.$eval("#url", (e) => e.textContent);
      assert(/bloom\.html\?d=[\w-]+$/.test(link), "free link has no signature: " + link);
      await page.goto(link);
      await sleep(12000);
      const r = await page.evaluate(() => ({ v: window.__verified, tag: !!document.querySelector("#preview-tag"), env: !!document.querySelector("#envelope") }));
      assert(r.v === false && !r.tag, "no preview tag in testing mode");
      assert(r.env, "envelope shown");
    },
  },
  {
    name: "bloom-alive",
    url: () => "bloom.html?d=" + custom({ f: { rose: 8, daisy: 3 }, w: "blush", g: { teddy: "l", candle: "rose", balloon: "red", butterfly: "1" } }, { m: "hi" }),
    waitMs: 14000,
    check: async (page, size, { litRatio }) => {
      const a = await page.evaluate(() => window.__engine.alive);
      assert(a && a.breeze > 50, "flowers sway: " + JSON.stringify(a));
      assert(a.sprites >= 3, "bear, candle and balloon move: " + JSON.stringify(a));
      assert(a.threads >= 8 && a.strokes > 2000, "flowers are drawn in fine threads: " + JSON.stringify(a));
      const g = await page.evaluate(() => window.__engine.grid);
      assert(g && g.glyph === "dot" && g.cellW === g.cellH && g.cellH <= 6, "drawn in fine dots: " + JSON.stringify(g));
      const grab = () => page.$eval("#stage", (c) => Array.from(c.getContext("2d").getImageData(0, 0, c.width, c.height).data.filter((_, i) => i % 64 === 0)));
      const x = await grab();
      await sleep(700);
      const y = await grab();
      let d = 0;
      for (let i = 0; i < x.length; i++) if (Math.abs(x[i] - y[i]) > 40) d++;
      assert(d > 200, "picture keeps moving after it formed: " + d);
    },
  },
  {
    name: "bloom-alive-ready",
    url: "bloom.html?b=tulips",
    waitMs: 12000,
    sizes: ["phone"],
    check: async (page) => {
      const a = await page.evaluate(() => window.__engine.alive);
      assert(a && a.breeze > 50 && a.sprites === 0, "ready-made tulips sway: " + JSON.stringify(a));
    },
  },
  {
    name: "bloom-backdrop",
    url: () => "bloom.html?d=" + custom({ f: { "pink-rose": 5, lily: 2 }, w: "rolled", r: "satin", g: { teddy: "l" } }, { m: "hi", bg: "starry" }),
    waitMs: 5000,
    check: async (page) => {
      const r = await page.evaluate(() => {
        const c = document.querySelector("#backdrop");
        if (!c) return null;
        const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
        let lit = 0, n = 0;
        for (let i = 0; i < d.length; i += 4 * 97) { n++; if (d[i] + d[i + 1] + d[i + 2] > 60) lit++; }
        return { lit: lit / n, behind: getComputedStyle(c).zIndex < getComputedStyle(document.querySelector("#stage")).zIndex || getComputedStyle(c).zIndex === "auto" };
      });
      assert(r && r.lit > 0.05, "starry backdrop painted behind the bouquet: " + JSON.stringify(r));
    },
  },
  {
    name: "bloom-unpaid",
    url: () => "bloom.html#" + custom({ f: { rose: 5, daisy: 4 }, g: { chocolates: "l" } }, { m: "hi" }),
    waitMs: 9000,
    check: async (page) => {
      const r = await page.evaluate(() => ({ v: window.__verified, tag: !!document.querySelector("#preview-tag") }));
      assert(r.v === false && r.tag, "unpaid custom link shows the preview tag");
    },
  },
  {
    name: "bloom-short",
    url: async (ctx) => {
      const api = ctx.base + "api";
      const o = await (await fetch(api + "/orders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ payload: custom({ f: { rose: 4 }, g: { teddy: "s" } }, { to: "Ana", m: "hi" }) }) })).json();
      await fetch(api + "/orders/" + o.id + "/demo-pay", { method: "POST" });
      const got = await (await fetch(api + "/orders/" + o.id)).json();
      return "bloom.html?k=" + got.code;
    },
    waitMs: 12000,
    check: async (page) => {
      const r = await page.evaluate(() => ({ id: window.__bouquetId, v: window.__verified, env: !!document.querySelector("#envelope") }));
      assert(r.id === "custom", "short link opens the custom bouquet, got " + r.id);
      assert(r.v === true, "short link carries the signature");
      assert(r.env, "envelope shown");
    },
  },
  {
    name: "bloom-missing",
    url: "bloom.html?k=zzzzzz",
    waitMs: 2500,
    lit: false,
    check: async (page) => {
      const r = await page.evaluate(() => ({ id: window.__bouquetId, msg: document.querySelector("#missing")?.textContent || "" }));
      assert(r.msg.includes("doesn't exist"), "missing message: " + r.msg);
      assert(r.id === undefined, "no fallback bouquet for a missing link");
    },
  },
  {
    name: "bloom-tampered",
    sizes: ["desktop"],
    url: async (ctx) => {
      const { payload, sig } = await paidLink(ctx, S.encode({ b: "tulips", m: "paid for this" }));
      const forged = S.encode(Object.assign(S.decode(payload), { m: "something else" }));
      return "bloom.html#" + forged + "." + sig;
    },
    waitMs: 4000,
    check: async (page) => {
      assert(await page.$("#preview-tag"), "tampered link must show the preview tag");
      await sleep(6000);
      assert(!(await page.$("#reply")), "no reply link on a preview");
    },
  },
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
      assert((await page.$eval("#price", (e) => e.textContent)) === "₮7,000", "price shown");
      await Promise.all([page.waitForNavigation(), page.click("#make")]);
      assert(page.url().includes("checkout.html#"), "goes to checkout: " + page.url());
      const item = await page.evaluate(() => FlowerShare.decode(location.hash.slice(1)));
      assert(JSON.stringify(item) === JSON.stringify({ b: "tulips", m: "a".repeat(150), env: "pink" }), "item " + JSON.stringify(item));
    },
  },
  {
    name: "help",
    url: "help.html#faq",
    waitMs: 800,
    lit: false,
    check: async (page) => {
      const n = await page.$$eval("#faq details", (e) => e.length);
      assert(n >= 6, "faq entries " + n);
      await tap(page, "#faq details summary");
      assert(await page.$eval("#faq details", (d) => d.open), "faq entry opens");
      const ig = await page.$eval(".site-foot [data-ig]", (a) => a.href);
      assert(/^https:\/\/instagram\.com\/\w/.test(ig), "footer instagram " + ig);
      const w = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert(w <= 0, "no sideways scroll, overflow " + w);
    },
  },
  {
    name: "not-found",
    url: "no/such/page",
    waitMs: 500,
    lit: false,
    check: async (page) => {
      assert((await page.$eval("h1", (h) => h.textContent)) === "This page has wilted", "404 heading");
      const home = await page.$eval('a[href="index.html"]', (a) => a.href);
      assert(new URL(home).pathname === "/index.html", "home link resolves to the site root: " + home);
    },
  },
  {
    name: "gallery",
    url: "gallery.html",
    waitMs: 2500,
    lit: false,
    check: async (page) => {
      const hrefs = await page.$$eval("#grid .card", (els) => els.map((e) => e.getAttribute("href")));
      // the lily crescent (id juliet-cascade) was made for a client: it's the custom-development example, not a grid card
      const ids = ["money-bouquet", "blush-lilies", "white-lilies", "garden-mix", "pink-lily", "red-roses", "spider-lily", "tulips"];
      assert(hrefs.length === 8, `expected 8 cards, got ${hrefs.length}`);
      const ex = await page.$eval("#custom", (s) => ({ href: s.querySelector("#example").getAttribute("href"), name: s.querySelector("#example-name").textContent, req: !!s.querySelector("#request") }));
      assert(ex.href === "send.html?b=juliet-cascade" && ex.name === "Moonlit Lily Crescent" && ex.req, "custom section " + JSON.stringify(ex));
      assert(JSON.stringify(hrefs) === JSON.stringify(ids.map((i) => "send.html?b=" + i)), "card hrefs: " + hrefs.join(","));
      await page.evaluate(() => document.querySelector("#grid .card:last-child").scrollIntoView());
      await new Promise((r) => setTimeout(r, 6000));
      const r = await page.$eval("#grid .card:last-child canvas", (c) => {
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
          rightShop: vis(right) && !!right.querySelector('a[href="shop.html"]'),
          overlap: !!(a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom),
        };
      });
      const a = await page.evaluate(() => window.__engine.alive);
      assert(a && a.breeze > 50, "intro flowers sway: " + JSON.stringify(a));
      assert(r.leftLink, "left side with gallery link not visible");
      assert(r.rightShop, "right side must link to the shop");
      assert(!r.overlap, "side panels overlap");
    },
  },
  {
    name: "landing-skip",
    url: "index.html",
    waitMs: 1200,
    lit: false,
    check: async (page) => {
      const before = await page.evaluate(() => ({ done: window.__engine.done, skip: !!document.querySelector("#skip") && getComputedStyle(document.querySelector("#skip")).display !== "none" }));
      assert(!before.done && before.skip, "skip shows while the intro forms: " + JSON.stringify(before));
      await page.click("#skip");
      await sleep(1800);
      const r = await page.evaluate(() => ({
        done: window.__engine.done,
        panels: getComputedStyle(document.querySelector(".side.left")).opacity > 0.9,
        skipGone: getComputedStyle(document.querySelector("#skip")).display === "none",
      }));
      assert(r.done && r.panels && r.skipGone, "skip jumps to the finished intro: " + JSON.stringify(r));
    },
  },
  {
    // the lily crescent draws itself live, every petal moving; without WebGL2 it still blooms and sways
    name: "bloom-live",
    url: "bloom.html?b=juliet-cascade",
    lit: false, // the first canvas is the painting's own
    waitMs: 11000,
    check: async (page) => {
      const alive = () => page.evaluate(() => window.__engine.alive);
      assert((await alive()).live, "drawn live " + JSON.stringify(await alive()));
      const moved = await page.evaluate(() => {
        const b = BOUQUETS["juliet-cascade"], L = b.live(b.build(Math.random)), cv = document.createElement("canvas");
        const shot = (o) => {
          const pic = L.render(Object.assign({ scale: 0.3 }, o));
          cv.width = pic.width;
          cv.height = pic.height;
          const x = cv.getContext("2d", { willReadFrequently: true });
          x.drawImage(pic, 0, 0);
          return x.getImageData(0, 0, cv.width, cv.height).data;
        };
        const part = (a, c) => { let n = 0, all = 0; for (let i = 0; i < a.length; i += 4) if (a[i + 3] || c[i + 3]) { all++; if (Math.abs(a[i] - c[i]) > 12) n++; } return n / all; };
        let together = 0, fastest = 0, before = null;
        for (let i = 0; i < 600; i++) {
          L.render({ scale: 0.05, t: i / 10, k: 1 });
          const now = L.heads.map((h) => h.dx);
          if (before) {
            const v = now.map((x, j) => (x - before[j]) * 10);
            if (v.every((x) => x >= 0) || v.every((x) => x <= 0)) together += 1 / 599;
            fastest = Math.max(fastest, ...v.map(Math.abs));
          }
          before = now;
        }
        return { together, fastest, still: part(shot({ t: 3, k: 0 }), shot({ t: 4, k: 0 })), wind: part(shot({ t: 3, k: 1 }), shot({ t: 4, k: 1 })) };
      });
      assert(moved.together > 0.85 && moved.fastest < 20, "one slow wind moves every lily the same way " + JSON.stringify(moved));
      assert(moved.still === 0 && moved.wind > 0.25, "still at rest, moving all over in the wind " + JSON.stringify(moved));
      await page.evaluateOnNewDocument(() => {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (kind, ...a) { return kind === "webgl2" ? null : get.call(this, kind, ...a); };
      });
      await page.reload();
      await page.waitForFunction(() => window.__engine && window.__engine.alive.breeze > 0, { timeout: 25000 });
      assert(!(await alive()).live, "falls back without WebGL2");
    },
  },
  {
    // the lily crescent's song, with a stand-in for YouTube's player that does what the test says
    name: "bloom-song",
    url: "bloom.html?b=juliet-cascade",
    lit: false,
    waitMs: 0,
    check: async (page, size) => {
      const stub = `(() => {
        const S = { ENDED: 0, PLAYING: 1, PAUSED: 2 };
        class Player {
          constructor(el, o) {
            window.__yt = this; this.o = o; this.log = []; this.t = 0;
            const f = document.createElement("iframe"); el.replaceWith(f);
            setTimeout(() => o.events.onReady({ target: this }), 50);
          }
          state(data) { this.o.events.onStateChange({ target: this, data }); }
          error(data) { this.o.events.onError({ target: this, data }); }
          playVideo() { this.log.push("play"); if (!window.__held) this.state(1); }
          pauseVideo() { this.log.push("pause"); this.state(2); }
          seekTo(t) { this.log.push("seek" + t); this.t = t; }
          getCurrentTime() { return this.t; }
          loadVideoById(id, t) { this.log.push("load" + t); }
        }
        window.YT = { Player, PlayerState: S };
        onYouTubeIframeAPIReady();
      })();`;
      await page.setRequestInterception(true);
      page.on("request", (r) => r.url().includes("youtube.com/iframe_api") ? r.respond({ contentType: "text/javascript", body: stub }) : r.continue());
      const label = () => page.$eval(".music", (b) => b.getAttribute("aria-label"));
      const yt = (fn, ...a) => page.evaluate((f, x) => window.__yt[f](...x), fn, a);
      const press = () => page.click(".music", { offset: { x: 24, y: record.h / 2 } }); // its rim: the player fills the middle
      const open = async () => { await page.reload(); await page.waitForFunction(() => window.__yt && window.__yt.log.length); };

      await open();
      assert(await label() === "Pause music: Sunsetz", "plays as it opens: " + await label());
      const [player, record] = await page.evaluate(() => [".tune", ".music"].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; }));
      assert(player.w >= 200 && player.h >= 200 && player.l >= 0 && player.r <= size.width && player.b <= size.height, "player whole and big enough " + JSON.stringify(player));
      const mid = (r) => [(r.l + r.r) / 2, (r.t + r.b) / 2], [px, py] = mid(player), [rx, ry] = mid(record);
      assert(Math.hypot(px - rx, py - ry) < 2 && record.w / 2 >= Math.hypot(player.w, player.h) / 2 && record.l >= 0, "player whole in the middle of the record " + JSON.stringify(record));
      const seen = await page.evaluate(([l, t]) => [[2, 2], [100, 100], [198, 198]].every(([x, y]) => document.elementFromPoint(l + x, t + y).closest(".tune")), [player.l, player.t]);
      assert(seen, "nothing lies over the player");
      await press();
      assert(await label() === "Play music: Sunsetz", "record pauses");
      await press();
      assert(await label() === "Pause music: Sunsetz", "record plays again");
      // a hiccup mid-song tries again from the same spot, and never swaps the song
      await page.evaluate(() => (window.__yt.t = 42));
      await yt("error", 5);
      assert((await page.evaluate(() => window.__yt.log)).includes("load42"), "retries where it was");
      await press(); // paused while it was loading again
      await yt("state", 1);
      assert(await label() === "Play music: Sunsetz" && (await page.evaluate(() => window.__yt.log.at(-1))) === "pause", "a retry doesn't undo a pause");
      await press();
      await yt("error", 5);
      await yt("error", 5);
      assert(await label() === "Play music: Sunsetz", "keeps the song after a second error: " + await label());
      await yt("state", 1);
      await yt("state", 0);
      assert((await page.evaluate(() => window.__yt.log.slice(-2).join())) === "seek0,play", "goes round again");

      // sound held back by the browser: the first tap on the page starts it
      await page.evaluateOnNewDocument(() => (window.__held = true));
      await open();
      assert(await label() === "Play music: Sunsetz", "waits while held back");
      await page.evaluate(() => (window.__held = false));
      await page.mouse.click(20, 20);
      assert(await label() === "Pause music: Sunsetz", "first tap starts it");

      // a song that never plays gives way to the bouquet's own record
      await open();
      await yt("error", 150);
      await yt("error", 150);
      assert(!(await page.$(".tune")) && (await page.$$(".music")).length === 1 && /Passionate/.test(await label()), "falls back to the record: " + await label());
    },
  },
  { name: "bloom-money-bouquet", url: "bloom.html?b=money-bouquet", waitMs: 11000 },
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
