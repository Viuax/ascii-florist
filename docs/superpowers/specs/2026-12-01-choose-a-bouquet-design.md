# Choose a Bouquet + Envelope Note — Design

Date: 2026-12-01

## Intent

ascii florist lets anyone send a bouquet, made entirely of ASCII characters, to someone they love. The landing page (prototype in `.superpowers/spike/`) ends with two options: **Choose a bouquet** (left) and **Build a bouquet** (right). This design covers **Choose a bouquet** and the **envelope note** the recipient opens. Build a bouquet comes later.

Why: the owner wants a well-organized, aesthetic product, not a plain black page, where the ASCII look carries through every screen.

## Goals

- A gallery of 6 ready-made bouquets, each previewed live in ASCII.
- Picking one opens a larger preview plus a short note form, then produces a shareable link.
- The recipient opens the link: the bouquet forms in ASCII on black, a small ASCII envelope sits on the bouquet's ribbon, and tapping it opens the note.
- ASCII styling throughout: cards, buttons, envelope, letter.
- Works well on phones, including Instagram's in-app browser (links are sent via Instagram DMs).

## Non-goals (for now)

- Payments, accounts, saving sent bouquets, analytics.
- The "Build a bouquet" builder.
- Any server or database.

## Anti-goals

- A plain form on a black page with no design.
- Anything that breaks the ASCII look (stock icons, photos, emoji UI).
- A note that shows up before the recipient chooses to open the envelope.

## Constraints

- Static site: plain HTML/CSS/JS, no build step required, no dependencies. Hosted on GitHub Pages (current: `viuax.github.io/lilies`).
- The note travels in the link's `#` fragment, base64url-encoded JSON (existing `js/share.js`). Nothing is stored.
- Must stay smooth on mid-range phones.

## Approaches

1. **Static site, note in the link (chosen).** Extends what exists. Free to host, scales to any number of senders, private (the note never reaches a server).
2. Server + database with short links (`florist.app/x7k2`). Prettier links and analytics, but costs money and upkeep, and isn't needed while sending is free.
3. Rendered video/GIF per bouquet. Loses the live animation and the tap-to-open envelope.

Chosen: 1. The owner agreed there's one sensible way while sending is free.

## Decided by the owner

**Bouquets (6):** White Lilies (exists, `js/bouquets/white-lilies.js`), Garden Mix (exists as spike, `.superpowers/spike/hero-mix.js`, recreated from the owner's reference photo), Pink Lily (exists as spike, `.superpowers/spike/hero-lily.js`), plus new: **Red Roses**, **Spider Lily**, **Tulips**.

**Flow:** landing → "Choose a bouquet" → gallery grid → tap a bouquet → large preview + note form → "make the link" → copy/share link.

**Envelope note:**
- A small ASCII envelope tucked into the bouquet's ribbon/binding on the recipient's page.
- Tapping it opens the envelope and the letter types itself out.
- Message limit: **150 characters**.
- Optional "From" line.
- Sender picks the envelope color: **cream, pink, or sage**.

**Look:** ASCII throughout every feature.

## Calls made by the designer (owner can override)

- **Note fields:** To (optional, 40 chars), Message (150 chars), From (optional, 40 chars), envelope color (default cream).
- **No note → no envelope.** If all fields are empty, the recipient sees only the bouquet. (The owner didn't pick "note typed under the bouquet without an envelope", so the envelope is the only way a note appears.)
- **Envelope placement:** each bouquet defines an `envelopeAnchor` point (design-space x, y) near its ribbon or stem binding. Bouquets with no ribbon (Garden Mix, Pink Lily) anchor at the lower stems.
- **Envelope rendering:** drawn as part of the bouquet scene, so it forms out of characters with the rest of it. It appears last, then pulses gently (a shimmer on its characters) to invite a tap. A tap target sits over it, at least 44×44 px.
- **Opening:** the envelope's characters scatter and re-form into a letter card centered on screen. The card is an ASCII box (`┌─┐│└┘`) holding "for {to}", then the message typed out, then "— {from}". The bouquet dims behind it. Tap outside or "close" to return, and the envelope can be reopened.
- **Gallery cards:** ASCII box borders, the bouquet name in serif italic, a one-line description, and a small live ASCII preview. Previews render once, then twinkle. Only cards visible on screen animate (IntersectionObserver), to save battery.
- **Buttons and links:** text styled like `[ make the link ]`, `← back`.
- **Link format:** `bloom.html?b=<bouquet-id>#<base64url {to,m,from,env}>`. Old links without `env` still work and default to cream.
- **Routing:** separate pages (`index.html` landing, `gallery.html`, `send.html?b=<id>`, `bloom.html`). Simple and easy to share.
- **Hosting:** the new site goes in a **new GitHub repo, `Viuax/ascii-florist`**, served at `viuax.github.io/ascii-florist/`. The existing `Viuax/lilies` repo (which serves the standalone white-lilies page as its root `index.html`) is left untouched, so links already sent keep working. The old local sender page (`index.html` with its 280-character form) is replaced by the new landing page and doesn't need to stay reachable.
- **Landing page is in scope.** Promote the spike into a real `index.html`. The intro bouquet is **Garden Mix** (recreated from the owner's photo for this purpose). Cursor repel and the scatter intro run on the landing page only.
- **"Build a bouquet" until the builder exists:** the right-hand option stays visible with the label "coming soon" and isn't clickable, so the two-sided layout the owner asked for stays intact.

## Left to the builder

- Exact visual design of each new bouquet (Red Roses, Spider Lily, Tulips): composition, colors, counts. The quality bar is the Garden Mix spike.
- Promoting the spike engine features (scatter intro, cursor repel, fitWidth, glow) from `.superpowers/spike/build.py` into `js/ascii-engine.js` cleanly.
- ASCII envelope and letter-card art details, and animation timing.
- File and module organization within the static-site constraint.
- Test approach: browser screenshots via headless Chrome (puppeteer-core) at desktop and phone sizes, plus unit checks for encode/decode and the 150-character limit.
