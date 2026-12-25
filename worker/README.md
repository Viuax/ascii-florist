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
