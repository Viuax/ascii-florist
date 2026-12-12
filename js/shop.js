/* Shop page: build a bouquet, preview it, hand it to checkout. */
(function () {
  "use strict";
  const D = ShopData, S = FlowerShare;
  const $ = (id) => document.getElementById(id);
  const DRAFT = "florist.draft";
  const store = {
    get() {
      try {
        return JSON.parse(localStorage.getItem(DRAFT) || "null");
      } catch (e) {
        return null;
      }
    },
    set(v) {
      try {
        localStorage.setItem(DRAFT, JSON.stringify(v));
      } catch (e) {}
    },
  };

  // ---------- state ----------
  const blankNote = () => ({ to: "", m: "", from: "", env: "cream", bg: "none" });
  const bgOf = (v) => (D.BACKDROPS.some((b) => b.id === v) ? v : "none");
  let spec = D.normalizeSpec(D.DEFAULT_SPEC);
  let note = blankNote();
  (function restore() {
    const fromLink = S.decode(location.hash.slice(1));
    const saved = fromLink && fromLink.c ? { spec: fromLink.c, note: fromLink } : store.get();
    if (!saved) return;
    spec = D.normalizeSpec(saved.spec);
    const n = S.clampNote(saved.note);
    note = { to: n.to, m: n.m, from: n.from, env: n.env, bg: bgOf(saved.note && saved.note.bg) };
  })();
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);

  const item = () => Object.assign({ c: spec }, note);
  const payload = () => {
    const q = D.quote(item(), S.clampNote);
    return q ? S.encode(q.item) : "";
  };

  // ---------- preview ----------
  const bouquet = Compose.bouquet(spec);
  const engine = (window.__engine = AsciiBloom.create($("preview"), Alive.options(bouquet, {
    bouquet,
    speed: 0.6,
    padding: 10,
    glow: 1.1,
    decorate: (P) => {
      if (S.hasNote(S.clampNote(note))) Flora.envelope(P, Object.assign({ color: note.env }, bouquet.envelopeAnchor));
    },
  })));
  let previewTimer = 0;
  function refreshPreview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      bouquet.set(spec);
      engine.rebuild();
    }, 180);
  }
  $("replay").addEventListener("click", () => engine.replay());

  // ---------- saved designs (this browser only) ----------
  const SAVED = "florist.saved", MAX_SAVED = 24;
  const saved = {
    list() {
      try {
        const v = JSON.parse(localStorage.getItem(SAVED) || "[]");
        return Array.isArray(v) ? v : [];
      } catch (e) {
        return [];
      }
    },
    set(v) {
      try {
        localStorage.setItem(SAVED, JSON.stringify(v));
        return true;
      } catch (e) {
        return false;
      }
    },
  };
  // "6 Rose, 3 Peony + Teddy bear"
  function designName(s) {
    const top = Object.entries(s.f).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([id, q]) => q + " " + D.FLOWER[id].name);
    const plush = D.GIFTS.find((g) => g.group === "plush" && s.g[g.id]);
    const other = Object.keys(s.f).length > 2 ? " …" : "";
    return top.join(", ") + other + (plush ? " + " + plush.name : "");
  }

  // ---------- product cards ----------
  const portraits = new Map();
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const card = e.target, key = card.dataset.kind + ":" + card.dataset.id;
      if (e.isIntersecting && !portraits.has(key)) {
        const entry = card.dataset.kind === "saved" && saved.list().find((x) => x.id === card.dataset.id);
        portraits.set(key, AsciiBloom.create(card.querySelector("canvas"), {
          bouquet: entry ? Compose.bouquet(entry.spec) : Compose.portrait(card.dataset.kind, card.dataset.id),
          speed: 0.45, glow: 0.7, stars: false, padding: 4, startDelay: 0.1, cellSize: 3,
        }));
      } else if (!e.isIntersecting && portraits.has(key)) {
        portraits.get(key).destroy();
        portraits.delete(key);
      }
    }
  }, { rootMargin: "160px" });

  function card(kind, x, inner) {
    const el = document.createElement("article");
    el.className = "item ascii-box";
    el.dataset.kind = kind;
    el.dataset.id = x.id;
    el.innerHTML = '<canvas aria-hidden="true"></canvas><h3></h3><p></p>' + inner;
    el.querySelector("h3").textContent = x.name;
    el.querySelector("p").textContent = x.blurb;
    io.observe(el);
    return el;
  }

  // flowers
  const filters = $("filters");
  [{ id: "all", name: "all" }].concat(D.CATEGORIES).forEach((c, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn";
    b.textContent = c.name.toLowerCase();
    b.dataset.cat = c.id;
    b.setAttribute("aria-pressed", String(i === 0));
    filters.append(b);
  });
  filters.addEventListener("click", (e) => {
    const b = e.target.closest("[data-cat]");
    if (!b) return;
    filters.querySelectorAll("[data-cat]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    $("flowers").querySelectorAll(".item").forEach((el) => (el.hidden = b.dataset.cat !== "all" && D.FLOWER[el.dataset.id].cat !== b.dataset.cat));
  });
  for (const f of D.FLOWERS) {
    const el = card("flower", f,
      `<div class="row"><span class="price">${D.money(f.price)} <small>/ stem</small></span>` +
      `<div class="stepper"><button class="btn" type="button" data-act="dec" aria-label="one less ${f.name}">−</button>` +
      `<output aria-live="polite">0</output><button class="btn" type="button" data-act="inc" aria-label="one more ${f.name}">+</button></div></div>`);
    $("flowers").append(el);
  }
  $("flowers").addEventListener("click", (e) => {
    const el = e.target.closest(".item");
    if (!el) return;
    const id = el.dataset.id, act = e.target.closest("[data-act]");
    const q = spec.f[id] || 0;
    if (act && act.dataset.act === "dec") setFlower(id, q - 1);
    else if (act || !q) setFlower(id, q + 1); // tapping the picture adds the first stem
  });
  function setFlower(id, q) {
    const f = Object.assign({}, spec.f);
    if (q > 0) f[id] = q;
    else delete f[id];
    const before = D.stemCount(spec);
    spec = D.normalizeSpec(Object.assign({}, spec, { f }));
    if (D.stemCount(spec) === before && q > (spec.f[id] || 0)) {
      flash(D.stemCount(spec) >= D.RULES.maxStems ? `${D.RULES.maxStems} stems is the most one bouquet can hold.` : `Up to ${D.RULES.maxPerFlower} of one flower.`);
    }
    changed();
  }

  // wrap, ribbon, shape: pick one
  const choose = (kind, key, list, host) => {
    for (const x of list) {
      const price = x.price ? D.money(x.price) : "included";
      host.append(card(kind, x, `<div class="row"><span class="price">${price}</span><button class="btn" type="button" data-pick aria-pressed="false">choose</button></div>`));
    }
    host.addEventListener("click", (e) => {
      const el = e.target.closest(".item");
      if (!el) return;
      const id = el.dataset.id;
      spec = D.normalizeSpec(Object.assign({}, spec, { [key]: spec[key] === id && key !== "s" ? "none" : id }));
      changed();
    });
  };
  choose("wrap", "w", D.WRAPS, $("wraps"));
  choose("ribbon", "r", D.RIBBONS, $("ribbons"));
  choose("shape", "s", D.SHAPES, $("shapes"));
  document.querySelectorAll("[data-none]").forEach((b) =>
    b.addEventListener("click", () => {
      spec = D.normalizeSpec(Object.assign({}, spec, { [b.dataset.none]: "none" }));
      changed();
    })
  );

  // gifts: pick a variant, tap again to remove. Plush friends: one at a time.
  for (const sec of D.GIFT_SECTIONS) {
    const head = document.createElement("div");
    head.className = "group-head";
    head.innerHTML = "<h2></h2>" + (sec.note ? '<span class="count"></span>' : "");
    head.querySelector("h2").textContent = sec.name;
    if (sec.note) head.querySelector(".count").textContent = sec.note;
    const grid = document.createElement("div");
    grid.className = "grid";
    $("gifts").append(head, grid);
    for (const g of D.GIFTS.filter((x) => x.sect === sec.id)) {
      const vs = g.variants.map((v) =>
        `<button class="btn" type="button" data-variant="${v.id}" aria-pressed="false">${g.variants.length > 1 ? v.name + " · " : "add · "}${D.money(v.price)}</button>`
      ).join("");
      grid.append(card("gift", g, `<div class="variants">${vs}</div>`));
    }
  }
  $("gifts").addEventListener("click", (e) => {
    const el = e.target.closest(".item");
    if (!el) return;
    const id = el.dataset.id, gift = D.GIFT[id];
    const btn = e.target.closest("[data-variant]");
    const v = btn ? btn.dataset.variant : spec.g[id] ? null : gift.variants[0].id;
    const g = Object.assign({}, spec.g);
    if (!v || g[id] === v) delete g[id];
    else {
      if (gift.group) for (const x of D.GIFTS) if (x.group === gift.group) delete g[x.id];
      g[id] = v;
    }
    spec = D.normalizeSpec(Object.assign({}, spec, { g }));
    changed();
  });

  // card (note)
  const form = $("note"), m = $("m");
  form.to.value = note.to;
  m.value = note.m;
  form.from.value = note.from;
  const countNote = () => ($("mcount").textContent = Array.from(m.value).length + " / " + S.LIMITS.m);
  m.addEventListener("input", () => {
    const cps = Array.from(m.value);
    if (cps.length > S.LIMITS.m) m.value = cps.slice(0, S.LIMITS.m).join("");
  });
  form.addEventListener("input", () => {
    note = Object.assign(note, { to: form.to.value, m: m.value, from: form.from.value });
    countNote();
    changed(true);
  });
  document.querySelectorAll("[data-env]").forEach((b) =>
    b.addEventListener("click", () => {
      note.env = b.dataset.env;
      changed();
    })
  );
  countNote();

  // backgrounds: painted behind the preview, and sent with the bouquet
  const paintBg = Backdrops.attach($("backdrop"), () => note.bg);
  for (const bd of D.BACKDROPS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn";
    b.dataset.bg = bd.id;
    b.textContent = bd.name.toLowerCase();
    b.addEventListener("click", () => {
      note.bg = bd.id;
      paintBg();
      changed(true);
    });
    $("bgs").append(b);
  }
  paintBg();

  function renderSaved() {
    const list = saved.list(), grid = $("saved");
    grid.querySelectorAll(".item").forEach((el) => {
      const key = "saved:" + el.dataset.id;
      if (portraits.has(key)) portraits.get(key).destroy();
      portraits.delete(key);
      io.unobserve(el);
    });
    grid.innerHTML = "";
    for (const e of list) {
      const s = D.normalizeSpec(e.spec);
      const when = new Date(e.at).toLocaleDateString(undefined, { month: "short", day: "numeric" });
      const el = card("saved", { id: e.id, name: e.name, blurb: when + " · " + D.money(D.priceSpec(s).total) },
        '<div class="row"><button class="btn" type="button" data-act="open">open</button><button class="btn quiet" type="button" data-act="remove">remove</button></div>');
      grid.append(el);
    }
    $("nosaved").hidden = list.length > 0;
    $("t-saved").textContent = list.length ? `saved (${list.length})` : "saved";
  }
  $("saved").addEventListener("click", (ev) => {
    const el = ev.target.closest(".item"), act = ev.target.closest("[data-act]");
    if (!el || !act) return;
    const list = saved.list(), entry = list.find((x) => x.id === el.dataset.id);
    if (!entry) return renderSaved();
    if (act.dataset.act === "remove") {
      saved.set(list.filter((x) => x !== entry));
      renderSaved();
      return;
    }
    spec = D.normalizeSpec(entry.spec);
    const n = S.clampNote(entry.note);
    note = { to: n.to, m: n.m, from: n.from, env: n.env, bg: bgOf(entry.note && entry.note.bg) };
    paintBg();
    form.to.value = note.to;
    m.value = note.m;
    form.from.value = note.from;
    countNote();
    changed();
    scrollTo({ top: 0, behavior: "smooth" });
    flash("Opened “" + entry.name + "”.");
  });
  function saveDesign() {
    if (!D.stemCount(spec)) return;
    const list = saved.list();
    const same = list.find((x) => JSON.stringify(x.spec) === JSON.stringify(spec) && JSON.stringify(x.note) === JSON.stringify(note));
    if (same) return flash("Already saved, under saved.");
    list.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: designName(spec), spec, note: Object.assign({}, note), at: Date.now() });
    if (!saved.set(list.slice(0, MAX_SAVED))) return flash("Couldn't save in this browser.");
    renderSaved();
    flash(list.length > MAX_SAVED ? `Saved ✓ (only the newest ${MAX_SAVED} are kept).` : "Saved ✓ Find it under saved.");
  }
  $("save").addEventListener("click", saveDesign);
  $("barSave").addEventListener("click", saveDesign);

  // ---------- tabs ----------
  const tabs = Array.from(document.querySelectorAll(".tab"));
  function selectTab(t, focus) {
    tabs.forEach((x) => {
      const on = x === t;
      x.setAttribute("aria-selected", String(on));
      x.tabIndex = on ? 0 : -1;
      $(x.getAttribute("aria-controls")).hidden = !on;
    });
    if (focus) t.focus();
  }
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => selectTab(t));
    t.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (d) selectTab(tabs[(i + d + tabs.length) % tabs.length], true);
    });
  });
  selectTab(tabs[0]);

  // ---------- summary ----------
  let flashTimer = 0;
  function flash(msg) {
    $("hint").textContent = msg;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(render, 3500);
  }

  function render() {
    const stems = D.stemCount(spec);
    const p = D.priceSpec(spec);
    // cards
    document.querySelectorAll('[data-kind="flower"]').forEach((el) => {
      const q = spec.f[el.dataset.id] || 0;
      el.classList.toggle("on", q > 0);
      el.querySelector("output").textContent = q;
      el.querySelector('[data-act="dec"]').disabled = !q;
      el.querySelector('[data-act="inc"]').disabled = stems >= D.RULES.maxStems || q >= D.RULES.maxPerFlower;
    });
    for (const [kind, key] of [["wrap", "w"], ["ribbon", "r"], ["shape", "s"]]) {
      document.querySelectorAll(`[data-kind="${kind}"]`).forEach((el) => {
        const on = spec[key] === el.dataset.id;
        el.classList.toggle("on", on);
        const b = el.querySelector("[data-pick]");
        b.setAttribute("aria-pressed", String(on));
        b.textContent = on ? "chosen ✓" : "choose";
      });
    }
    document.querySelectorAll("[data-none]").forEach((b) => b.setAttribute("aria-pressed", String(spec[b.dataset.none] === "none")));
    document.querySelectorAll('[data-kind="gift"]').forEach((el) => {
      const v = spec.g[el.dataset.id];
      el.classList.toggle("on", !!v);
      el.querySelectorAll("[data-variant]").forEach((b) => {
        const on = b.dataset.variant === v;
        b.setAttribute("aria-pressed", String(on));
        if (D.GIFT[el.dataset.id].variants.length === 1) b.textContent = (on ? "added ✓ · " : "add · ") + D.money(D.GIFT[el.dataset.id].variants[0].price);
      });
    });
    document.querySelectorAll("[data-env]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.env === note.env)));
    document.querySelectorAll("[data-bg]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.bg === note.bg)));

    // lines
    const ul = $("lines");
    ul.innerHTML = "";
    const li = (label, amount, remove, extra) => {
      const el = document.createElement("li");
      el.innerHTML = '<span class="what"></span><span class="amt"></span>';
      el.querySelector(".what").textContent = label;
      el.querySelector(".amt").textContent = amount;
      if (remove) {
        const x = document.createElement("button");
        x.type = "button";
        x.className = "x";
        x.textContent = "✕";
        x.setAttribute("aria-label", "remove " + (extra || label));
        x.addEventListener("click", remove);
        el.append(x);
      } else el.append(document.createElement("span"));
      ul.append(el);
    };
    if (!p.lines.some((l) => l.kind === "flower")) {
      const el = document.createElement("li");
      el.className = "none";
      el.textContent = "no flowers yet";
      ul.append(el);
    }
    for (const l of p.lines) {
      const label = l.kind === "flower" ? `${l.qty} × ${l.name}` : l.name;
      const remove = () => {
        const s = Object.assign({}, spec);
        if (l.kind === "flower") s.f = Object.assign({}, s.f, { [l.id]: 0 });
        if (l.kind === "wrap") s.w = "none";
        if (l.kind === "ribbon") s.r = "none";
        if (l.kind === "shape") s.s = "round";
        if (l.kind === "gift") s.g = Object.assign({}, s.g, { [l.id]: null });
        spec = D.normalizeSpec(s);
        changed();
      };
      li(label, D.money(l.amount), remove, l.name);
    }
    const n = S.clampNote(note);
    if (S.hasNote(n)) {
      li("Card" + (n.to ? " for " + n.to : ""), "free", () => {
        note = Object.assign(blankNote(), { env: note.env, bg: note.bg });
        form.reset();
        countNote();
        changed();
      }, "card");
    }
    $("stems").textContent = `${stems} / ${D.RULES.maxStems} stems`;
    // the sum of the lines shown, even before the first flower (the wrap is priced too)
    const total = D.money(p.total);
    $("total").textContent = total;
    $("barTotal").textContent = total;
    const free = (window.FLORIST_CONFIG || {}).freeLinks;
    $("buy").textContent = $("barBuy").textContent = stems ? "get the link · " + (free ? "free" : total) : "get the link";
    $("buy").disabled = $("barBuy").disabled = $("look").disabled = $("save").disabled = $("barSave").disabled = !stems;
    $("empty").hidden = !!stems;
    if (!flashTimer) $("hint").textContent = stems ? "" : "Add at least one flower to send it.";
    flashTimer = 0;
  }

  let lastShape = JSON.stringify(spec), lastEnv = "";
  function changed(textOnly) {
    store.set({ spec, note });
    render();
    const key = JSON.stringify(spec);
    const env = S.hasNote(S.clampNote(note)) ? note.env : "";
    if (key !== lastShape || env !== lastEnv) {
      lastShape = key;
      lastEnv = env;
      refreshPreview();
    } else if (!textOnly) refreshPreview();
  }

  // ---------- actions ----------
  $("look").addEventListener("click", () => {
    const pl = payload();
    if (pl) window.open(S.itemLink(pl, "", location.href), "_blank", "noopener");
  });
  const buy = () => {
    const pl = payload();
    if (pl) location.href = "checkout.html#" + pl;
  };
  $("buy").addEventListener("click", buy);
  $("barBuy").addEventListener("click", buy);
  $("reset").addEventListener("click", () => {
    spec = D.normalizeSpec(D.DEFAULT_SPEC);
    note = blankNote();
    paintBg();
    form.reset();
    countNote();
    changed();
  });

  if ((window.FLORIST_CONFIG || {}).freeLinks) $("freenote").textContent = " Right now sending is free too, while we test.";
  lastEnv = S.hasNote(S.clampNote(note)) ? note.env : "";
  renderSaved();
  render();
  window.__shop = { get spec() { return spec; }, get note() { return note; } };
})();
