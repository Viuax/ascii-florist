/* Checkout: review the item, pay, then show the signed link. */
(function () {
  "use strict";
  const D = ShopData, S = FlowerShare;
  const CFG = window.FLORIST_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const show = (id) => document.querySelectorAll(".state").forEach((s) => (s.hidden = s.id !== id));

  async function api(path, opts) {
    const r = await fetch(String(CFG.api).replace(/\/$/, "") + path, Object.assign({ headers: { "content-type": "application/json" } }, opts));
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(data.error || "request failed"), { status: r.status });
    return data;
  }

  function fail(msg) {
    $("title").textContent = "Something went wrong";
    $("errtext").textContent = msg;
    show("s-error");
  }

  let engine = null;
  function preview(item, note) {
    if (item.bg) Backdrops.attach($("backdrop"), () => item.bg)();
    const b = item.c ? Compose.bouquet(item.c) : Catalog.get(item.b);
    if (engine) engine.destroy();
    engine = AsciiBloom.create($("preview"), Alive.options(b, {
      bouquet: b, speed: 0.6, padding: 8, stars: false,
      fitWidth: !item.c && b.width > b.height ? 0.9 : 1,
      decorate: note ? (P) => Flora.envelope(P, Object.assign({ color: note.env }, b.envelopeAnchor)) : null,
    }));
    return b;
  }

  function lineName(l) {
    if (l.kind === "ready") return Catalog.get(l.id).name + " (ready-made)";
    return l.kind === "flower" ? `${l.qty} × ${l.name}` : l.name;
  }
  function renderLines(lines, total) {
    const ul = $("lines");
    ul.innerHTML = "";
    for (const l of lines) {
      const li = document.createElement("li");
      li.innerHTML = '<span></span><span class="amt"></span>';
      li.firstChild.textContent = lineName(l);
      li.lastChild.textContent = D.money(l.amount);
      ul.append(li);
    }
    $("total").textContent = D.money(total);
  }

  // ---------- returning from payment: ?order=<id> ----------
  const orderId = new URLSearchParams(location.search).get("order");
  let tries = 0, pollTimer = 0;
  async function check() {
    clearTimeout(pollTimer);
    let o;
    try {
      o = await api("/orders/" + encodeURIComponent(orderId));
    } catch (e) {
      return fail(e.status === 404 ? "We couldn't find that order. It may have expired." : "We couldn't reach the payment service. Check your connection and try again.");
    }
    const item = S.decode(o.payload) || {};
    const note = S.clampNote(item);
    if (!engine) preview(item, S.hasNote(note) ? note : null);
    if (o.status === "paid") return showLink(o.url || S.itemLink(o.payload, o.sig, location.href), item, true);
    $("title").textContent = "Waiting for payment";
    $("payagain").href = o.payUrl || "#";
    $("payagain").hidden = !o.payUrl;
    show("s-wait");
    if (++tries < 60) pollTimer = setTimeout(check, 2500);
    else $("waittext").classList.remove("wait");
  }

  function showLink(link, item, paid) {
    const note = S.clampNote(item || {});
    $("kicker").textContent = "sent ✓";
    $("title").textContent = note.to ? "Flowers for " + note.to : "Your bouquet is ready";
    $("url").textContent = link;
    $("open").href = link;
    $("share").hidden = !navigator.share;
    $("share").onclick = () => navigator.share({ title: note.to ? "flowers for " + note.to : "flowers for you", url: link }).catch(() => {});
    $("copy").onclick = async (e) => {
      try {
        await navigator.clipboard.writeText(link);
      } catch (err) {
        const r = document.createRange();
        r.selectNodeContents($("url"));
        getSelection().removeAllRanges();
        getSelection().addRange(r);
        document.execCommand("copy");
      }
      e.target.textContent = "copied ✓";
    };
    $("back").href = "shop.html";
    $("back").textContent = "← shop";
    $("paidtext").textContent = paid ? "Paid, thank you. Here is your link. Send it any way you like." : "Here is your link. Send it any way you like.";
    $("keephint").textContent = paid ? "Keep this link: it's the only copy. This page also shows it again for 90 days." : "Keep this link: it's the only copy.";
    show("s-paid");
  }

  if (orderId) {
    $("check").addEventListener("click", () => {
      tries = 0;
      $("waittext").classList.add("wait");
      check();
    });
    if (!CFG.api) return fail("Payments aren't connected on this copy of the site.");
    check();
    return;
  }

  // ---------- review: checkout.html#<payload> ----------
  const raw = S.decode(location.hash.slice(1));
  const q = D.quote(raw, S.clampNote);
  if (!q) return fail("There's nothing to check out yet. Build a bouquet or choose one first.");
  const item = q.item;
  const note = S.clampNote(item);
  const hasNote = S.hasNote(note);
  const payload = S.encode(item);
  const b = preview(item, hasNote ? note : null);

  $("title").textContent = item.c ? "Your bouquet" : b.name;
  renderLines(q.lines, q.total);
  $("look").href = S.itemLink(payload, "", location.href);
  const editHref = item.c ? "shop.html#" + payload : "send.html?b=" + item.b + "#" + payload;
  $("back").href = editHref;
  $("addnote").href = item.c ? editHref : editHref;
  $("notecard").hidden = !hasNote;
  $("nonote").hidden = hasNote;
  if (hasNote) {
    $("n-to").textContent = note.to ? "for " + note.to : "";
    $("n-m").textContent = note.m;
    $("n-from").textContent = note.from ? "— " + note.from : "";
  }
  $("pay").textContent = "pay " + D.money(q.total);
  if (CFG.freeLinks) {
    $("pay").textContent = "get the link · free";
    $("payhint").textContent = "Free while we're testing (normally " + D.money(q.total) + ").";
    show("s-review");
    $("pay").addEventListener("click", async () => {
      // With the link service connected, hand out a short link; without it, the long ?d= link.
      if (!CFG.api) return showLink(S.itemLink(payload, "", location.href), item, false);
      const btn = $("pay");
      btn.disabled = true;
      btn.textContent = "making your link…";
      try {
        const r = await api("/links", { method: "POST", body: JSON.stringify({ payload }) });
        showLink(r.url, item, false);
      } catch (e) {
        btn.disabled = false;
        btn.textContent = "get the link · free";
        $("payhint").textContent = "We couldn't make the link. Please try again.";
      }
    });
    return;
  }
  if (!CFG.api) {
    $("pay").disabled = true;
    $("payhint").textContent = "Payments are being set up. You can still preview it.";
  }
  show("s-review");

  $("pay").addEventListener("click", async () => {
    const btn = $("pay");
    btn.disabled = true;
    btn.textContent = "opening payment…";
    try {
      const o = await api("/orders", { method: "POST", body: JSON.stringify({ payload }) });
      location.href = o.payUrl;
    } catch (e) {
      btn.disabled = false;
      btn.textContent = "pay " + D.money(q.total);
      $("payhint").textContent = e.status === 501 ? "Payments are being set up. Please try again soon." : "We couldn't start the payment. Please try again.";
    }
  });
})();
