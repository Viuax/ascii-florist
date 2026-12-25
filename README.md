# ascii florist

Send a bouquet made of ASCII characters, with a note in an envelope. Pick a ready-made bouquet or build your own in the shop (27 flowers, wraps, ribbons, gifts). Previewing is free; the link is paid.

Live site: https://viuax.github.io/ascii-florist/

## Getting started

You need Node.js 21 or newer. The site has no build step, and `npm run dev` and `npm test` work without installing anything. Only the browser smoke tests need `npm install`.

- `npm run dev`: the whole site plus the payment API at http://localhost:8787 (demo payments, no money taken). Use another port with `PORT=3000 npm run dev`.
- `npm test`: unit tests
- `npm run smoke`: browser smoke tests (needs Google Chrome; starts its own dev server)
- `npm run keygen`: make the link-signing key pair

## Pages

| Page | What it is for |
| --- | --- |
| `index.html` | Home |
| `gallery.html` | Choose a ready-made bouquet |
| `shop.html` | Build your own bouquet |
| `send.html` | Send a ready-made bouquet with a note |
| `checkout.html` | Review the order, pay and get the link |
| `bloom.html` | What the recipient opens |
| `help.html` | How it works, terms and privacy |
| `pay-demo.html` | Stand-in payment page for demo payments |

## Where things are

- `js/ascii-engine.js`: turns a painted bouquet into animated characters
- `js/bouquets/`: the ready-made bouquets, one file each
- `js/catalog.js`: the order of the bouquets in the gallery
- `js/compose.js`: turns a shop order into a bouquet the engine can draw
- `js/flora*.js`: drawings of the flowers, wraps, ribbons and gifts
- `js/share.js`: packs the bouquet and note into a link
- `js/config.js`: site settings
- `worker/`: the payment and short link API
- `tests/`: unit tests and browser smoke tests

## Smoke test options

- `npm run smoke -- --only <name>`: run one case; the names are in `tests/visual/cases.mjs`
- `npm run smoke -- --shot`: also save a screenshot of each case
- `CHROME_PATH=<path>`: use a Chrome that is not in the default macOS location
- `SMOKE_BASE=<url/>`: test a deployed copy instead of a local server

## Short links (do this first)

Links people send look like `https://ascii-florist-pay.<you>.workers.dev/x7k2pq` and show a preview card in Instagram. Until this is set up, links still work but are long (`bloom.html?d=…`).

1. Make a free Cloudflare account at dash.cloudflare.com.
2. In this folder: `cd worker && npx wrangler login`
3. `npx wrangler kv namespace create ORDERS` and paste the printed id into `worker/wrangler.toml`.
4. `cd .. && npm run keygen`, then follow its two steps (the private key goes to `npx wrangler secret put PRIVATE_KEY`, the public key into `js/config.js`).
5. `cd worker && npx wrangler deploy`. It prints your Worker URL.
6. Put that URL in `worker/wrangler.toml` as `PUBLIC_URL`, run `npx wrangler deploy` again, and put the same URL in `js/config.js` as `api`.
7. Commit and push. Short links are live.

`FREE_LINKS = "1"` in `wrangler.toml` matches `freeLinks: true` in `js/config.js` (free testing mode). Turn both off when you start charging.

`og-envelope.png` (the preview card picture of gift links) and `og-bouquet.png` (of the shop's pages) are made by `node tests/visual/og.mjs`.

## Payments

Paid links are signed by a small Cloudflare Worker ([its routes and settings](worker/README.md)); the recipient page checks the signature and shows unpaid links as a "preview". To go live:

1. Set up the Worker by following [Short links](#short-links-do-this-first). Payments use the same Worker, keys and storage.
2. Fill in `worker/src/byl.mjs` with the byl.mn details.
3. In `worker/wrangler.toml`, set `MOCK_PAYMENTS = "0"` and `FREE_LINKS = "0"`.
4. In `js/config.js`, set `freeLinks: false`.
5. `cd worker && npx wrangler deploy`, then commit and push the site.

## Prices and limits

Prices, in tugrik (₮), live in `js/shop-data.js`. The site and the Worker share that file, so deploy the Worker again after changing a price.

- A bouquet holds up to 40 stems, and up to 24 of one flower.
- The note holds up to 150 characters. The "to" and "from" names hold up to 40 each.
