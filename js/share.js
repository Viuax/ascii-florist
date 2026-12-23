/*
 * The note travels in the URL hash (after #), base64url-encoded, so it
 * isn't spelled out in link previews and is never sent to the server.
 */
(function (root) {
  "use strict";

  const LIMITS = { to: 40, m: 150, from: 40 };
  const ENV_COLORS = ["cream", "pink", "sage", "blue"];

  function encode(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let bin = "";
    bytes.forEach((b) => (bin += String.fromCharCode(b)));
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function decode(str) {
    if (!str) return null;
    try {
      let s = str.replace(/-/g, "+").replace(/_/g, "/");
      while (s.length % 4) s += "=";
      const bin = atob(s);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      const obj = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
      return obj && typeof obj === "object" && !Array.isArray(obj) ? obj : null;
    } catch (e) {
      return null;
    }
  }

  // Trim and cut by code points so emoji are never split in half.
  const cut = (v, n) => Array.from(String(v == null ? "" : v).trim()).slice(0, n).join("");

  function clampNote(note) {
    const n = note || {};
    return {
      to: cut(n.to, LIMITS.to),
      m: cut(n.m, LIMITS.m),
      from: cut(n.from, LIMITS.from),
      env: ENV_COLORS.includes(n.env) ? n.env : "cream",
    };
  }

  const hasNote = (note) => !!(note && (note.to || note.m || note.from));

  function readNote(hash) {
    const raw = decode(hash);
    if (!raw) return null;
    const note = clampNote(raw);
    return hasNote(note) ? note : null;
  }

  // Build a link to bloom.html for a bouquet id and an optional note.
  function makeLink(bouquetId, note, baseHref) {
    const url = new URL("bloom.html", baseHref || location.href);
    url.search = "";
    url.searchParams.set("b", bouquetId);
    const n = clampNote(note);
    if (!hasNote(n)) {
      url.hash = "";
      return url.toString();
    }
    const out = {};
    for (const k of ["to", "m", "from"]) if (n[k]) out[k] = n[k];
    if (n.env !== "cream") out.env = n.env;
    url.hash = encode(out);
    return url.toString();
  }

  /*
   * Item links (shop). The whole item, {b: readyId} or {c: spec} plus the
   * note fields, travels in the hash. A paid link carries a signature:
   *   <short link>/<code>          what people send (bloom.html?k=<code>)
   *   bloom.html?d=<payload>.<sig> signed, without a short link
   *   bloom.html?d=<payload>       preview
   * Older bloom.html#<payload> and bloom.html?b=<id>#<note> links still read.
   */
  const isItem = (o) => !!(o && (typeof o.b === "string" || (o.c && typeof o.c === "object")));

  // Never puts data after "#": Instagram turns that into a hashtag.
  function itemLink(payload, sig, baseHref) {
    const url = new URL("bloom.html", baseHref || location.href);
    url.hash = "";
    url.search = "?d=" + (sig ? payload + "." + sig : payload);
    return url.toString();
  }

  // -> {item, note, payload, sig}, {code} for a short link, or null
  function parseLink(hash, search) {
    const q = new URLSearchParams(search || "");
    if (q.get("k")) return { code: q.get("k") };
    const h = q.get("d") != null ? q.get("d") : String(hash || "").replace(/^#/, "");
    const [payload, sig] = h.split(".");
    const obj = decode(payload);
    if (isItem(obj)) {
      const note = clampNote(obj);
      return { item: obj, note: hasNote(note) ? note : null, payload, sig: sig || "" };
    }
    const b = q.get("b");
    if (b) return { item: { b }, note: readNote(h), payload: "", sig: "" };
    return null;
  }

  const b64urlBytes = (s) => {
    let t = String(s).replace(/-/g, "+").replace(/_/g, "/");
    while (t.length % 4) t += "=";
    return Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
  };

  // ECDSA P-256 / SHA-256 over the payload text. publicKey: base64url raw point.
  async function verify(payload, sig, publicKey) {
    if (!payload || !sig || !publicKey) return false;
    try {
      const subtle = (root.crypto || {}).subtle;
      if (!subtle) return false;
      const key = await subtle.importKey("raw", b64urlBytes(publicKey), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
      return await subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, b64urlBytes(sig), new TextEncoder().encode(payload));
    } catch (e) {
      return false;
    }
  }

  root.FlowerShare = {
    LIMITS, ENV_COLORS, encode, decode, clampNote, hasNote, readNote, makeLink,
    isItem, itemLink, parseLink, verify, b64urlBytes,
  };
})(typeof window !== "undefined" ? window : globalThis);
