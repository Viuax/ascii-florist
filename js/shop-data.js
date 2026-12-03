/*
 * Shop catalog, prices and rules. Shared by the site and the payment
 * Worker, so the Worker can recompute every total itself.
 * Prices are in tögrög (₮).
 */
(function (root) {
  "use strict";

  const CATEGORIES = [
    { id: "romantic", name: "Romantic" },
    { id: "garden", name: "Garden" },
    { id: "elegant", name: "Elegant" },
    { id: "fillers", name: "Fillers & greens" },
  ];

  // size: head size relative to a rose; filler: drawn as sprays around the heads.
  const FLOWERS = [
    { id: "rose", name: "Rose", cat: "romantic", price: 600, size: 1, blurb: "Velvet red, the classic way to say it." },
    { id: "pink-rose", name: "Garden rose", cat: "romantic", price: 700, size: 1, blurb: "Soft pink petals in a full, romantic cup." },
    { id: "peony", name: "Peony", cat: "romantic", price: 1200, size: 1.3, blurb: "Big, ruffled, blush pink and a little extravagant." },
    { id: "ranunculus", name: "Ranunculus", cat: "romantic", price: 700, size: 0.85, blurb: "Paper-thin petals in tight coral swirls." },
    { id: "carnation", name: "Carnation", cat: "romantic", price: 350, size: 0.85, blurb: "Frilled edges, long-lasting, soft pink." },
    { id: "sweet-pea", name: "Sweet pea", cat: "romantic", price: 450, size: 0.9, blurb: "Ruffled pastel blooms that smell like honey." },
    { id: "gardenia", name: "Gardenia", cat: "romantic", price: 800, size: 1.05, blurb: "Creamy white, waxy petals, heady perfume." },
    { id: "tulip", name: "Tulip", cat: "romantic", price: 500, size: 0.9, blurb: "Clean cups of colour that open with the light." },
    { id: "sunflower", name: "Sunflower", cat: "garden", price: 800, size: 1.25, blurb: "A dark heart and a ring of sunshine." },
    { id: "daisy", name: "Daisy", cat: "garden", price: 300, size: 0.8, blurb: "White petals, golden centre, pure cheer." },
    { id: "gerbera", name: "Gerbera", cat: "garden", price: 450, size: 1, blurb: "Bold orange petals in a perfect circle." },
    { id: "dahlia", name: "Dahlia", cat: "garden", price: 900, size: 1.15, blurb: "Layer on layer of pointed burgundy petals." },
    { id: "hydrangea", name: "Hydrangea", cat: "garden", price: 1400, size: 1.5, blurb: "A cloud of tiny blue florets on one stem." },
    { id: "poppy", name: "Poppy", cat: "garden", price: 550, size: 1.05, blurb: "Crepe-paper red petals around a dark heart." },
    { id: "cosmos", name: "Cosmos", cat: "garden", price: 300, size: 0.85, blurb: "Eight pink petals that dance in the breeze." },
    { id: "freesia", name: "Freesia", cat: "garden", price: 400, size: 0.95, blurb: "Golden trumpets lined up along an arching stem." },
    { id: "lavender", name: "Lavender", cat: "garden", price: 250, size: 0.6, filler: true, blurb: "Slim purple spikes that smell like summer." },
    { id: "lily", name: "Lily", cat: "elegant", price: 1000, size: 1.25, blurb: "Pink star petals with freckled throats." },
    { id: "orchid", name: "Orchid", cat: "elegant", price: 1800, size: 1.1, blurb: "A white phalaenopsis spray with a blushing lip." },
    { id: "calla", name: "Calla lily", cat: "elegant", price: 950, size: 0.9, blurb: "One smooth ivory curve, nothing extra." },
    { id: "iris", name: "Iris", cat: "elegant", price: 650, size: 1, blurb: "Deep violet falls with a gold flash." },
    { id: "spider-lily", name: "Spider lily", cat: "elegant", price: 1100, size: 1.05, blurb: "Scarlet, airy, with long curling stamens." },
    { id: "anemone", name: "Anemone", cat: "elegant", price: 600, size: 0.9, blurb: "White petals around an ink-black eye." },
    { id: "lily-of-the-valley", name: "Lily of the valley", cat: "elegant", price: 900, size: 1, blurb: "Tiny white bells on an arching stem, sweetly scented." },
    { id: "babys-breath", name: "Baby's breath", cat: "fillers", price: 200, size: 0.7, filler: true, blurb: "A mist of tiny white blossoms." },
    { id: "eucalyptus", name: "Eucalyptus", cat: "fillers", price: 250, size: 0.8, filler: true, blurb: "Silver-dollar leaves, cool and fragrant." },
    { id: "chrysanthemum", name: "Chrysanthemum", cat: "fillers", price: 300, size: 0.85, blurb: "Spidery golden petals that fill every gap." },
  ];

  // Each wrap is its own way of wrapping, in its own colours (c1 main, c2 accent).
  const WRAPS = [
    { id: "blush", name: "Blush petal fan", price: 1200, style: "fan", color: [240, 168, 176], c2: [250, 248, 244], blurb: "Korean-style layered sheets fanned out behind the flowers, pink and white." },
    { id: "kraft", name: "Kraft cone", price: 400, style: "cone", color: [196, 160, 112], texture: "speckle", blurb: "The classic: brown paper rolled into a cone." },
    { id: "lilac", name: "Lilac ruffle collar", price: 800, style: "collar", color: [196, 170, 228], c2: [238, 228, 248], blurb: "A round posy in a scalloped lilac collar." },
    { id: "sage", name: "Sage double square", price: 700, style: "diamond", color: [160, 188, 146], c2: [238, 234, 216], blurb: "Two square sheets turned like diamonds, a folded front." },
    { id: "newsprint", name: "Paris newsprint", price: 500, style: "news", color: [218, 214, 200], blurb: "Printed sheets wrapped loose, like a Paris flower market." },
    { id: "cream", name: "Cream tulle cloud", price: 900, style: "ruffle", color: [246, 238, 222], c2: [252, 250, 244], blurb: "Puffs of soft tulle all around, a ruffled sleeve." },
    { id: "black", name: "Black hat box", price: 1800, style: "box", color: [58, 56, 62], c2: [228, 188, 98], blurb: "Flowers set into a round black box with a gold rim." },
    { id: "pearl", name: "Pearl pink fan", price: 1200, style: "fan", color: [250, 246, 244], c2: [246, 196, 210], blurb: "White sheets fanned out with a pale pink layer, tied with a satin bow." },
    { id: "rolled", name: "Black rolled petals", price: 1500, style: "rolled", color: [40, 38, 44], c2: [244, 244, 246], blurb: "Glossy black sheets rolled into curls, lined with white tissue." },
    { id: "trim", name: "White with black trim", price: 1400, style: "trim", color: [248, 248, 246], c2: [26, 26, 30], blurb: "White sheets edged in black that curl into loops." },
    { id: "cellophane", name: "Clear polka sleeve", price: 400, style: "clear", color: [214, 234, 244], blurb: "A crisp see-through sleeve with white polka dots." },
  ];

  const RIBBONS = [
    { id: "satin", name: "Ivory satin bow", price: 300, color: [240, 232, 212], style: "bow", blurb: "Classic double-loop bow." },
    { id: "silk", name: "Blush silk tails", price: 500, color: [240, 168, 186], style: "tails", blurb: "Long flowing tails, small knot." },
    { id: "velvet", name: "Burgundy velvet", price: 600, color: [128, 22, 44], style: "bow", blurb: "Deep, plush, wintery." },
    { id: "twine", name: "Natural twine", price: 150, color: [190, 150, 96], style: "twine", blurb: "Simple wrapped jute." },
    { id: "lace", name: "White lace", price: 700, color: [250, 248, 240], style: "lace", blurb: "Delicate open-work ribbon." },
    { id: "gold", name: "Black, gold edge", price: 650, color: [52, 48, 46], edge: [226, 186, 96], style: "bow", blurb: "Evening black with a gilded trim." },
  ];

  const SHAPES = [
    { id: "round", name: "Round dome", price: 0, blurb: "Tight and even, flowers at one height." },
    { id: "cascade", name: "Cascade", price: 500, blurb: "Flowers trail down in a teardrop." },
    { id: "loose", name: "Loose hand-tied", price: 0, blurb: "Airy, garden-gathered, uneven heights." },
  ];

  // variants: the customer picks one; price is per variant.
  // sect: where it shows in the shop. group: only one item of a group per bouquet.
  const sizes = (s, l, xl) => [{ id: "s", name: "Small · 30 cm", price: s }, { id: "l", name: "Large · 50 cm", price: l }]
    .concat(xl ? [{ id: "xl", name: "Giant · 80 cm", price: xl }] : []);
  const GIFTS = [
    { id: "teddy", sect: "plush", group: "plush", name: "Teddy bear", blurb: "Honey-brown and huggable, with a red satin bow.", variants: sizes(3500, 6500, 12000) },
    { id: "polar", sect: "plush", group: "plush", name: "Polar bear", blurb: "Snow-white, extra fluffy, with a blue bow.", variants: sizes(3900, 6900) },
    { id: "panda", sect: "plush", group: "plush", name: "Panda", blurb: "Black-and-white cuddles and patchy eyes.", variants: sizes(3900, 6900) },
    { id: "bunny", sect: "plush", group: "plush", name: "Bunny", blurb: "Long ears, pink nose, soft as a cloud.", variants: sizes(3200, 5900) },
    { id: "hero", sect: "plush", group: "plush", name: "Headphone hero", blurb: "A chubby little hero in red and blue, cape on, music up.", variants: sizes(3600, 6600, 12500) },
    { id: "kitten", sect: "plush", group: "plush", name: "Kitten", blurb: "A grey tabby with whiskers and a lavender bow.", variants: sizes(3200, 5900) },
    { id: "chocolates", sect: "gift", name: "Chocolates", blurb: "Hand-finished truffles.",
      variants: [{ id: "s", name: "Truffle box · 9", price: 2500 }, { id: "l", name: "Heart box · 24", price: 4500 }] },
    { id: "perfume", sect: "gift", name: "Perfume set", blurb: "A gilded red box and a crystal bottle.", variants: [{ id: "1", name: "Perfume set", price: 8500 }] },
    { id: "macarons", sect: "gift", name: "Macarons", blurb: "Pastel French macarons in a pink box.",
      variants: [{ id: "6", name: "Box of 6", price: 2200 }, { id: "12", name: "Box of 12", price: 3800 }] },
    { id: "candle", sect: "gift", name: "Scented candle", blurb: "A glass jar candle, lit and glowing.",
      variants: [{ id: "vanilla", name: "Vanilla", price: 2800 }, { id: "rose", name: "Rose", price: 2800 }] },
    { id: "jewelry", sect: "gift", name: "Jewelry box", blurb: "Blue velvet with something sparkly inside.",
      variants: [{ id: "ring", name: "Ring box", price: 4500 }, { id: "necklace", name: "Necklace box", price: 5500 }] },
    { id: "champagne", sect: "gift", name: "Champagne", blurb: "A chilled bottle and a flute to share.", variants: [{ id: "1", name: "Champagne", price: 9500 }] },
    { id: "bag", sect: "gift", name: "Gift bag", blurb: "Kraft bag with rope handles.", variants: [{ id: "1", name: "Gift bag", price: 1200 }] },
    { id: "balloon", sect: "deco", name: "Heart balloon", blurb: "A foil heart floating above it all.",
      variants: [{ id: "red", name: "Red", price: 900 }, { id: "pink", name: "Pink", price: 900 }, { id: "gold", name: "Gold", price: 900 }] },
    { id: "butterfly", sect: "deco", name: "Butterfly topper", blurb: "A blue butterfly resting on a bloom.", variants: [{ id: "1", name: "Butterfly", price: 600 }] },
    { id: "pearls", sect: "deco", name: "Pearl pins", blurb: "Little pearls tucked between the petals.", variants: [{ id: "1", name: "Pearl pins", price: 800 }] },
    { id: "banner", sect: "deco", name: "Occasion banner", blurb: "A small flag pick for the day.",
      variants: [
        { id: "bday", name: "Happy birthday", price: 500 }, { id: "love", name: "With love", price: 500 },
        { id: "congrats", name: "Congratulations", price: 500 }, { id: "thanks", name: "Thank you", price: 500 },
        { id: "well", name: "Get well soon", price: 500 },
      ] },
  ];
  const GIFT_SECTIONS = [
    { id: "plush", name: "Plush friends", note: "one per bouquet" },
    { id: "gift", name: "Gifts" },
    { id: "deco", name: "Finishing touches" },
  ];

  const READY = {
    "juliet-cascade": 26000,
    "blush-lilies": 9800,
    "white-lilies": 9500, "garden-mix": 12000, "pink-lily": 8500,
    "red-roses": 9000, "spider-lily": 8000, tulips: 7000,
  };

  const RULES = { maxStems: 40, maxPerFlower: 24 };
  // Optional backgrounds behind the bouquet (free). Drawn by js/backdrops.js.
  const BACKDROPS = [
    { id: "none", name: "Night" },
    { id: "gold", name: "Golden mosaic" },
    { id: "swan", name: "Swan lake" },
    { id: "swans", name: "Two swans" },
    { id: "starry", name: "Starry night" },
  ];
  const DEFAULT_SPEC = { f: {}, w: "blush", r: "silk", s: "round", g: {} };

  const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
  const FLOWER = byId(FLOWERS), WRAP = byId(WRAPS), RIBBON = byId(RIBBONS), SHAPE = byId(SHAPES), GIFT = byId(GIFTS);
  const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);

  // Clean any spec: unknown ids dropped, quantities clamped, catalog order kept.
  function normalizeSpec(spec) {
    const s = isObj(spec) ? spec : {};
    const f = {};
    let left = RULES.maxStems;
    const want = isObj(s.f) ? s.f : {};
    for (const fl of FLOWERS) {
      const q = Math.min(RULES.maxPerFlower, left, Math.max(0, Math.floor(Number(want[fl.id]) || 0)));
      if (q > 0) { f[fl.id] = q; left -= q; }
    }
    const g = {}, groups = {};
    const gw = isObj(s.g) ? s.g : {};
    for (const gi of GIFTS) {
      const v = gw[gi.id];
      if (v == null || !gi.variants.some((x) => x.id === String(v)) || (gi.group && groups[gi.group])) continue;
      g[gi.id] = String(v);
      if (gi.group) groups[gi.group] = gi.id;
    }
    return {
      f,
      w: s.w === "none" || WRAP[s.w] ? s.w : DEFAULT_SPEC.w,
      r: s.r === "none" || RIBBON[s.r] ? s.r : DEFAULT_SPEC.r,
      s: SHAPE[s.s] ? s.s : DEFAULT_SPEC.s,
      g,
    };
  }

  const stemCount = (spec) => Object.values(spec.f || {}).reduce((a, b) => a + b, 0);

  // Line items and total for a normalized spec.
  function priceSpec(spec) {
    const lines = [];
    for (const [id, q] of Object.entries(spec.f)) {
      const fl = FLOWER[id];
      lines.push({ kind: "flower", id, name: fl.name, qty: q, unit: fl.price, amount: q * fl.price });
    }
    if (spec.w !== "none") lines.push({ kind: "wrap", id: spec.w, name: WRAP[spec.w].name, qty: 1, unit: WRAP[spec.w].price, amount: WRAP[spec.w].price });
    if (spec.r !== "none") lines.push({ kind: "ribbon", id: spec.r, name: RIBBON[spec.r].name, qty: 1, unit: RIBBON[spec.r].price, amount: RIBBON[spec.r].price });
    const sh = SHAPE[spec.s];
    if (sh.price) lines.push({ kind: "shape", id: sh.id, name: sh.name, qty: 1, unit: sh.price, amount: sh.price });
    for (const [id, v] of Object.entries(spec.g)) {
      const gi = GIFT[id], va = gi.variants.find((x) => x.id === v);
      lines.push({ kind: "gift", id, variant: v, name: gi.variants.length > 1 ? `${gi.name} (${va.name})` : gi.name, qty: 1, unit: va.price, amount: va.price });
    }
    return { lines, total: lines.reduce((a, l) => a + l.amount, 0) };
  }

  // An item is what gets paid for and sent: a ready-made id or a custom spec, plus the note.
  // Returns {item, lines, total} or null when it can't be bought.
  function quote(item, clampNote) {
    if (!isObj(item)) return null;
    const note = clampNote ? clampNote(item) : {};
    const n = {};
    for (const k of ["to", "m", "from"]) if (note[k]) n[k] = note[k];
    if (note.env && note.env !== "cream") n.env = note.env;
    if (BACKDROPS.some((b) => b.id === item.bg && b.id !== "none")) n.bg = item.bg;
    if (typeof item.b === "string" && READY[item.b]) {
      return { item: Object.assign({ b: item.b }, n), lines: [{ kind: "ready", id: item.b, qty: 1, unit: READY[item.b], amount: READY[item.b] }], total: READY[item.b] };
    }
    if (isObj(item.c)) {
      const c = normalizeSpec(item.c);
      if (!stemCount(c)) return null;
      const p = priceSpec(c);
      return { item: Object.assign({ c }, n), lines: p.lines, total: p.total };
    }
    return null;
  }

  const money = (v) => "₮" + Math.round(v).toLocaleString("en-US");

  root.ShopData = {
    CATEGORIES, FLOWERS, WRAPS, RIBBONS, SHAPES, GIFTS, GIFT_SECTIONS, READY, BACKDROPS, RULES, DEFAULT_SPEC,
    FLOWER, WRAP, RIBBON, SHAPE, GIFT, normalizeSpec, stemCount, priceSpec, quote, money,
  };
})(typeof window !== "undefined" ? window : globalThis);
