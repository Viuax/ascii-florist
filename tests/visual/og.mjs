// Renders og-bouquet.png (1200x630), the picture in short-link preview cards.
// Usage: node tests/visual/og.mjs
import puppeteer from "puppeteer-core";
import { startDev } from "../../worker/dev.mjs";
const dev = await startDev({ port: 0, quiet: true });
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
await page.goto(dev.base + "shop.html");
await page.evaluate(() => {
  document.body.innerHTML = '<canvas id="c" style="position:fixed;inset:0;width:1200px;height:630px;background:#000"></canvas>';
  AsciiBloom.create(document.getElementById("c"), {
    bouquet: Compose.bouquet({ f: { rose: 6, peony: 3, daisy: 3, "babys-breath": 3 }, w: "blush", r: "silk", g: { teddy: "l", perfume: "1" } }),
    speed: 0.01, startDelay: 0, padding: 16, twinkle: false,
  });
});
await new Promise((r) => setTimeout(r, 2500));
await page.screenshot({ path: new URL("../../og-bouquet.png", import.meta.url).pathname });
await browser.close();
await dev.close();
console.log("wrote og-bouquet.png");
