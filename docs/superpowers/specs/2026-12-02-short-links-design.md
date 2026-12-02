# Short Links — Design

Date: 2026-12-02 · Approved by the owner ("looks right build it").

## Intent

Links are sent through Instagram DMs. Instagram turns everything after `#` into a hashtag, so today's links (`bloom.html#<payload>`) break: the recipient opens the site with no bouquet data (default white lilies, no note), or taps into an Instagram hashtag page. The links are also hundreds of characters of noise. Both stand in the way of the site being used publicly.

## Goals

- Short, clean links: `https://<worker host>/x7k2pq`.
- A nice preview card in Instagram DMs: ASCII bouquet picture, "flowers for {to}" (or "someone sent you flowers"), "tap to open".
- Works in free testing mode now and with paid orders later.
- Old links keep working.
- Stopgap so links stop breaking before the Cloudflare setup is done.

## Non-goals

- A different preview picture per bouquet (would need server-side rendering).
- A custom domain (later: a Worker route, settings only).
- Analytics.

## Approaches (owner picked 2)

1. Data in the query string (`bloom.html?d=<payload>`): fixes the hashtag, no server, still long and ugly. Kept as the stopgap.
2. **Short links stored by the Worker (chosen).** Clean, no `#`, enables the preview card. Needs the Cloudflare setup now.
3. Compress the payload: still long because of the note.

## Design

**Worker (`worker/src/index.mjs`):**
- `POST /links {payload}`: only when `FREE_LINKS = "1"`. Normalizes the item with the shared catalog, stores it, returns `{code, url}`.
- Paid orders: when an order is paid, a short code is created and stored with the order; `GET /orders/:id` returns it.
- `GET /links/:code` → `{payload, sig}` (JSON, CORS) for the bouquet page.
- `GET /:code` (6 characters, a–z and 2–9 without look-alikes): a small HTML page with Open Graph tags (title from the note's "to", description, image) that redirects to `<SITE_URL>bloom.html?k=<code>` (meta refresh plus script).
- Storage: KV `link:<code>` → `{payload, sig, created}`, no expiry. Codes are random, with a retry on collision.
- `PUBLIC_URL` var: the base for short links (workers.dev now, custom domain later).

**Site:**
- `bloom.html?k=<code>`: fetches `/links/<code>` from the API and renders it as before (signature check unchanged; free mode shows no tag).
- `bloom.html?d=<payload>[.<sig>]`: the stopgap form; read like the hash.
- Legacy `#` links still read.
- Checkout and "see it as they will": when an API is configured, free mode calls `POST /links` and shows the short link. Paid mode shows the order's short link. With no API, the stopgap `?d=` link is shown.
- Preview image: `og-bouquet.png` (a static ASCII bouquet render), served by the site.

**Free mode on the Worker:** `FREE_LINKS = "1"` lets anyone create links without paying, mirroring `freeLinks` in `js/config.js`. A payload size cap (4 KB) applies, and only normalizable items are accepted.

## Calls made by the builder

- Code length 6 from a 31-character alphabet (~887M combinations).
- Recipient name appears in the preview title (it's their own message).
- The preview image is the same for everyone.

## Left to the owner

- Cloudflare account, `wrangler login`, KV namespace, deploy (guided step by step).
