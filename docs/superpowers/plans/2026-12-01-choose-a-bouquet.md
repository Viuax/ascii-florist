# Choose a Bouquet + Envelope Note Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship ascii florist as a static site: an ASCII landing page, a gallery of 6 ASCII bouquets, a send page with an envelope note, and a recipient page where tapping the envelope opens the note.

**Architecture:** Plain HTML/CSS/JS pages share one canvas engine (`js/ascii-engine.js`) and one drawing library (`js/flora.js`). Each bouquet is one file that registers itself on `window.BOUQUETS`. The note travels base64url-encoded in the link's `#` fragment. There's no server.

**Tech Stack:** Vanilla JS (classic scripts, works over `file://`), Canvas 2D, Node 24 `node --test` for unit tests, puppeteer-core with system Chrome for browser smoke tests, GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-12-01-choose-a-bouquet-design.md`

## Global Constraints

- No runtime dependencies, no build step. Pages load classic `<script>` files and must work over `file://` and GitHub Pages.
- Note limits: To ≤ 40, Message ≤ **150**, From ≤ 40 characters, counted by code points (`Array.from(str).length`).
- Envelope colors: `cream` (default), `pink`, `sage`. RGB: cream `236,224,196`, pink `240,170,190`, sage `170,190,150`.
- Link format: `bloom.html?b=<bouquet-id>#<base64url JSON {to,m,from,env}>`. Empty note → no `#`. Missing or unknown `env` → `cream`.
- Bouquet ids: `white-lilies`, `garden-mix`, `pink-lily`, `red-roses`, `spider-lily`, `tulips`. Unknown id → `white-lilies`.
- ASCII look everywhere: ASCII box borders (`┌─┐│└┘`), text buttons like `[ make the link ]`, monospace UI with serif italic for names and headings. No icons, photos or emoji in the UI.
- No note → no envelope on the recipient page.
- Tap targets ≥ 44×44 CSS px.
- The existing `Viuax/lilies` repo is never touched. Deploy to the new repo `Viuax/ascii-florist`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Small phones and Instagram's in-app browser (360×640):** landing, gallery, send and bloom pages lay out with no horizontal scroll, the letter card fits on screen, and the envelope tap target is ≥ 44 px. *Pinned in Task 3 (the smoke harness runs every page at 360×640 and 1440×900) and Task 11.*
2. **Non-Latin text and emoji in notes** (for example Cyrillic `Ээж минь` or `🤍`): round-trips intact, the limit counts code points, and nothing gets cut in half. *Pinned in Task 1.*
3. **Cut-off or garbled `#` fragment** (DM apps sometimes mangle links): the bouquet still blooms, with no envelope and no error. *Pinned in Task 1 (decode returns null) and Task 11 (smoke with a garbage hash).*
4. **Unknown `?b=`:** falls back to White Lilies. *Pinned in Task 11.*
5. **Long unbroken word or line breaks in a message:** the letter card wraps (`overflow-wrap:anywhere`, `white-space:pre-wrap`) and stays inside the screen. *Pinned in Task 11.*

---

## File Structure

```
index.html              landing: scatter intro (Garden Mix), cursor repel, two side options
gallery.html            grid of 6 bouquet cards
send.html               ?b=<id>: big preview + note form + envelope color + link output
bloom.html              recipient page: bouquet, envelope, letter card
css/site.css            shared tokens + ASCII UI components (box, button, label)
js/ascii-engine.js      engine (modify): + scatter, interactive, decorate, toScreen, setFocus
js/flora.js             NEW shared drawing primitives used by every bouquet
js/share.js             (modify) encode/decode/makeLink + limits + env, Node-loadable
js/catalog.js           NEW ordered bouquet list + lookup with fallback
js/letter.js            NEW letter card open/close + type-out
js/bouquets/*.js        white-lilies (modify), garden-mix, pink-lily, red-roses, spider-lily, tulips
tests/unit/*.test.mjs   node --test
tests/visual/smoke.mjs  puppeteer-core smoke runner
package.json            scripts + devDependency puppeteer-core
```

Remove when replaced: the old `index.html` (Task 8), `lily/` and `build-lily.sh` (Task 12. They're kept in the `lilies` repo).

---

### Task 1: Repo setup, note limits and envelope color in share.js

**Files:**
- Create: `package.json`, `.gitignore`, `tests/unit/share.test.mjs`
- Modify: `js/share.js`

**Interfaces:**
- Produces (`window.FlowerShare`, also `globalThis.FlowerShare` under Node):
  - `LIMITS = { to: 40, m: 150, from: 40 }`
  - `ENV_COLORS = ["cream", "pink", "sage"]`
  - `clampNote(note: {to?,m?,from?,env?}) -> {to,m,from,env}`: trims each field, truncates by code points to LIMITS, env falls back to `"cream"`.
  - `hasNote(note) -> boolean`: true if any of to/m/from is non-empty.
  - `encode(obj) -> string`, `decode(str) -> object|null` (existing, keep).
  - `readNote(hash: string) -> {to,m,from,env}|null`: decode, then clampNote. Returns null if invalid or empty.
  - `makeLink(bouquetId: string, note, baseHref?: string) -> string`: clamps the note, drops empty fields, and omits `env` when it's `"cream"` and there's no note.

- [ ] **Step 1:** `git init -b main`. Add `.gitignore` with `node_modules/`, `.superpowers/`, `.DS_Store`. Add `package.json` with `"scripts": {"test": "node --test tests/unit", "smoke": "node tests/visual/smoke.mjs"}` and run `npm i -D puppeteer-core@23`.
- [ ] **Step 2: Write failing tests** in `tests/unit/share.test.mjs`. Load `js/share.js` with `vm.runInThisContext` after setting `globalThis.window = globalThis`, then:
  - `roundtrip_unicode`: `readNote(new URL(makeLink("white-lilies",{to:"Ээж минь",m:"🤍 хайртай",from:"Z"},"https://x.io/")).hash.slice(1))` deep-equals `{to:"Ээж минь",m:"🤍 хайртай",from:"Z",env:"cream"}`
  - `limit_message_150`: `clampNote({m:"a".repeat(200)}).m.length === 150`
  - `limit_counts_code_points`: `Array.from(clampNote({m:"🤍".repeat(160)}).m).length === 150`, and the result contains no lone surrogate (`/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/` doesn't match)
  - `env_fallback`: `clampNote({env:"blue"}).env === "cream"`, and `clampNote({env:"sage"}).env === "sage"`
  - `empty_note_no_hash`: `new URL(makeLink("tulips",{},"https://x.io/")).hash === ""`
  - `garbage_hash`: `readNote("%%%not-base64") === null`, and `readNote("") === null`
  - `old_link_no_env`: `readNote(encode({to:"A"})).env === "cream"`
  - `link_shape`: `makeLink("red-roses",{m:"hi",env:"pink"},"https://x.io/a/")` starts with `https://x.io/a/bloom.html?b=red-roses#`
- [ ] **Step 3:** Run `npm test`. Expect FAIL (`clampNote is not a function`).
- [ ] **Step 4:** Implement the functions above in `js/share.js`. Attach to `typeof window !== "undefined" ? window : globalThis`.
- [ ] **Step 5:** Run `npm test`. Expect all PASS.
- [ ] **Step 6:** Commit the whole current project as the baseline, plus this task: `git add -A && git commit -m "feat: note limits, envelope color, unit tests"`.

---

### Task 2: Shared drawing library `js/flora.js` and the bouquet contract

**Files:**
- Create: `js/flora.js`, `tests/unit/bouquets.test.mjs`
- Modify: `js/bouquets/white-lilies.js` (use Flora; add `blurb`, `envelopeAnchor`)

**Interfaces:**
- Produces `window.Flora`:
  - helpers `rgb(r,g,b,k=1)`, `lin(x0,y0,x1,y1,stops)`, `path(ctx,pts)`, `line(ctx,pts)`, `LIGHT`
  - `leaf(P, {x,y,ang,L,W,bend,shade,t})` and `bud(P, {x,y,ang,L,W,bend,t,tip?})`, moved from `white-lilies.js` and `.superpowers/spike/hero-mix.js`
  - `bloom(P, f, style)`: the generalized six-tepal flower from `.superpowers/spike/hero-mix.js` (`bloom` + the `STYLES` shape: `outerW, innerW, innerL, cup, curl, shapeP, throatR, throat, front(br,inner), back(br), midrib?, spots?, streaks?, outline, stamen`). `f` = `{x,y,R,tilt,rot,spin,t,petalL[6],petalJ[6],stamenJ[6],phase,marks[6]}`.
  - `bloomParts(rng, style) -> {petalL, petalJ, stamenJ, phase, marks}`: random per-flower arrays
  - `mum(P, m)` from the spike
  - `ribbon(P, {x,y,t})`: the ivory bow from `white-lilies.js`, parameterized by the knot position (currently knot at 500,1003)
  - `STYLES`: `lilyWhite`, `lilyPink`, `lilyPinkDeep`, `alstroWhite`, `alstroPink`
- Bouquet contract (every `js/bouquets/*.js`): `BOUQUETS[id] = {id, name, blurb, width, height, seed, duration, envelopeAnchor:{x,y,w}, build(rng)->scene, draw(P, scene)}`

- [ ] **Step 1: Write failing test** `tests/unit/bouquets.test.mjs`. Load `share.js`, `flora.js`, `catalog.js` and every file in `js/bouquets/` into a vm context with `window = globalThis`. For each id in `Catalog.ORDER` (only `white-lilies` exists for now, so the test reads the ids from `Object.keys(BOUQUETS)`):
  - has string `name` and `blurb`, positive `width` and `height`, functions `build` and `draw`
  - `envelopeAnchor.x` is in `[0,width]`, `.y` is in `[0,height]`, and `.w > 0`
  - `build(mulberry32(seed))` called twice with fresh RNGs returns `JSON.stringify`-equal scenes (deterministic)
- [ ] **Step 2:** Run `npm test`. Expect FAIL (no `blurb`/`envelopeAnchor`).
- [ ] **Step 3:** Create `js/flora.js`. Refactor `white-lilies.js` to call `Flora.leaf/bud/ribbon/bloom` (its lily becomes `Flora.bloom` with style `lilyWhite`, which matches its current colors). Add `blurb: "19 white lilies, buds, ivory ribbon"` and `envelopeAnchor: {x: 545, y: 1040, w: 90}`.
- [ ] **Step 4:** Run `npm test`. Expect PASS. Then open `bloom.html` (add `<script src="js/flora.js">` before the bouquet script) and confirm it looks like before. Compare against a screenshot taken before the change, using the Task 3 runner once it exists or `node tests/visual/smoke.mjs --shot`.
- [ ] **Step 5:** Commit `feat: shared flora drawing library`.

---

### Task 3: Engine features and the smoke harness

**Files:**
- Modify: `js/ascii-engine.js`
- Create: `tests/visual/smoke.mjs`

**Interfaces:**
- Consumes: none
- Produces: `AsciiBloom.create(canvas, opts)` gains these options:
  - `scatter: boolean` (default false): characters start at random screen positions and fly in (port from `.superpowers/spike/build.py`, RISE 1.9 s)
  - `interactive: boolean` (default false): pointer repel, `repelRadius: 95`, ported from the spike
  - `decorate: (P) => void`: called after `bouquet.draw` in both passes (used for the envelope)
  - existing `fitWidth`, `glow`
- The returned controller gains:
  - `toScreen(x: number, y: number) -> {x, y}`: design coordinates to canvas CSS px
  - `scale -> number`: design-to-CSS px factor
  - `setFocus({x, y, r} | null)`: cells within r design units of (x, y) twinkle at 8× the base rate (the envelope pulse)
- `tests/visual/smoke.mjs`: `node tests/visual/smoke.mjs [--shot] [--only <name>]`. Chrome comes from `CHROME_PATH` (default `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`). It runs a list of cases `{name, url, viewport, waitMs, check(page)}` at 1440×900 and 360×640. A case fails on any `pageerror`, if the canvas lit-pixel ratio is < 2%, or if `document.documentElement.scrollWidth > innerWidth`. `--shot` saves PNGs to `tests/visual/out/` (gitignored). Exit code 1 on any failure. Case URLs are relative to `SMOKE_BASE` (default `file://<repo>/`). Pages expose `window.__engine` (and `window.__bouquetId` on `bloom.html`) for checks.

- [ ] **Step 1:** Write `smoke.mjs` with one case: `bloom.html?b=white-lilies`, waiting 11 s.
- [ ] **Step 2:** Add a case `bloom-decorate`. It loads `tests/visual/fixtures/decorate.html`, a fixture that mounts White Lilies with `decorate: P => {P.ctx.beginPath(); P.ctx.rect(450,1000,100,60); P.fill("rgb(240,170,190)", 0.95)}`. Then check that the pixel at `__engine.toScreen(500,1030)` is pinkish (r > g + 30). Run it and expect FAIL (`toScreen is not a function`).
- [ ] **Step 3:** Implement `decorate`, `toScreen`, `scale`, `setFocus`, `scatter` and `interactive` in the engine. Keep twinkles and repel from fighting over a cell (the spike's `dist` flag rules).
- [ ] **Step 4:** Run `npm run smoke`. Expect both cases PASS at both sizes.
- [ ] **Step 5:** Commit `feat: engine scatter, repel, decorate, toScreen; smoke harness`.

---

### Task 4: Port Garden Mix and Pink Lily

**Files:**
- Create: `js/bouquets/garden-mix.js` (from `.superpowers/spike/hero-mix.js`), `js/bouquets/pink-lily.js` (from `.superpowers/spike/hero-lily.js`)
- Create: `js/catalog.js`

**Interfaces:**
- Consumes: `Flora.*` (Task 2)
- Produces: `window.Catalog = { ORDER: ["white-lilies","garden-mix","pink-lily","red-roses","spider-lily","tulips"], get(id) -> bouquet }`. `get` returns `BOUQUETS["white-lilies"]` for an unknown or not-yet-loaded id.
- Values:
  - garden-mix: `name "Garden Mix"`, `blurb "pink lilies, alstroemeria, spider mums"`, `width 1600, height 1000, seed 11`, `envelopeAnchor {x:900, y:930, w:110}`
  - pink-lily: `name "Pink Lily"`, `blurb "one stargazer lily, bulb and roots"`, `width 1600, height 1000, seed 7`, `envelopeAnchor {x:860, y:820, w:100}`

- [ ] **Step 1:** Extend `bouquets.test.mjs`: `Catalog.get("nope").id === "white-lilies"`, and `Catalog.get("garden-mix").id === "garden-mix"`. Run it and expect FAIL.
- [ ] **Step 2:** Port both bouquets onto Flora, with no duplicated helpers, and write `catalog.js`.
- [ ] **Step 3:** Run `npm test`. Expect PASS. Add smoke cases `bloom.html?b=garden-mix` and `bloom.html?b=pink-lily`, then run `npm run smoke --shot` and compare the PNGs by eye against the spike screenshots (same composition and colors).
- [ ] **Step 4:** Commit `feat: garden mix and pink lily bouquets`.

---

### Tasks 5–7: New bouquets (one task each)

Each one follows the same steps: add the id to the contract test (it's already in `Catalog.ORDER`), run it and expect FAIL, draw the bouquet, run `npm test` and expect PASS, add a smoke case `bloom.html?b=<id>` and pass it, then commit `feat: <name> bouquet`. The quality bar is the Garden Mix screenshot: dense, shaded, readable in ASCII at 360 px wide. Add any new primitive to `flora.js`, not the bouquet file.

| Task | File | id / name / blurb | Must contain | New Flora primitive |
|---|---|---|---|---|
| 5 | `js/bouquets/red-roses.js` | `red-roses` / "Red Roses" / "a dozen red roses, eucalyptus" | 12 roses (deep red `170,20,35` → `230,60,70` highlights), spiral petals seen from above and at angles, silver-green eucalyptus rounds, kraft-paper wrap | `rose(P, {x,y,R,tilt,rot,t,petals})`: layered crescent petals spiraling inward. `wrap(P, {x,y,w,h,color,t})`: cone of paper with fold lines. |
| 6 | `js/bouquets/spider-lily.js` | `spider-lily` / "Spider Lily" / "red spider lilies, long stamens" | 7 red spider lily heads (*Lycoris radiata*): 5–7 narrow recurved crimson tepals per head and very long upcurving stamens; bare stems, no leaves | style `spiderLily` in `STYLES` (narrow `outerW 0.08`, strong curl), stamen `r 0.9, z 0.7` |
| 7 | `js/bouquets/tulips.js` | `tulips` / "Tulips" / "pink, white and yellow tulips" | 11 cup-shaped tulips mixed pink/white/yellow, broad blue-green leaves, a twine tie | `tulip(P, {x,y,R,ang,color,t})`: 3 front + 3 back cupped petals |

All new bouquets use `width 1000, height 1250` (portrait, like White Lilies) except where the composition needs otherwise. `envelopeAnchor` goes at the wrap or tie.

---

### Task 8: Site styles and the landing page

**Files:**
- Create: `css/site.css`
- Replace: `index.html` (with the landing page)

**Interfaces:**
- Consumes: engine `scatter`, `interactive` (Task 3), `garden-mix` (Task 4)
- Produces CSS tokens and classes used by every page:
  - `--bg:#000; --ink:#f1efe7; --dim:#9b9a90; --line:#2a2a26; --accent:#f3a3c4; --mono; --serif`
  - `.ascii-box` (border drawn with box characters through `::before`/`::after` pseudo-elements, or a text frame; the builder's choice, as long as it renders as `┌─┐│└┘`)
  - `.btn` (renders `[ label ]`), `.label`, `.fade` / `.fade.show` with delay classes `.d1`–`.d4`
- Landing copy (exact):
  - left: label `ready-made`, heading `Choose a bouquet`, text `Lilies, roses, tulips and more, already arranged.`, link `← browse bouquets` → `gallery.html`
  - right: label `your own`, heading `Build a bouquet`, text `Pick the flowers, the colors, the wrap.`, link text `coming soon` (not a link, `aria-disabled="true"`)
  - top center: `ascii florist`. Bottom right: `↻ replay intro`.

- [ ] **Step 1:** Add smoke case `landing`: after 13 s, check that `.side.left a[href="gallery.html"]` is visible, that the right side contains `coming soon` and has no `a[href]`, and that the side panels don't overlap at 360×640 (their bounding rectangles don't intersect). Run it and expect FAIL.
- [ ] **Step 2:** Build `css/site.css` and the new `index.html` from the spike (`.superpowers/spike/build.py` page template), using Garden Mix with `scatter:true, interactive:true, fitWidth: narrow ? 0.62 : 1`.
- [ ] **Step 3:** Run `npm run smoke`. Expect PASS.
- [ ] **Step 4:** Commit `feat: landing page`.

---

### Task 9: Gallery page

**Files:**
- Create: `gallery.html`

**Interfaces:**
- Consumes: `Catalog.ORDER`, `Catalog.get` (Task 4), `css/site.css` (Task 8)
- Each card is an `<a class="card ascii-box" href="send.html?b=<id>">` holding a `<canvas>` preview, the name (serif italic), the blurb (mono) and `[ choose ]`. Previews use `AsciiBloom.create` with `speed: 0.6, glow: 0.8, stars: false`. A card mounts its engine when it enters the viewport (IntersectionObserver) and destroys it when it leaves. The grid is 3 columns at ≥ 1000 px, 2 columns at ≥ 600 px, and 1 column below that. The header has `← back` linking to `index.html`, plus the title `Choose a bouquet`.

- [ ] **Step 1:** Add smoke case `gallery`: there are exactly 6 `.card` elements; their hrefs equal `send.html?b=` + each id in `Catalog.ORDER`; and after scrolling to the end and waiting 6 s, the last card's canvas has lit pixels > 2%. Run it and expect FAIL.
- [ ] **Step 2:** Build `gallery.html`.
- [ ] **Step 3:** Run `npm run smoke`. Expect PASS.
- [ ] **Step 4:** Commit `feat: gallery`.

---

### Task 10: Send page with envelope

**Files:**
- Create: `send.html`
- Modify: `js/flora.js` (add `envelope`)

**Interfaces:**
- Consumes: `FlowerShare.clampNote/hasNote/makeLink/LIMITS/ENV_COLORS` (Task 1), engine `decorate`, `rebuild` (Task 3), `Catalog.get` (Task 4)
- Produces `Flora.envelope(P, {x, y, w, color: "cream"|"pink"|"sage", t = 0.95})`: a rectangle tilted −0.12 rad with aspect 1.45:1, a V flap and a small dark seal at the flap point, using the Global Constraints RGB values. `t` defaults to 0.95 so it forms last.
- Page layout: big live preview on the left, form on the right (stacked on phones). Fields: To (maxlength 40), Message (textarea; the counter `n / 150` counts code points and blocks input beyond 150), From (maxlength 40), and envelope color as three ASCII swatches `[■ cream] [■ pink] [■ sage]`. Then `[ make the link ]`. The result box holds the URL, `[ copy ]`, `[ share… ]` (only when `navigator.share` exists) and `[ open ↗ ]`. When `location.protocol === "file:"`, it also shows a note that the link only works on this computer until the site is online. The preview shows the envelope (via `decorate`) only while `hasNote` is true, and rebuilds at most every 300 ms as you type.

- [ ] **Step 1:** Add smoke case `send`: open `send.html?b=tulips`, type a 200-character message, and assert the counter reads `150 / 150` and the textarea holds 150 characters. Choose `pink`, click make, and assert that `readNote` of the URL's hash equals `{to:"",m:<150 chars>,from:"",env:"pink"}` (with To left empty). At 360×640, assert there's no horizontal scroll. Run it and expect FAIL.
- [ ] **Step 2:** Implement `Flora.envelope` and `send.html`.
- [ ] **Step 3:** Run `npm run smoke`. Expect PASS.
- [ ] **Step 4:** Commit `feat: send page with envelope note`.

---

### Task 11: Recipient page, envelope tap and letter card

**Files:**
- Replace: `bloom.html`
- Create: `js/letter.js`

**Interfaces:**
- Consumes: `FlowerShare.readNote` (Task 1), engine `decorate`, `toScreen`, `setFocus`, `onDone` (Task 3), `Flora.envelope` (Task 10), `Catalog.get` (Task 4)
- Produces `window.Letter`:
  - `open({to, m, from}, origin: {x, y}) -> Promise<void>`: builds `#letter`, a centered `.ascii-box` card (max-width `min(92vw, 30em)`, `white-space:pre-wrap`, `overflow-wrap:anywhere`) with `for {to}` (serif italic, omitted when empty), then the message, then `— {from}` (omitted when empty). The card's frame characters start at `origin` and fly into place over 700 ms (span-per-character transforms). Then the message types out at 40 ms per character. The promise resolves when typing ends. A dim layer `rgba(0,0,0,.6)` covers the bouquet.
  - `close()`: closes on a tap outside the card, `[ close ]`, or Esc. The envelope stays and can be reopened.
- Page behavior:
  1. `bouquet = Catalog.get(?b)`, `note = readNote(hash)`.
  2. Mount the engine with `decorate` drawing `Flora.envelope` at `bouquet.envelopeAnchor` only if `note`.
  3. On `onDone`: `setFocus({x, y, r: w*0.8})` at the anchor. Place an invisible `<button id="envelope" aria-label="Open your note">` at `toScreen(anchor)`, sized `max(44px, w*scale*1.4)`. Reposition it on resize.
  4. Click → `Letter.open(note, toScreen(anchor))`.
- No controls other than the envelope.

- [ ] **Step 1:** Add smoke cases:
  - `bloom-letter`: a link built with `makeLink("garden-mix",{to:"Mom",m:"line one\n"+"x".repeat(60),from:"Z",env:"sage"})`. After 12 s, the `#envelope` box is ≥ 44×44. Click it and wait 5 s. `#letter` is visible, its text contains `for Mom`, `line one` and `— Z`, its bounding box is within the viewport at 360×640, and `scrollWidth <= innerWidth`.
  - `bloom-no-note`: no hash → `#envelope` doesn't exist.
  - `bloom-garbage`: hash `#%%%` → no `#envelope`, no `pageerror`, canvas lit.
  - `bloom-unknown`: `?b=nope` → `__bouquetId === "white-lilies"`.
  - Run them and expect FAIL.
- [ ] **Step 2:** Implement `js/letter.js` and the new `bloom.html`. Load the same scripts as the gallery so every id resolves.
- [ ] **Step 3:** Run `npm run smoke`. Expect all PASS.
- [ ] **Step 4:** Commit `feat: envelope note on recipient page`.

---

### Task 12: Clean up and deploy

**Files:**
- Delete: `lily/`, `build-lily.sh`
- Create: `README.md` (3 lines: what it is, `npm test`, `npm run smoke`)

- [ ] **Step 1:** Delete the leftovers. Run `npm test && npm run smoke`. Expect all PASS.
- [ ] **Step 2:** Commit `chore: remove standalone lily build`.
- [ ] **Step 3:** Run `gh repo create Viuax/ascii-florist --public --source=. --push`, then `gh api -X POST repos/Viuax/ascii-florist/pages -f "source[branch]=main" -f "source[path]=/"`, and wait until `https://viuax.github.io/ascii-florist/` returns 200.
- [ ] **Step 4:** Run the smoke suite against the live base URL (`SMOKE_BASE=https://viuax.github.io/ascii-florist/ npm run smoke`). Expect PASS.
