# Short Links Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace `bloom.html#<payload>` links (broken by Instagram's hashtag parsing) with short links `https://<worker host>/<code>` that show a preview card and open the bouquet.

**Architecture:** The existing Cloudflare Worker stores items under 6-character codes in KV and serves a small Open Graph page per code that redirects to `bloom.html?k=<code>`. The site resolves `?k=` through the API. Until an API is configured, links use `?d=<payload>` instead of `#`.

**Tech Stack:** Plain JS (browser IIFEs and Worker ES module), Node test runner, puppeteer-core smoke tests, Cloudflare Workers and KV.

**Spec:** `docs/superpowers/specs/2026-12-02-short-links-design.md`

## Global Constraints

- No `#` in any link the site hands out.
- Code: 6 characters from `abcdefghjkmnpqrstuvwxyz23456789` (31 characters).
- KV key `link:<code>` → `{payload, sig, created}`, no expiry.
- `POST /links` is only allowed when `FREE_LINKS = "1"`. The payload is capped at 4000 characters and must pass `ShopData.quote`.
- Preview title: `flowers for {to}`, or `someone sent you flowers` when there's no `to`. Description: `tap to open · ascii florist`.
- Old `bloom.html#…` and `bloom.html?b=…#…` links keep rendering.
- Static site, no new dependencies.

## Review Focus

- **Unknown or expired code** (`/zzzzzz`, `bloom.html?k=zzzzzz`): show a friendly "this link doesn't exist" message, not the default white lilies.
- **API unreachable while opening `?k=`:** a clear message with "try again", not a blank page.
- **A name with HTML in it** (`<script>`, quotes) in the preview title: escaped in the OG page.
- **Code collision on create:** retry with a new code. Never overwrite an existing link.
- **Instagram's in-app browser** opening the short link: the redirect works without JS (meta refresh).

---

### Task 1: Worker short links

**Files:**
- Modify: `worker/src/index.mjs`, `worker/wrangler.toml` (vars `FREE_LINKS`, `PUBLIC_URL`)
- Test: `tests/unit/worker.test.mjs`

**Interfaces:**
- Produces:
  - `POST /links {payload}` → 201 `{code, url}`. Returns 404 when `FREE_LINKS !== "1"` and 400 for an invalid item.
  - `GET /links/:code` → `{payload, sig}`, or 404.
  - `GET /orders/:id` adds `code` and `url` once the order is paid.
  - `GET /:code` → `text/html` OG page that redirects to `${SITE_URL}bloom.html?k=${code}`.
  - `url` = `${PUBLIC_URL or request origin}/${code}`.

- [ ] **Step 1: Failing tests** in `worker.test.mjs`:
  - `free_link_roundtrip`: POST `/links` with `FREE_LINKS: "1"` → 201, and `code` matches `/^[a-hjkmnp-z2-9]{6}$/`. GET `/links/<code>` returns the normalized payload with `sig: ""`.
  - `free_links_off`: with `FREE_LINKS` unset → POST `/links` returns 404.
  - `paid_order_gets_code`: demo-pay an order. GET `/orders/:id` has `code`, and GET `/links/<code>` returns `{payload, sig}` with a sig that verifies.
  - `preview_page`: GET `/<code>` → `content-type` contains `text/html`. The body contains `og:title" content="flowers for Ana`, `http-equiv="refresh"`, and `bloom.html?k=<code>`. With `to: '<b>"x'` the body contains `&lt;b&gt;&quot;x` and not `<b>"x`.
  - `unknown_code`: GET `/links/zzzzzz` → 404. GET `/zzzzzz` → 404 HTML containing `doesn't exist`.
  - `no_overwrite`: stub `crypto.getRandomValues` so the first code collides. The second attempt gets a different code, and the first link is unchanged.
- [ ] **Step 2:** `npm test` fails on the new tests.
- [ ] **Step 3: Implement** `newCode()` and `async createLink(env, payload, sig) -> code` (up to 5 tries, checks `get` first) in `index.mjs`. Add the routes above. Call `createLink` in `markPaid`. Add `og(code, item, env) -> string` HTML with `og:title`, `og:description`, `og:image` = `${SITE_URL}og-bouquet.png`, `twitter:card` = `summary_large_image`, meta refresh 0, and a `location.replace` script. Use an `esc()` helper for HTML.
- [ ] **Step 4:** `npm test` passes.
- [ ] **Step 5: Commit** `feat: short links in the worker`.

### Task 2: Site reads short and stopgap links

**Files:**
- Modify: `js/share.js`, `bloom.html`
- Test: `tests/unit/shop.test.mjs`, `tests/visual/cases.mjs`

**Interfaces:**
- Consumes: `GET /links/:code` (Task 1).
- Produces:
  - `FlowerShare.itemLink(payload, sig, baseHref)` → `…/bloom.html?d=<payload>[.<sig>]` (no `#`).
  - `FlowerShare.parseLink(hash, search)` also reads `?d=`. It returns `{code}` when only `?k=` is present.
  - `bloom.html` resolves `{code}` via `${api}/links/${code}`.

- [ ] **Step 1: Failing tests:**
  - `parse_item_link` updated: `itemLink("P","Q", base)` → `…/bloom.html?d=P.Q`. `parseLink("", "?d=<payload>.<sig>")` returns `item`/`sig`. `parseLink("", "?k=abc234")` returns `{code: "abc234"}`. The legacy `#` cases still pass.
  - Smoke `bloom-short`: create a free link through the dev API, then open `bloom.html?k=<code>`. Expect `__bouquetId === "custom"` and `#envelope` present.
  - Smoke `bloom-missing`: `bloom.html?k=zzzzzz` → `#missing` visible with text `doesn't exist`, and no `__bouquetId`.
- [ ] **Step 2:** run them and see them fail.
- [ ] **Step 3: Implement.** `bloom.html` becomes async: when `link.code` is set, fetch it first, then build the bouquet. On a 404, show `#missing` ("this link doesn't exist, or it has expired" plus `[ make your own → ]`). On a network error, show "couldn't load your flowers" with `[ try again ]`.
- [ ] **Step 4:** `npm test` and `npm run smoke` pass.
- [ ] **Step 5: Commit** `feat: open short links and ?d= links`.

### Task 3: Checkout and shop hand out short links

**Files:**
- Modify: `js/checkout.js`, `js/shop.js`, `send.html`, `worker/dev.mjs` (env `FREE_LINKS` follows `freeLinks`, and `PUBLIC_URL` = base), `tests/visual/cases.mjs`

**Interfaces:**
- Consumes: `POST /links`, the `GET /orders/:id` `url` (Task 1), `itemLink` (Task 2).

- [ ] **Step 1: Failing tests:** smoke `free-links` now runs against the dev API in free mode. The link shown matches `/^http:\/\/localhost:\d+\/[a-hjkmnp-z2-9]{6}$/`. Opening it lands on `bloom.html?k=` with the envelope. `checkout-flow` (paid) shows the order's short `url`.
- [ ] **Step 2:** run and see them fail.
- [ ] **Step 3: Implement.**
  - Free mode with `api` set: `POST /links` and show `url`.
  - Free mode without `api`: show `itemLink(payload, "")`.
  - Paid mode: show the order's `url`.
  - Previews ("see it as they will") use `itemLink`.
  - The dev server serves `GET /:code` through the worker for 6-character paths with no extension.
- [ ] **Step 4:** `npm run smoke` passes.
- [ ] **Step 5: Commit** `feat: checkout hands out short links`.

### Task 4: Preview image, setup and deploy guide

**Files:**
- Create: `og-bouquet.png` (1200×630, black, the blush fan bouquet with a teddy, rendered by `tests/visual/og.mjs`)
- Modify: `README.md` (step-by-step Cloudflare setup for short links), `js/config.js` comment

- [ ] **Step 1:** Write `tests/visual/og.mjs`: render a bouquet at 1200×630 through the dev server and save `og-bouquet.png`. Run it and check that the PNG is 1200×630 and non-empty.
- [ ] **Step 2:** Add the README "Short links" section: account, `npx wrangler login`, `kv namespace create ORDERS`, set `PUBLIC_URL`, `FREE_LINKS`, `SITE_URL`, deploy, then put the Worker URL in `js/config.js`.
- [ ] **Step 3:** `npm test && npm run smoke` pass.
- [ ] **Step 4: Commit** `docs: short link setup; og preview image`.
