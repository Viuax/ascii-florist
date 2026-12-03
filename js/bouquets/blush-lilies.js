/*
 * Bouquet: Blush Lilies & Roses (from the owner's reference photo)
 * Three pink stargazer lilies, pink garden roses and baby's breath in a
 * white-and-pink fan wrap with a long pink satin bow. Composed from the
 * shop's parts, so it's built the first time it's needed (after compose.js).
 */
(function () {
  "use strict";
  const BOUQUETS = (window.BOUQUETS = window.BOUQUETS || {});
  const SPEC = { f: { lily: 3, "pink-rose": 7, "babys-breath": 5, eucalyptus: 2 }, w: "pearl", r: "silk", s: "round" };
  let made = null;
  Object.defineProperty(BOUQUETS, "blush-lilies", {
    enumerable: true,
    configurable: true,
    get() {
      if (!made) {
        made = window.Compose.bouquet(SPEC);
        Object.assign(made, { id: "blush-lilies", name: "Blush Lilies & Roses", blurb: "pink stargazers, garden roses, baby's breath", seed: 2211 });
      }
      return made;
    },
  });
})();
