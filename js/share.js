/*
 * The note travels in the URL hash (after #), base64url-encoded, so it
 * isn't spelled out in link previews and is never sent to the server.
 */
(function () {
  "use strict";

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
      const obj = JSON.parse(new TextDecoder().decode(bytes));
      return obj && typeof obj === "object" ? obj : null;
    } catch (e) {
      return null;
    }
  }

  // Build a link to bloom.html for a bouquet id and an optional note.
  function makeLink(bouquetId, note, baseHref) {
    const url = new URL("bloom.html", baseHref || location.href);
    url.search = "";
    url.searchParams.set("b", bouquetId);
    const clean = {};
    for (const k of ["to", "m", "from"]) {
      const v = (note && note[k] ? String(note[k]) : "").trim();
      if (v) clean[k] = v;
    }
    url.hash = Object.keys(clean).length ? encode(clean) : "";
    return url.toString();
  }

  window.FlowerShare = { encode, decode, makeLink };
})();
