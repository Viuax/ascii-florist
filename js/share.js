/*
 * The note travels in the URL hash (after #), base64url-encoded, so it
 * isn't spelled out in link previews and is never sent to the server.
 */
(function (root) {
  "use strict";

  const LIMITS = { to: 40, m: 150, from: 40 };
  const ENV_COLORS = ["cream", "pink", "sage"];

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

  root.FlowerShare = { LIMITS, ENV_COLORS, encode, decode, clampNote, hasNote, readNote, makeLink };
})(typeof window !== "undefined" ? window : globalThis);
