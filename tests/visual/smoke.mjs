// Browser smoke tests. Usage: node tests/visual/smoke.mjs [--shot] [--only <name>]
// SMOKE_BASE=<url/> runs against a deployed copy; CHROME_PATH overrides Chrome.
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import { cases } from "./cases.mjs";

const args = process.argv.slice(2);
const shot = args.includes("--shot");
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
const root = new URL("../../", import.meta.url);
// Default: run against the local dev server (site + payment API with demo payments).
const { startDev } = await import("../../worker/dev.mjs");
const dev = process.env.SMOKE_BASE ? null : await startDev({ port: 0, quiet: true, freeLinks: false });
const BASE = process.env.SMOKE_BASE || dev.base;
const ctx = { base: BASE, publicKey: dev && dev.publicKey };
const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const SIZES = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "phone", width: 360, height: 640 },
];
const outDir = new URL("out/", import.meta.url);
if (shot) fs.mkdirSync(outDir, { recursive: true });

// Share of canvas pixels that are lit (any channel > 40), sampled.
export async function litRatio(page, selector = "canvas") {
  return page.$eval(selector, (c) => {
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let lit = 0, n = 0;
    for (let i = 0; i < d.length; i += 4 * 7) {
      n++;
      if (d[i] > 40 || d[i + 1] > 40 || d[i + 2] > 40) lit++;
    }
    return lit / n;
  });
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--hide-scrollbars"], dumpio: !!process.env.SMOKE_DEBUG });
let failed = 0;
for (const c of cases) {
  if (only && c.name !== only) continue;
  for (const size of c.sizes ? SIZES.filter((s) => c.sizes.includes(s.name)) : SIZES) {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setViewport({ width: size.width, height: size.height, deviceScaleFactor: 2 });
    if (dev) dev.env.FREE_LINKS = c.free === "api" ? "1" : "0";
    if (c.free) {
      // testing mode: serve a config with freeLinks on (with or without the link service)
      const cfg = c.free === "api" ? { api: "/api", publicKey: ctx.publicKey, freeLinks: true } : { api: "", publicKey: "", freeLinks: true };
      await page.setRequestInterception(true);
      page.on("request", (r) => r.url().endsWith("/js/config.js")
        ? r.respond({ contentType: "text/javascript", body: "window.FLORIST_CONFIG = " + JSON.stringify(cfg) + ";" })
        : r.continue());
    }
    const label = `${c.name} @${size.name}`;
    try {
      await page.goto(new URL(typeof c.url === "function" ? await c.url(ctx) : c.url, BASE).href);
      await new Promise((r) => setTimeout(r, c.waitMs ?? 3000));
      if (c.lit !== false) {
        const r = await litRatio(page, c.canvas || "canvas:not([hidden])");
        if (r < 0.02) throw new Error(`canvas lit ratio ${r.toFixed(4)} < 0.02`);
      }
      const sw = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      if (sw[0] > sw[1]) throw new Error(`horizontal scroll: ${sw[0]} > ${sw[1]}`);
      if (c.check) await c.check(page, size, { litRatio, ctx });
      if (errors.length) throw new Error("pageerror: " + errors.join(" | "));
      console.log("PASS", label);
    } catch (e) {
      failed++;
      console.log("FAIL", label, "-", e.message);
      if (process.env.SMOKE_DEBUG) console.log(e.stack);
    }
    if (shot) await page.screenshot({ path: new URL(`${c.name}-${size.name}.png`, outDir).pathname });
    await page.close();
  }
}
await browser.close();
if (dev) await dev.close();
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
