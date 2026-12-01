/*
 * ascii florist payment Worker (Cloudflare Workers).
 *
 *   POST /orders                 {payload}  -> {id, amount, lines, payUrl}
 *   GET  /orders/:id                        -> {id, amount, lines, status, payload, sig?}
 *   POST /orders/:id/demo-pay               (only when MOCK_PAYMENTS = "1")
 *   POST /webhooks/byl                      byl.mn tells us an invoice was paid
 *
 * The Worker never trusts the browser's total: it re-reads the item with the
 * shared catalog (js/shop-data.js), prices it, and signs exactly the payload
 * it stored once payment is confirmed.
 *
 * env: ORDERS (KV), PRIVATE_KEY (ECDSA P-256 private JWK, JSON), SITE_URL,
 *      ALLOWED_ORIGINS (comma list or "*"), MOCK_PAYMENTS ("1" = demo payments)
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
  order.status = "paid";
  order.paidAt = Date.now();
  if (ref) order.ref = ref;
  await putOrder(env, order, PAID_TTL);
  return order;
}

const view = (o) => {
  const out = { id: o.id, amount: o.amount, lines: o.lines, status: o.status, payload: o.payload };
  if (o.status === "paid") out.sig = o.sig;
  else out.payUrl = o.payUrl;
  return out;
};

async function route(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api(?=\/)/, "").replace(/\/+$/, "");
  const m = path.match(/^\/orders\/([^/]+)(\/demo-pay)?$/);

  if (request.method === "POST" && path === "/orders") {
    let body;
    try {
      body = await request.json();
    } catch (e) {
      throw new HttpError(400, "invalid json");
    }
    const payload = body && typeof body.payload === "string" && body.payload.length < 4000 ? body.payload : "";
    const q = D.quote(S.decode(payload), S.clampNote);
    if (!q) throw new HttpError(400, "nothing to buy");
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
    return [200, view(o)];
  }

  if (m && request.method === "POST" && m[2]) {
    if (env.MOCK_PAYMENTS !== "1") throw new HttpError(404, "not found");
    const o = await getOrder(env, m[1]);
    if (!o) throw new HttpError(404, "no such order");
    return [200, view(await markPaid(env, o, "demo"))];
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
      [status, data] = await route(request, env);
    } catch (e) {
      status = e.status || 500;
      data = { error: e.status ? e.message : "server error" };
      if (!e.status) console.error(e);
    }
    return new Response(JSON.stringify(data), { status, headers: Object.assign({ "content-type": "application/json" }, headers) });
  },
};
