/* Ordered list of bouquets shown in the gallery, with a safe lookup. */
(function (root) {
  "use strict";
  const ORDER = ["money-bouquet", "juliet-cascade", "blush-lilies", "white-lilies", "garden-mix", "pink-lily", "red-roses", "spider-lily", "tulips"];
  function get(id) {
    const all = root.BOUQUETS || {};
    return all[id] || all["white-lilies"];
  }
  root.Catalog = { ORDER, get };
})(typeof window !== "undefined" ? window : globalThis);
