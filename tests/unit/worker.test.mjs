import test from "node:test";
import assert from "node:assert/strict";
import "./load.mjs";
import worker from "../../worker/src/index.mjs";
import { memoryKV } from "../../worker/dev.mjs";

const S = globalThis.FlowerShare;

async function setup(mock = "1") {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const env = {
    ORDERS: memoryKV(), MOCK_PAYMENTS: mock, ALLOWED_ORIGINS: "https://site.test", SITE_URL: "https://site.test/f/",
    PRIVATE_KEY: JSON.stringify(await crypto.subtle.exportKey("jwk", pair.privateKey)),
  };
  const pub = Buffer.from(await crypto.subtle.exportKey("raw", pair.publicKey)).toString("base64url");
  const call = async (method, path, body) => {
    const r = await worker.fetch(new Request("https://api.test" + path, {
      method, headers: { "content-type": "application/json", origin: "https://site.test" }, body: body ? JSON.stringify(body) : undefined,
    }), env);
    return { status: r.status, headers: r.headers, data: r.status === 204 ? null : await r.json() };
  };
  return { env, pub, call };
}

test("order_pay_sign_verify", async () => {
  const { pub, call } = await setup();
  const payload = S.encode({ c: { f: { rose: 3 }, w: "lilac" }, to: "Mom", m: "hi", total: 1 });
  const created = await call("POST", "/orders", { payload });
  assert.equal(created.status, 201);
  assert.equal(created.data.amount, 3 * 6000 + 8000 + 5000, "server prices it");
  assert.equal(created.data.payUrl, "https://site.test/f/pay-demo.html?order=" + created.data.id);
  assert.equal(created.headers.get("access-control-allow-origin"), "https://site.test");

  const pending = await call("GET", "/api/orders/" + created.data.id);
  assert.equal(pending.data.status, "pending");
  assert.equal(pending.data.sig, undefined);

  const paid = await call("POST", "/orders/" + created.data.id + "/demo-pay");
  assert.equal(paid.data.status, "paid");
  const got = await call("GET", "/orders/" + created.data.id);
  assert.ok(got.data.sig);
  assert.equal(S.decode(got.data.payload).total, undefined, "stored payload is normalized");
  assert.ok(await S.verify(got.data.payload, got.data.sig, pub), "signature verifies");
  assert.ok(!(await S.verify(got.data.payload.slice(0, -2) + "AA", got.data.sig, pub)), "tampered payload fails");
  assert.ok(!(await S.verify(got.data.payload, got.data.sig, "")), "no key fails closed");
});

test("demo_pay_off_in_production", async () => {
  const { call } = await setup("0");
  const created = await call("POST", "/orders", { payload: S.encode({ b: "tulips" }) });
  assert.equal(created.status, 501, "byl.mn not set up yet");
});

test("demo_pay_blocked_when_mock_off", async () => {
  const { env, call } = await setup();
  const created = await call("POST", "/orders", { payload: S.encode({ b: "tulips" }) });
  env.MOCK_PAYMENTS = "0";
  const r = await call("POST", "/orders/" + created.data.id + "/demo-pay");
  assert.equal(r.status, 404);
});

test("bad_requests", async () => {
  const { call } = await setup();
  assert.equal((await call("POST", "/orders", { payload: S.encode({ c: { f: {} } }) })).status, 400);
  assert.equal((await call("POST", "/orders", { payload: "%%%" })).status, 400);
  assert.equal((await call("POST", "/orders", {})).status, 400);
  assert.equal((await call("GET", "/orders/nope")).status, 404);
  assert.equal((await call("GET", "/orders/AAAAAAAAAAAAAAAAAAAAAA")).status, 404);
  assert.equal((await call("POST", "/webhooks/byl", {})).status, 501);
  assert.equal((await call("OPTIONS", "/orders")).status, 204);
});

// ---------- short links ----------
const CODE = /^[a-hjkmnp-z2-9]{6}$/;
async function freeEnv(extra) {
  const ctx = await setup();
  Object.assign(ctx.env, { FREE_LINKS: "1", PUBLIC_URL: "https://go.test" }, extra);
  return ctx;
}
async function page(env, path) {
  const r = await worker.fetch(new Request("https://go.test" + path), env);
  return { status: r.status, type: r.headers.get("content-type") || "", body: await r.text() };
}

test("free_link_roundtrip", async () => {
  const { call } = await freeEnv();
  const made = await call("POST", "/links", { payload: S.encode({ c: { f: { rose: 2 } }, to: "Ana", junk: 1 }) });
  assert.equal(made.status, 201);
  assert.match(made.data.code, CODE);
  assert.equal(made.data.url, "https://go.test/" + made.data.code);
  const got = await call("GET", "/links/" + made.data.code);
  assert.equal(got.status, 200);
  assert.equal(got.data.sig, "");
  assert.deepEqual(S.decode(got.data.payload), { c: { f: { rose: 2 }, w: "blush", r: "silk", s: "round", g: {} }, to: "Ana" });
});

test("free_links_off", async () => {
  const { call } = await setup();
  assert.equal((await call("POST", "/links", { payload: S.encode({ b: "tulips" }) })).status, 404);
});

test("free_link_rejects_bad_items", async () => {
  const { call } = await freeEnv();
  assert.equal((await call("POST", "/links", { payload: S.encode({ c: { f: {} } }) })).status, 400);
  assert.equal((await call("POST", "/links", { payload: "x".repeat(4001) })).status, 400);
});

test("paid_order_gets_code", async () => {
  const { pub, call } = await setup();
  const o = await call("POST", "/orders", { payload: S.encode({ b: "tulips", m: "hi" }) });
  await call("POST", "/orders/" + o.data.id + "/demo-pay");
  const got = await call("GET", "/orders/" + o.data.id);
  assert.match(got.data.code, CODE);
  assert.ok(got.data.url.endsWith("/" + got.data.code));
  const link = await call("GET", "/links/" + got.data.code);
  assert.equal(link.data.payload, got.data.payload);
  assert.ok(await S.verify(link.data.payload, link.data.sig, pub));
});

test("preview_page", async () => {
  const { env, call } = await freeEnv();
  const { data } = await call("POST", "/links", { payload: S.encode({ c: { f: { rose: 2 } }, to: "Ana" }) });
  const p = await page(env, "/" + data.code);
  assert.equal(p.status, 200);
  assert.ok(p.type.includes("text/html"));
  assert.ok(p.body.includes('og:title" content="flowers for Ana'), p.body);
  assert.ok(p.body.includes('http-equiv="refresh"'));
  assert.ok(p.body.includes("https://site.test/f/bloom.html?k=" + data.code));
  assert.ok(p.body.includes("https://site.test/f/og-bouquet.png"));
  const anon = await call("POST", "/links", { payload: S.encode({ c: { f: { rose: 1 } } }) });
  assert.ok((await page(env, "/" + anon.data.code)).body.includes('content="someone sent you flowers'));
  const evil = await call("POST", "/links", { payload: S.encode({ c: { f: { rose: 1 } }, to: '<b>"x' }) });
  const e = (await page(env, "/" + evil.data.code)).body;
  assert.ok(e.includes("&lt;b&gt;&quot;x") && !e.includes('<b>"x'), "escaped");
});

test("unknown_code", async () => {
  const { env, call } = await freeEnv();
  assert.equal((await call("GET", "/links/zzzzzz")).status, 404);
  const p = await page(env, "/zzzzzz");
  assert.equal(p.status, 404);
  assert.ok(p.body.includes("doesn't exist"));
});

test("no_overwrite", async () => {
  const { env, call } = await freeEnv();
  const first = await call("POST", "/links", { payload: S.encode({ c: { f: { rose: 1 } }, m: "first" }) });
  const real = crypto.getRandomValues.bind(crypto);
  const taken = first.data.code;
  let n = 0;
  // first attempt reproduces the taken code, later attempts are random
  crypto.getRandomValues = (arr) => {
    if (n++ === 0) {
      const A = "abcdefghjkmnpqrstuvwxyz23456789";
      for (let i = 0; i < arr.length; i++) arr[i] = i < 6 ? A.indexOf(taken[i]) : 0;
      return arr;
    }
    return real(arr);
  };
  try {
    const second = await call("POST", "/links", { payload: S.encode({ c: { f: { rose: 1 } }, m: "second" }) });
    assert.notEqual(second.data.code, taken);
  } finally {
    crypto.getRandomValues = real;
  }
  const again = await call("GET", "/links/" + taken);
  assert.equal(S.decode(again.data.payload).m, "first");
  void env;
});
