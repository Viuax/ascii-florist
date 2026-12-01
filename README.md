# ascii florist

Send a bouquet made of ASCII characters, with a note in an envelope. Pick a ready-made bouquet or build your own in the shop (20 flowers, wraps, ribbons, gifts). Previewing is free; the link is paid.

- `npm run dev`: the whole site plus the payment API at http://localhost:8787 (demo payments, no money taken)
- `npm test`: unit tests
- `npm run smoke`: browser smoke tests (needs Google Chrome; starts its own dev server)
- `npm run keygen`: make the link-signing key pair

## Payments

Paid links are signed by a small Cloudflare Worker (`worker/`); the recipient page checks the signature and shows unpaid links as a "preview". To go live:

1. `npm run keygen`; put the public key in `js/config.js`, and the private key in the Worker: `cd worker && npx wrangler secret put PRIVATE_KEY`.
2. `npx wrangler kv namespace create ORDERS`; paste its id into `worker/wrangler.toml`.
3. `npx wrangler deploy`; put the Worker URL in `js/config.js` as `api`.
4. byl.mn: fill in `worker/src/byl.mjs`, then set `MOCK_PAYMENTS = "0"` in `wrangler.toml`.

Prices live in `js/shop-data.js`.
