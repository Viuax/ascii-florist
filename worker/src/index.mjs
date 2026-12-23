/*
 * ascii florist payment Worker (Cloudflare Workers).
 *
 *   POST /orders                 {payload}  -> {id, amount, lines, payUrl}
 *   GET  /orders/:id                        -> {id, amount, lines, status, payload, sig?}
 *   POST /orders/:id/demo-pay               (only when MOCK_PAYMENTS = "1")
 *   POST /webhooks/byl                      byl.mn tells us an invoice was paid
 *   POST /links          {payload}  -> {code, url}   (only when FREE_LINKS = "1")
 *   GET  /links/:code                       -> {payload, sig}
 *   GET  /:code                             preview card page, redirects to the bouquet
 *
 * The Worker never trusts the browser's total: it re-reads the item with the
 * shared catalog (js/shop-data.js), prices it, and signs exactly the payload
 * it stored once payment is confirmed.
 *
 * env: ORDERS (KV), PRIVATE_KEY (ECDSA P-256 private JWK, JSON), SITE_URL,
 *      ALLOWED_ORIGINS (comma list or "*"), MOCK_PAYMENTS ("1" = demo payments),
 *      FREE_LINKS ("1" = anyone can make links, testing mode), PUBLIC_URL (short link base)
 */
import "../../js/share.js";
import "../../js/shop-data.js";
import * as byl from "./byl.mjs";

const S = globalThis.FlowerShare;
const D = globalThis.ShopData;
const PENDING_TTL = 60 * 60 * 24 * 2;
const PAID_TTL = 60 * 60 * 24 * 90;

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const b64url = (bytes) => {
  let bin = "";
  new Uint8Array(bytes).forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const newId = () => b64url(crypto.getRandomValues(new Uint8Array(16)));

// Short link codes: 6 characters, no look-alikes (no i, l, o, 0, 1).
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const CODE_RE = /^[a-hjkmnp-z2-9]{6}$/;
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (v) => ALPHABET[v % ALPHABET.length]).join("");

async function createLink(env, payload, sig) {
  for (let i = 0; i < 5; i++) {
    const code = newCode();
    if (await env.ORDERS.get("link:" + code)) continue; // never overwrite
    await env.ORDERS.put("link:" + code, JSON.stringify({ payload, sig, created: Date.now() }));
    return code;
  }
  throw new HttpError(503, "could not make a link, try again");
}
const getLink = async (env, code) => {
  if (!CODE_RE.test(code)) return null;
  const raw = await env.ORDERS.get("link:" + code);
  return raw ? JSON.parse(raw) : null;
};

const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function cardPage(env, code, link) {
  const site = env.SITE_URL || "/";
  const note = link ? S.clampNote(S.decode(link.payload) || {}) : null;
  const title = !link ? "this link doesn't exist" : note.to ? "flowers for " + note.to : "someone sent you flowers";
  const dest = link ? new URL("bloom.html?k=" + code, site).toString() : site;
  const img = new URL("og-envelope.png", site).toString();
  const head = link
    ? `<meta http-equiv="refresh" content="0; url=${esc(dest)}">`
    : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="tap to open · ascii florist">
<meta property="og:image" content="${esc(img)}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:type" content="website">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#000000">
${head}
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#000;color:#f1efe7;font:14px/1.6 Menlo,monospace;text-align:center}a{color:#f3a3c4}</style>
</head><body><p>${link ? `<a href="${esc(dest)}">[ open your flowers → ]</a>` : `this link doesn't exist, or it has expired.<br><a href="${esc(site)}">[ make your own → ]</a>`}</p>
${link ? `<script>location.replace(${JSON.stringify(dest)})</script>` : ""}</body></html>`;
}

function cors(request, env) {
  const origin = request.headers.get("origin");
  const allowed = String(env.ALLOWED_ORIGINS || "*").split(",").map((s) => s.trim());
  const allow = allowed.includes("*") ? "*" : allowed.includes(origin) ? origin : "";
  return allow
    ? { "access-control-allow-origin": allow, "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "content-type", vary: "origin" }
    : {};
}

let keyCache = null;
async function signingKey(env) {
  if (!env.PRIVATE_KEY) throw new HttpError(500, "signing key missing");
  if (!keyCache || keyCache.src !== env.PRIVATE_KEY) {
    const jwk = JSON.parse(env.PRIVATE_KEY);
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
    keyCache = { src: env.PRIVATE_KEY, key };
  }
  return keyCache.key;
}

async function sign(payload, env) {
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await signingKey(env), new TextEncoder().encode(payload));
  return b64url(sig);
}

const getOrder = async (env, id) => {
  if (!/^[A-Za-z0-9_-]{16,32}$/.test(id)) return null;
  const raw = await env.ORDERS.get("order:" + id);
  return raw ? JSON.parse(raw) : null;
};
const putOrder = (env, o, ttl) => env.ORDERS.put("order:" + o.id, JSON.stringify(o), { expirationTtl: ttl });

async function markPaid(env, order, ref) {
  if (order.status === "paid") return order;
  order.sig = await sign(order.payload, env);
  order.code = await createLink(env, order.payload, order.sig);
  order.status = "paid";
  order.paidAt = Date.now();
  if (ref) order.ref = ref;
  await putOrder(env, order, PAID_TTL);
  return order;
}

const view = (o, pub) => {
  const out = { id: o.id, amount: o.amount, lines: o.lines, status: o.status, payload: o.payload };
  if (o.status === "paid") Object.assign(out, { sig: o.sig, code: o.code, url: pub + "/" + o.code });
  else out.payUrl = o.payUrl;
  return out;
};

function readPayload(body) {
  const payload = body && typeof body.payload === "string" && body.payload.length <= 4000 ? body.payload : "";
  const q = D.quote(S.decode(payload), S.clampNote);
  if (!q) throw new HttpError(400, "nothing to buy");
  return q;
}
async function readJson(request) {
  try {
    return await request.json();
  } catch (e) {
    throw new HttpError(400, "invalid json");
  }
}

async function route(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api(?=\/)/, "").replace(/\/+$/, "");
  const m = path.match(/^\/orders\/([^/]+)(\/demo-pay)?$/);
  const pub = String(env.PUBLIC_URL || url.origin).replace(/\/+$/, "");

  // the short link itself: a preview card page that redirects to the bouquet
  const card = url.pathname.match(/^\/([a-hjkmnp-z2-9]{6})$/);
  if (card && request.method === "GET") {
    const link = await getLink(env, card[1]);
    return new Response(cardPage(env, card[1], link), {
      status: link ? 200 : 404,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" },
    });
  }

  if (request.method === "POST" && path === "/links") {
    if (env.FREE_LINKS !== "1") throw new HttpError(404, "not found");
    const q = readPayload(await readJson(request));
    const code = await createLink(env, S.encode(q.item), "");
    return [201, { code, url: pub + "/" + code }];
  }

  const lm = path.match(/^\/links\/([^/]+)$/);
  if (lm && request.method === "GET") {
    const link = await getLink(env, lm[1]);
    if (!link) throw new HttpError(404, "no such link");
    return [200, { payload: link.payload, sig: link.sig }];
  }

  if (request.method === "POST" && path === "/orders") {
    const q = readPayload(await readJson(request));
    const order = { id: newId(), payload: S.encode(q.item), amount: q.total, lines: q.lines, status: "pending", created: Date.now() };
    order.payUrl = env.MOCK_PAYMENTS === "1"
      ? new URL("pay-demo.html?order=" + order.id, env.SITE_URL).toString()
      : await byl.createInvoice(order, env);
    await putOrder(env, order, PENDING_TTL);
    return [201, { id: order.id, amount: order.amount, lines: order.lines, payUrl: order.payUrl }];
  }

  if (m && request.method === "GET" && !m[2]) {
    const o = await getOrder(env, m[1]);
    if (!o) throw new HttpError(404, "no such order");
    return [200, view(o, pub)];
  }

  if (m && request.method === "POST" && m[2]) {
    if (env.MOCK_PAYMENTS !== "1") throw new HttpError(404, "not found");
    const o = await getOrder(env, m[1]);
    if (!o) throw new HttpError(404, "no such order");
    return [200, view(await markPaid(env, o, "demo"), pub)];
  }

  if (request.method === "POST" && path === "/webhooks/byl") {
    const ev = await byl.parseWebhook(request, env); // -> {orderId, amount, ref}
    const o = await getOrder(env, ev.orderId);
    if (!o) throw new HttpError(404, "no such order");
    if (Number(ev.amount) !== o.amount) throw new HttpError(409, "amount mismatch");
    await markPaid(env, o, ev.ref);
    return [200, { ok: true }];
  }

  throw new HttpError(404, "not found");
}

export default {
  async fetch(request, env) {
    const headers = cors(request, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    let status, data;
    try {
      const out = await route(request, env);
      if (out instanceof Response) return out;
      [status, data] = out;
    } catch (e) {
      status = e.status || 500;
      data = { error: e.status ? e.message : "server error" };
      if (!e.status) console.error(e);
    }
    return new Response(JSON.stringify(data), { status, headers: Object.assign({ "content-type": "application/json" }, headers) });
  },
};
