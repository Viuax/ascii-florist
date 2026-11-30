/*
 * Letter: the note card that opens out of the envelope.
 * The card's frame forms from characters that fly out of the envelope,
 * then the note types itself out.
 */
(function () {
  "use strict";
  const GLYPHS = "─│┌┐└┘.:*+'";
  let layer = null, resolveOpen = null, timers = [];

  const later = (fn, ms) => timers.push(setTimeout(fn, ms));

  function close() {
    timers.forEach(clearTimeout);
    timers = [];
    if (layer) layer.remove();
    layer = null;
    document.removeEventListener("keydown", onKey);
    if (resolveOpen) resolveOpen();
    resolveOpen = null;
  }
  function onKey(e) {
    if (e.key === "Escape") close();
  }

  function open(note, origin) {
    close();
    return new Promise((resolve) => {
      resolveOpen = resolve;
      layer = document.createElement("div");
      layer.className = "letter-layer";
      layer.innerHTML =
        '<div class="letter ascii-box" id="letter" role="dialog" aria-label="Your note">' +
        '<div class="letter-to serif"></div><div class="letter-msg"></div><div class="letter-from"></div>' +
        '<button class="btn letter-close" type="button">close</button></div>';
      document.body.append(layer);
      const card = layer.querySelector(".letter");
      const parts = [
        [card.querySelector(".letter-to"), note.to ? "for " + note.to : ""],
        [card.querySelector(".letter-msg"), note.m || ""],
        [card.querySelector(".letter-from"), note.from ? "— " + note.from : ""],
      ];
      // Lay out the full text invisibly so the card has its final size.
      parts.forEach(([el, text]) => {
        el.hidden = !text;
        el.innerHTML = "";
        const typed = document.createElement("span");
        const rest = document.createElement("span");
        rest.className = "letter-rest";
        rest.textContent = text;
        el.append(typed, rest);
      });

      layer.addEventListener("click", (e) => {
        if (e.target === layer || e.target.classList.contains("letter-close")) close();
      });
      document.addEventListener("keydown", onKey);

      // Frame characters fly from the envelope to the card's edge.
      const r = card.getBoundingClientRect();
      const fly = document.createElement("div");
      fly.className = "letter-fly";
      layer.append(fly);
      const per = r.width + r.height;
      const n = Math.max(24, Math.min(90, Math.round(per / 14)));
      for (let i = 0; i < n; i++) {
        const d = (i / n) * 2 * per;
        let x, y;
        if (d < r.width) { x = r.left + d; y = r.top; }
        else if (d < per) { x = r.right; y = r.top + d - r.width; }
        else if (d < per + r.width) { x = r.right - (d - per); y = r.bottom; }
        else { x = r.left; y = r.bottom - (d - per - r.width); }
        const s = document.createElement("span");
        s.textContent = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        s.style.left = x + "px";
        s.style.top = y + "px";
        s.style.transform = `translate(${origin.x - x}px, ${origin.y - y}px)`;
        s.style.transitionDelay = Math.round(Math.random() * 180) + "ms";
        fly.append(s);
      }
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          layer.classList.add("open");
          fly.querySelectorAll("span").forEach((s) => (s.style.transform = "translate(0,0)"));
        })
      );
      later(() => {
        card.classList.add("formed");
        fly.classList.add("gone");
      }, 760);

      // Type the note out, one character at a time.
      let pi = 0, ci = 0;
      const step = () => {
        while (pi < parts.length && !parts[pi][1]) pi++;
        if (pi >= parts.length) return resolve();
        const [el, text] = parts[pi];
        const cps = Array.from(text);
        ci++;
        el.firstChild.textContent = cps.slice(0, ci).join("");
        el.lastChild.textContent = cps.slice(ci).join("");
        if (ci >= cps.length) {
          pi++;
          ci = 0;
          later(step, 260);
        } else later(step, 40);
      };
      later(step, 900);
    });
  }

  window.Letter = { open, close };
})();
