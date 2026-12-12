/* ascii florist: site footer. Fills the Instagram link from js/config.js. */
(function () {
  const ig = ((window.FLORIST_CONFIG || {}).instagram || "").replace(/^@/, "");
  document.querySelectorAll("[data-ig]").forEach((a) => {
    if (ig) a.href = "https://instagram.com/" + encodeURIComponent(ig);
    else a.remove();
  });
})();
