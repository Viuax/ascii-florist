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
  const payload = S.encode({ c: { f: { rose: 3 }, w: "linen" }, to: "Mom", m: "hi", total: 1 });
  const created = await call("POST", "/orders", { payload });
  assert.equal(created.status, 201);
  assert.equal(created.data.amount, 3 * 6000 + 12000 + 3000, "server prices it");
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
