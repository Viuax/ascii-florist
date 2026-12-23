// Renders the pictures in link preview cards (1200x630): og-envelope.png for
// gift links, og-bouquet.png for the shop's own pages.
// Usage: node tests/visual/og.mjs
import puppeteer from "puppeteer-core";
import { startDev } from "../../worker/dev.mjs";
const dev = await startDev({ port: 0, quiet: true });
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
for (const name of ["envelope", "bouquet"]) {
  await page.goto(dev.base + "shop.html");
  await page.evaluate((name) => {
    // the page's little envelope, with the folds and wax seal there is room for here
    const W = 500, H = 345, L = -W / 2, T = -H / 2;
    const envelope = (P) => {
      const x = P.ctx;
      const shade = (x0, y0, x1, y1, a, b) => { const g = x.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
      const shape = (...p) => { x.beginPath(); p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); };
      x.save();
      x.translate(600, 315);
      x.rotate(-0.09);
      shape([L, T], [-L, T], [-L, -T], [L, -T]);
      P.fill(shade(0, T, 0, -T, "#6fa3e6", "#5b8fd6"), 0.9);
      P.detail(() => {
        const fold = (fill, dy, ...p) => { x.save(); shape([L, T], [-L, T], [-L, -T], [L, -T]); x.clip(); x.shadowColor = "rgba(8,20,60,.65)"; x.shadowBlur = 24; x.shadowOffsetY = dy; x.fillStyle = fill; shape(...p); x.fill(); x.shadowColor = "transparent"; x.strokeStyle = "rgba(225,240,255,.75)"; x.lineWidth = 4; x.stroke(); x.restore(); };
        fold(shade(L, 0, 0, 0, "#8fbdf5", "#6b9fe2"), 0, [L, T], [-10, 14], [L, -T]);
        fold(shade(-L, 0, 0, 0, "#6d9fe0", "#5688d0"), 0, [-L, T], [10, 14], [-L, -T]);
        fold(shade(0, 0, 0, -T, "#7fb0ee", "#a5cdfb"), -4, [L, -T], [0, -6], [-L, -T]);
        fold(shade(0, T, 0, 50, "#b9dafe", "#83b4f1"), 8, [L, T], [0, 48], [-L, T]);
        // wax seal, pressed with a heart
        x.shadowColor = "rgba(8,20,60,.7)";
        x.shadowBlur = 16;
        x.shadowOffsetY = 6;
        x.beginPath();
        for (let i = 0; i <= 60; i++) { const a = (i / 60) * Math.PI * 2, r = 47 + 3 * Math.sin(a * 5 + 1) + 2 * Math.sin(a * 8); x.lineTo(Math.cos(a) * r, 40 + Math.sin(a) * r); }
        x.fillStyle = shade(-40, 0, 40, 85, "#d8364f", "#7d1023");
        x.fill();
        x.shadowColor = "transparent";
        x.beginPath();
        x.arc(0, 40, 35, 0, Math.PI * 2);
        x.strokeStyle = "rgba(80,5,20,.8)";
        x.lineWidth = 5;
        x.stroke();
        x.beginPath();
        x.moveTo(0, 60);
        x.bezierCurveTo(-34, 36, -18, 14, 0, 31);
        x.bezierCurveTo(18, 14, 34, 36, 0, 60);
        x.fillStyle = "#ffb3bd";
        x.fill();
      });
      x.restore();
    };
    document.body.innerHTML = '<canvas id="c" style="position:fixed;inset:0;width:1200px;height:630px;background:#000"></canvas>';
    AsciiBloom.create(document.getElementById("c"), {
      // in the middle, small enough for apps that crop the card to a square
      bouquet: name === "envelope" ? { width: 1200, height: 630, seed: 5, cellScale: 1.25, growFrom: { x: 0.5, y: 0.5 }, build: () => ({}), draw: envelope } : Compose.bouquet({ f: { rose: 6, peony: 3, daisy: 3, "babys-breath": 3 }, w: "blush", r: "silk", g: { teddy: "l", perfume: "1" } }),
      speed: 0.01, startDelay: 0, padding: name === "envelope" ? 0 : 16, twinkle: false,
    });
  }, name);
  await new Promise((r) => setTimeout(r, 2500));
  await page.screenshot({ path: new URL(`../../og-${name}.png`, import.meta.url).pathname });
  console.log(`wrote og-${name}.png`);
}
await browser.close();
await dev.close();
