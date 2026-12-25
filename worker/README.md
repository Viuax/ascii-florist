# Payment Worker

A Cloudflare Worker that prices orders, signs paid links and serves short links. Setup steps are in the [main README](../README.md#short-links-do-this-first).

## Routes

| Route | What it does |
| --- | --- |
| `POST /orders` | Prices a bouquet and creates an order |
| `GET /orders/:id` | Returns an order and its status |
| `POST /orders/:id/demo-pay` | Marks an order paid; only when `MOCK_PAYMENTS` is `"1"` |
| `POST /webhooks/byl` | Receives payment notices from byl.mn |
| `POST /links` | Makes a free short link; only when `FREE_LINKS` is `"1"` |
| `GET /links/:code` | Returns the bouquet behind a short link |
| `GET /:code` | Shows the preview card and redirects to the bouquet |

The Worker never trusts a total from the browser. It works out the price itself from `js/shop-data.js`.

Unpaid orders are kept for 2 days and paid orders for 90 days.

## Settings

These go in `wrangler.toml`, except the private key.

| Name | What it is |
| --- | --- |
| `ORDERS` | KV namespace that stores orders and links |
| `SITE_URL` | Address of the site |
| `ALLOWED_ORIGINS` | Sites allowed to call the API, separated by commas |
| `PUBLIC_URL` | Start of every short link |
| `MOCK_PAYMENTS` | `"1"` for demo payments, `"0"` for real ones |
| `FREE_LINKS` | `"1"` lets anyone make a link without paying |
| `PRIVATE_KEY` | Link-signing key. Never commit it; set it with `npx wrangler secret put PRIVATE_KEY` |
