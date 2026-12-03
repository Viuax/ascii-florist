/*
 * Music: a record in the bottom right corner that plays a bouquet's music.
 *   Music.mount({ src, cover, title })
 * A black vinyl with the cover as its centre label. The music starts as the
 * page opens: at once where the browser allows it, otherwise with the
 * visitor's first tap, click or key anywhere on the page (browsers don't let
 * a page make sound before that). While it plays the record turns and music
 * notes rise from every side of it, more of them when the music swells (read
 * from the sound itself). Tap the record to pause: it stops where it is; tap
 * again to play. With reduced motion it plays but doesn't turn and no notes fly.
 * credit: a line shown when the record is hovered or focused (e.g. the music's licence).
 */
(function (root) {
  "use strict";
  const NOTES = ["♪", "♫", "♩", "♬", "𝅘𝅥𝅮"];
  // colours from the painting and the bouquet: gold, cornflower, cream, apricot, blush
  const INKS = ["#f2c84b", "#8fb4ec", "#fff4dc", "#f3a86a", "#f4c4cc", "#cfe0ff"];
  const CSS = `
.music { position: fixed; right: max(16px, env(safe-area-inset-right)); bottom: max(16px, env(safe-area-inset-bottom)); z-index: 4;
  width: 76px; height: 76px; padding: 0; border: 0; border-radius: 50%; background: none; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.music:focus-visible { outline: 1px dashed var(--accent, #f3a3c4); outline-offset: 4px; }
.music .disc { position: absolute; inset: 0; border-radius: 50%;
  background:
    radial-gradient(circle, transparent 0 21%, rgba(255,255,255,.06) 21.5% 22.5%, transparent 23%),
    repeating-radial-gradient(circle, #111 0 1.2px, #1c1c1c 1.6px 2.4px),
    #111;
  box-shadow: 0 0 0 1px rgba(255,255,255,.08), 0 6px 22px rgba(0,0,0,.7);
  animation: music-spin 3.4s linear infinite; animation-play-state: paused; }
.music .disc::before { content: ""; position: absolute; inset: 0; border-radius: 50%;
  background: conic-gradient(from 30deg, transparent 0 8%, rgba(255,255,255,.16) 13%, transparent 19% 50%, rgba(255,255,255,.12) 56%, transparent 62%); }
.music .label { position: absolute; inset: 29%; border-radius: 50%; background: #c9a24e center / cover no-repeat;
  box-shadow: 0 0 0 1px rgba(0,0,0,.6); }
.music .label::after { content: ""; position: absolute; left: 50%; top: 50%; width: 9%; height: 9%; margin: -4.5% 0 0 -4.5%; border-radius: 50%; background: #0b0b0b; }
.music.on .disc { animation-play-state: running; }
.music .hint { position: absolute; right: 0; bottom: calc(100% + 8px); white-space: nowrap; font: 11px/1.3 var(--mono, monospace); color: #cfcdc3;
  text-shadow: 0 0 8px #000; opacity: 0; transition: opacity .4s; pointer-events: none; }
.music:hover .hint, .music:focus-visible .hint, .music.missing .hint { opacity: 1; }
.music-notes { position: fixed; z-index: 3; pointer-events: none; }
@keyframes music-spin { to { transform: rotate(360deg); } }
@media (max-width: 600px) { .music { width: 62px; height: 62px; } }
@media (prefers-reduced-motion: reduce) { .music .disc { animation: none; } }`;

  function mount(m) {
    if (!m || !m.src || document.querySelector(".music")) return null;
    const reduce = !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.append(style);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "music";
    btn.setAttribute("aria-pressed", "false");
    btn.setAttribute("aria-label", "Play music: " + (m.title || "music"));
    btn.innerHTML = '<span class="disc"><span class="label"></span></span><span class="hint"></span>';
    if (m.cover) btn.querySelector(".label").style.backgroundImage = `url("${m.cover}")`;
    const hint = btn.querySelector(".hint");
    hint.textContent = "♪ " + (m.title || "play") + (m.credit ? " · " + m.credit : "");
    document.body.append(btn);

    const audio = new Audio();
    audio.src = m.src;
    audio.loop = true;
    audio.preload = "auto";

    // notes fly on a canvas round the record
    const cv = document.createElement("canvas");
    cv.className = "music-notes";
    cv.setAttribute("aria-hidden", "true");
    document.body.append(cv);
    const x = cv.getContext("2d");
    const SPAN = 150; // how far notes travel out from the record's edge
    let box = null, dpr = 1;
    function place() {
      const r = btn.getBoundingClientRect();
      dpr = Math.min(root.devicePixelRatio || 1, 2);
      box = { cx: r.left + r.width / 2, cy: r.top + r.height / 2, r: r.width / 2 };
      const L = box.cx - box.r - SPAN, T = box.cy - box.r - SPAN, S = (box.r + SPAN) * 2;
      Object.assign(cv.style, { left: L + "px", top: T + "px", width: S + "px", height: S + "px" });
      cv.width = Math.round(S * dpr);
      cv.height = Math.round(S * dpr);
      box.o = box.r + SPAN; // centre within the canvas
    }
    place();
    root.addEventListener("resize", place);

    // how loud the music is right now (0..1), when the browser lets us listen
    let analyser = null, bins = null;
    function listen() {
      if (analyser || !(root.AudioContext || root.webkitAudioContext)) return;
      try {
        const ac = new (root.AudioContext || root.webkitAudioContext)();
        const srcNode = ac.createMediaElementSource(audio);
        analyser = ac.createAnalyser();
        analyser.fftSize = 256;
        bins = new Uint8Array(analyser.frequencyBinCount);
        srcNode.connect(analyser);
        analyser.connect(ac.destination);
        if (ac.state === "suspended") ac.resume();
      } catch (e) {
        analyser = null;
      }
    }
    const level = () => {
      if (!analyser) return 0.5;
      analyser.getByteFrequencyData(bins);
      let s = 0;
      for (let i = 2; i < 48; i++) s += bins[i];
      return Math.min(1, s / (46 * 160));
    };

    const notes = [];
    let playing = false, raf = 0, last = 0, due = 0, prevLevel = 0;
    function spawn(t, lift) {
      // from any side of the record, each its own note, colour, size and path
      const a = Math.random() * Math.PI * 2;
      notes.push({
        a, born: t, life: 2.4 + Math.random() * 1.8, ch: NOTES[Math.floor(Math.random() * NOTES.length)],
        ink: INKS[Math.floor(Math.random() * INKS.length)], size: 13 + Math.random() * 10 + lift * 8,
        speed: 34 + Math.random() * 30 + lift * 30, curl: (Math.random() - 0.5) * 1.4, sway: 0.6 + Math.random() * 1.4, ph: Math.random() * 6.28,
        tilt: (Math.random() - 0.5) * 0.6,
      });
    }
    function frame(now) {
      const t = now / 1000, dt = last ? Math.min(0.1, t - last) : 0;
      last = t;
      if (playing && !reduce) {
        // a steady stream, and a little burst when the music swells
        const lv = level(), swell = Math.max(0, lv - prevLevel);
        prevLevel = prevLevel * 0.9 + lv * 0.1;
        if (t > due) {
          spawn(t, lv);
          due = t + 0.2 - 0.12 * lv + Math.random() * 0.12;
        }
        if (swell > 0.12 && notes.length < 40) for (let i = 0; i < 3; i++) spawn(t, lv);
      }
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.clearRect(0, 0, cv.width, cv.height);
      x.textAlign = "center";
      x.textBaseline = "middle";
      for (let i = notes.length - 1; i >= 0; i--) {
        const n = notes[i], age = t - n.born, u = age / n.life;
        if (u >= 1) {
          notes.splice(i, 1);
          continue;
        }
        // out from the edge, curling a little and swaying like a melody line
        const d = box.r + 4 + n.speed * age;
        const a = n.a + n.curl * u;
        const side = Math.sin(age * 3 * n.sway + n.ph) * 6;
        const px = box.o + Math.cos(a) * d - Math.sin(a) * side, py = box.o + Math.sin(a) * d + Math.cos(a) * side - 10 * age;
        x.globalAlpha = Math.min(1, age * 3) * (1 - u) * (1 - u * 0.3);
        x.save();
        x.translate(px, py);
        x.rotate(n.tilt + Math.sin(age * 2 + n.ph) * 0.25);
        x.font = `${n.size}px "Noto Music", "Segoe UI Symbol", "Apple Symbols", serif`;
        x.shadowColor = n.ink;
        x.shadowBlur = 8;
        x.fillStyle = n.ink;
        x.fillText(n.ch, 0, 0);
        x.restore();
      }
      x.globalAlpha = 1;
      if (playing || notes.length) raf = requestAnimationFrame(frame);
      else last = 0;
    }

    function setOn(on) {
      playing = on;
      btn.classList.toggle("on", on);
      btn.setAttribute("aria-pressed", String(on));
      btn.setAttribute("aria-label", (on ? "Pause music: " : "Play music: ") + (m.title || "music"));
      if (on) {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(frame);
      }
    }
    let paused = false; // the visitor paused it: don't start it again for them
    const failed = () => {
      btn.classList.add("missing");
      hint.textContent = "the music couldn't play";
      setTimeout(() => btn.classList.remove("missing"), 2500);
    };
    const play = (gesture) => {
      // listening to the sound needs a tap first, or it would play silently
      if (gesture) listen();
      return audio.play().then(() => setOn(true));
    };
    // start as the page opens; if the browser holds the sound back, start on the first interaction
    const GESTURES = ["pointerdown", "keydown", "touchend"];
    let unlocking = false;
    const unlock = (e) => {
      GESTURES.forEach((g) => document.removeEventListener(g, unlock, true));
      if (playing || paused) return;
      if (e && btn.contains(e.target)) unlocking = true; // this tap is on the record: it starts it, not toggles it
      play(true).catch(failed);
    };
    play(false).catch((e) => {
      if (e && e.name === "NotAllowedError") GESTURES.forEach((g) => document.addEventListener(g, unlock, true));
      else failed();
    });
    btn.addEventListener("click", () => {
      if (unlocking) {
        unlocking = false;
        return;
      }
      if (playing) {
        paused = true;
        audio.pause();
        setOn(false);
        return;
      }
      paused = false;
      play(true).catch(failed);
    });
    audio.addEventListener("pause", () => playing && setOn(false));
    return { button: btn, audio };
  }

  root.Music = { mount };
})(typeof window !== "undefined" ? window : globalThis);
