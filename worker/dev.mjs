// Local dev: the site + the payment Worker on one port, with an in-memory
// order store, a throwaway signing key and demo payments.
// Usage: npm run dev   (PORT=8787 by default)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import worker from "./src/index.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon",
  ".jpg": "image/jpeg", ".mp3": "audio/mpeg",
};

export function memoryKV() {
  const m = new Map();
  return {
    async get(k) { return m.has(k) ? m.get(k) : null; },
    async put(k, v) { m.set(k, String(v)); },
  };
}

export async function startDev({ port = 8787, quiet = false, freeLinks } = {}) {
  if (freeLinks == null) freeLinks = /freeLinks:\s*true/.test(fs.readFileSync(path.join(ROOT, "js/config.js"), "utf8"));
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const publicKey = Buffer.from(await crypto.subtle.exportKey("raw", pair.publicKey)).toString("base64url");
  const env = {
    ORDERS: memoryKV(),
    PRIVATE_KEY: JSON.stringify(await crypto.subtle.exportKey("jwk", pair.privateKey)),
    MOCK_PAYMENTS: "1",
    ALLOWED_ORIGINS: "*",
    SITE_URL: "",
    FREE_LINKS: freeLinks ? "1" : "0",
  };
  const instagram = (fs.readFileSync(path.join(ROOT, "js/config.js"), "utf8").match(/instagram:\s*"([^"]*)"/) || [])[1] || "";
  const config = `window.FLORIST_CONFIG = ${JSON.stringify({ api: "/api", publicKey, freeLinks, instagram })};\n`;

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host}`);
      // /api/* is the payment & link service; /<6-char code> is a short link
      if (url.pathname.startsWith("/api/") || /^\/[a-hjkmnp-z2-9]{6}$/.test(url.pathname)) {
        const chunks = [];
        for await (const c of req) chunks.push(c);
        const body = ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks);
        const r = await worker.fetch(new Request(url, { method: req.method, headers: req.headers, body }), env);
        res.writeHead(r.status, Object.fromEntries(r.headers));
        res.end(Buffer.from(await r.arrayBuffer()));
        return;
      }
      if (url.pathname === "/js/config.js") {
        res.writeHead(200, { "content-type": TYPES[".js"], "cache-control": "no-store" });
        res.end(config);
        return;
      }
      let rel = decodeURIComponent(url.pathname);
      if (rel.endsWith("/")) rel += "index.html";
      const file = path.join(ROOT, rel);
      if (!file.startsWith(ROOT) || rel.split("/").some((p) => p.startsWith(".") && p.length > 1) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
        // like GitHub Pages: missing paths get the site's 404 page
        res.writeHead(404, { "content-type": TYPES[".html"] });
        res.end(fs.readFileSync(path.join(ROOT, "404.html")));
        return;
      }
      const type = TYPES[path.extname(file)] || "application/octet-stream", size = fs.statSync(file).size;
      // byte ranges, like GitHub Pages, so audio can start partway through
      const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
      if (m && (m[1] || m[2])) {
        const start = m[1] ? +m[1] : Math.max(0, size - +m[2]), end = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
        if (start >= size || start > end) {
          res.writeHead(416, { "content-range": `bytes */${size}` });
          res.end();
          return;
        }
        res.writeHead(206, { "content-type": type, "cache-control": "no-store", "accept-ranges": "bytes", "content-range": `bytes ${start}-${end}/${size}`, "content-length": end - start + 1 });
        fs.createReadStream(file, { start, end }).pipe(res);
        return;
      }
      res.writeHead(200, { "content-type": type, "cache-control": "no-store", "accept-ranges": "bytes", "content-length": size });
      fs.createReadStream(file).pipe(res);
    } catch (e) {
      res.writeHead(500, { "content-type": "text/plain" });
      res.end(String(e));
    }
  });
  await new Promise((r) => server.listen(port, "127.0.0.1", r));
  const base = `http://localhost:${server.address().port}/`;
  env.SITE_URL = base;
  env.PUBLIC_URL = base.replace(/\/$/, "");
  if (!quiet) console.log(`ascii florist dev: ${base}  (${freeLinks ? "free links: testing mode" : "demo payments, no money is taken"})`);
  return { base, env, publicKey, close: () => new Promise((r) => server.close(r)) };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await startDev({ port: Number(process.env.PORT) || 8787 });
}
