# Flower Shop (Build a bouquet) + Paid Links — Design

Date: 2026-12-01

## Intent

Fill the "Build a bouquet" side of the landing page with a full shop: anyone composes their own ASCII bouquet from 20 flowers, wrapping, ribbons and gifts, previews exactly what the recipient will see, and pays (byl.mn, Mongolian payment merchant, wired in later by the owner) to get the shareable link. Ready-made bouquets become paid too.

Why: turn ascii florist into something people pay for, while keeping building and previewing free and enjoyable.

## Decided by the owner

- Building and previewing (including the full recipient view: animation, envelope, letter) are free.
- Getting the link ("copy link" / export) requires payment through byl.mn. The owner sets up the byl.mn account later; until then a stand-in payment step is used.
- **Real gate (option 2):** a small cloud function (Cloudflare Worker) is told about the payment and signs the link. The recipient page only treats signed links as sent; unsigned ones show a "preview" watermark.
- **Both** ready-made and custom bouquets are paid.
- The playback (catalog, wraps, ribbons, gifts, 40-stem cap, stand-in payment) was approved with "keep building".

## Goals

- 20 flowers in 4 categories, each with a live ASCII portrait, name, one-line description, per-stem price (₮).
- 8 wrapping papers, 6 ribbons, 3 arrangement shapes, mix and match.
- Gifts: greeting card (the existing envelope note), chocolates (2 sizes), teddy bear (2 sizes), gift bag, toppers (butterfly, pearl pins), occasion banner pick.
- Builder: quantities, live ASCII preview of the whole arrangement including gifts, a summary where any item can be removed, running total.
- "See it as they will": the real recipient page, watermarked "preview".
- Checkout → payment → signed link (copy / share / open).
- ASCII look throughout; works on desktop and phones (Instagram in-app browser).

## Non-goals

- Accounts, order history UI, physical delivery, inventory.
- The real byl.mn integration (owner sets it up later; the seam is ready).

## Anti-goals

- A paywall that is decoration: an unpaid link must not look sent.
- Stock photos, emoji UI, or anything that breaks the ASCII look.
- Losing a half-built bouquet on refresh.

## Approaches (payment gate)

1. Honor-system paywall on the static site. Free to host, works today, trivially bypassed.
2. **Signed links via a small Worker (chosen by the owner).** byl.mn notifies the Worker; it signs the link (ECDSA P-256). The static recipient page verifies the signature with a public key. Unsigned → watermark.
3. Server + database storing every bouquet with short links. Most control, but more to run, and not needed for the gate.

## Design

**Prices, catalog, rules:** `js/shop-data.js`, shared by the site and the Worker so the Worker recomputes the amount (the browser's total is never trusted). Prices in ₮ are placeholders for the owner to tune.

**Item payload:** base64url JSON `{b: readyId}` or `{c: spec}`, plus note fields `to, m, from, env`. Spec: `{f: {flowerId: qty}, w: wrapId, r: ribbonId, s: shapeId, g: {giftId: variant}}`.

**Links:** `bloom.html#<payload>.<sig>` (signed) and `bloom.html#<payload>` (preview). Legacy `bloom.html?b=<id>#<note>` still renders, as a preview.

**Signature:** the Worker signs the exact payload string it normalized and stored. The site verifies with WebCrypto (`ECDSA`, `P-256`, `SHA-256`). Public key and API base live in `js/config.js`.

**Worker API** (`worker/`): `POST /orders` (normalize, price, store, return pay URL), `GET /orders/:id` (status; signed payload once paid), `POST /orders/:id/demo-pay` (only with `MOCK_PAYMENTS=1`), `POST /webhooks/byl` (stub until byl.mn is set up). Orders in Workers KV, ids are random 128-bit.

**Pages:** `shop.html` (builder), `checkout.html` (review, pay, then the link), `pay-demo.html` (stand-in payment), `send.html` (ready-made: "get the link" → checkout), `bloom.html` (custom or ready-made, verification, watermark), landing links Build a bouquet → shop.

**Composer:** `js/compose.js` turns a spec into a bouquet the engine can draw: heads packed in a dome sized to the stem count (relaxed so they don't overlap), fillers as sprays, leaves, stems to a binding point, wrap with texture, ribbon, gifts beside or on the bouquet, envelope anchor.

**Local dev:** `npm run dev` serves the site and the Worker's API on one port with an in-memory store, a throwaway key pair and demo payments, so the whole journey works end to end.

## Calls made by the builder (owner can override)

- Flowers: Romantic: rose, peony, ranunculus, carnation, tulip. Garden: sunflower, daisy, gerbera, dahlia, hydrangea, lavender. Elegant: lily, orchid, calla lily, iris, spider lily, anemone, lily of the valley (added on request: 21 flowers). Fillers: baby's breath, eucalyptus, chrysanthemum.
- 40 stems max, 24 of one flower max; at least one flower to check out.
- The note (card) is free; the signature covers the note too, so a paid link can't be re-used with a different message.
- Draft saved in the browser (localStorage) so a refresh keeps it.
- Unsigned links show a small fixed label "preview · not sent yet" with a link to the shop.
- With no public key configured, every link is treated as a preview (fails closed).

## Left to the owner

- byl.mn merchant setup and its API/webhook details (fill `worker/src/byl.js`).
- Cloudflare account, `wrangler deploy`, KV namespace, `PRIVATE_KEY` secret (run `npm run keygen`).
- Final prices.
