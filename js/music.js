/*
 * Music: a record in the bottom right corner that plays a bouquet's music.
 *   Music.mount({ src, cover, title, credit, corner, beside, keep })
 *     corner: "bottom-right" (default) or "top-left"
 *     beside: an element (or selector): a small record sits just after it instead
 *     keep:   a name: where the song had got to (and whether it was paused) is
 *             kept while the visitor moves between pages, and it carries on
 *             from there on the next page
 *     youtube: { id, title, credit }: that song plays in YouTube's own player,
 *             in the middle of a big record that plays and pauses it; src is the fallback
 *   Music.site()   the shop's own music, beside the "ascii florist" title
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
.music-notes { position: fixed; right: auto; bottom: auto; z-index: 3; pointer-events: none; background: transparent !important; }
@keyframes music-spin { to { transform: rotate(360deg); } }
.music.tl { right: auto; bottom: auto; left: max(16px, env(safe-area-inset-left)); top: max(16px, env(safe-area-inset-top)); }
.music.tl .hint { right: auto; bottom: auto; left: 0; top: calc(100% + 8px); }
.music.small { position: relative; right: auto; bottom: auto; display: inline-block; vertical-align: middle; flex: none;
  width: 24px; height: 24px; margin-left: 8px; pointer-events: auto; z-index: 3; }
.music.small .disc { box-shadow: 0 0 0 1px rgba(255,255,255,.12), 0 2px 8px rgba(0,0,0,.7); }
.music.small .hint { right: 0; bottom: auto; left: auto; top: calc(100% + 8px); font-style: normal; }
.music-mark { display: inline-flex; align-items: center; }
/* round YouTube's player: a big record that slides out of the corner, the whole
   player in its middle; the rim is the button, with its sign left of the player */
:root { --tune-gap: 16px; --tune-r: 170px; }
.tune { position: fixed; z-index: 6; right: max(var(--tune-gap), env(safe-area-inset-right)); bottom: max(var(--tune-gap), env(safe-area-inset-bottom)); width: 200px; height: 200px; }
.tune iframe { display: block; width: 100%; height: 100%; border: 0; }
.music.tuned { width: calc(var(--tune-r) * 2); height: calc(var(--tune-r) * 2);
  right: calc(max(var(--tune-gap), env(safe-area-inset-right)) + 100px - var(--tune-r)); bottom: calc(max(var(--tune-gap), env(safe-area-inset-bottom)) + 100px - var(--tune-r)); }
.music.tuned:focus-visible { outline-offset: -5px; }
.music.tuned .label { display: none; }
.music.tuned .hint { opacity: 1; right: 50%; transform: translateX(50%); }
.music.tuned::before, .music.tuned::after { content: ""; position: absolute; top: 50%; left: calc((var(--tune-r) - 100px) / 2); transform: translate(-50%, -50%); }
.music.tuned::before { z-index: 1; width: 36px; height: 36px; border-radius: 50%; background: rgba(0,0,0,.8); box-shadow: 0 0 0 1px rgba(255,244,220,.35); }
.music.tuned::after { z-index: 2; width: 14px; height: 14px; background: #fff4dc; clip-path: polygon(14% 0, 100% 50%, 14% 100%); }
.music.tuned.on::after { clip-path: polygon(8% 0, 38% 0, 38% 100%, 62% 100%, 62% 0, 92% 0, 92% 100%, 8% 100%); }
@media (orientation: portrait) {
  :root { --tune-gap: 8px; --tune-r: 146px; }
  .music.tuned .hint { position: fixed; left: 12px; right: auto; bottom: 92px; transform: none; width: 90px; white-space: normal; text-align: left; }
}
@media (max-width: 600px) { .music:not(.small, .tuned) { width: 62px; height: 62px; } }
@media (prefers-reduced-motion: reduce) { .music .disc { animation: none; } }`;

  // A song we may only stream, in YouTube's own player, made to work like an
  // <audio>. Their rules: at least 200px each way, always in view, nothing over it.
  function tube(id, onFail) {
    const box = document.createElement("div"), events = new EventTarget();
    box.className = "tune";
    box.append(document.createElement("div"));
    document.body.append(box);
    let player = null, wanted = false, started = false, at = 0, retried = false;
    const fail = () => {
      if (!box.isConnected) return;
      clearTimeout(slow);
      box.remove();
      onFail();
    };
    const slow = setTimeout(fail, 12000); // blocked or offline: don't leave an empty box
    root.onYouTubeIframeAPIReady = () => box.isConnected && new root.YT.Player(box.firstChild, {
      host: "https://www.youtube-nocookie.com",
      videoId: id,
      playerVars: { autoplay: 1, playsinline: 1, origin: location.origin },
      events: {
        onReady: (e) => {
          clearTimeout(slow);
          player = e.target;
          if (wanted) player.playVideo();
        },
        onStateChange: (e) => {
          const S = root.YT.PlayerState;
          if (e.data === S.PLAYING) {
            if (retried && !wanted) return e.target.pauseVideo(); // paused while the retry was loading
            wanted = true;
            if (!started && e.target.getCurrentTime() > 1) e.target.seekTo(0, true); // always from the beginning
            started = true;
            retried = false;
            events.dispatchEvent(new Event("playing"));
          } else if (e.data === S.PAUSED) {
            wanted = false;
            at = e.target.getCurrentTime();
            events.dispatchEvent(new Event("pause"));
          } else if (e.data === S.ENDED) {
            e.target.seekTo(0, true); // round again
            e.target.playVideo();
          }
        },
        // a hiccup gets one more try from the same spot; only a song that never
        // played at all is given up for the record
        onError: (e) => {
          if (!retried) {
            retried = true;
            e.target.loadVideoById(id, e.target.getCurrentTime() || at);
          } else if (started) events.dispatchEvent(new Event("pause"));
          else fail();
        },
      },
    });
    const api = document.createElement("script");
    api.src = "https://www.youtube.com/iframe_api";
    api.onerror = fail;
    document.head.append(api);
    return {
      addEventListener: (...a) => events.addEventListener(...a),
      // settles once it is heard; while the browser holds the sound back it waits
      play: () => new Promise((heard) => {
        events.addEventListener("playing", heard, { once: true });
        wanted = true;
        retried = false;
        if (player) player.playVideo();
      }),
      pause() {
        wanted = false;
        if (player) player.pauseVideo();
      },
    };
  }

  function mount(m) {
    if (!m || !m.src || document.querySelector(".music")) return null;
    const reduce = !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const style = document.createElement("style");
    style.textContent = CSS;
    document.head.append(style);

    const song = m.youtube || m;
    const btn = document.createElement("button");
    btn.type = "button";
    const beside = typeof m.beside === "string" ? document.querySelector(m.beside) : m.beside;
    btn.className = "music" + (beside ? " small" : m.youtube ? " tuned" : m.corner === "top-left" ? " tl" : "");
    btn.setAttribute("aria-pressed", "false");
    btn.setAttribute("aria-label", "Play music: " + (song.title || "music"));
    btn.innerHTML = '<span class="disc"><span class="label"></span></span><span class="hint"></span>';
    if (m.cover) btn.querySelector(".label").style.backgroundImage = `url("${m.cover}")`;
    const hint = btn.querySelector(".hint");
    hint.textContent = "♪ " + (song.title || "play") + (song.credit ? " · " + song.credit : "");
    if (!beside) document.body.append(btn);
    else if (beside.tagName === "A") {
      // a link can't hold a button: the two sit together in a wrapper where the link was
      const wrap = document.createElement("span");
      wrap.className = "music-mark";
      beside.before(wrap);
      wrap.append(beside, btn);
    } else beside.append(btn);

    const audio = m.youtube ? tube(m.youtube.id, () => {
      // YouTube can't play it here: start over with the bouquet's own record
      settle();
      cancelAnimationFrame(raf);
      for (const el of [btn, cv, style]) el.remove();
      mount(Object.assign({}, m, { youtube: null }));
    }) : new Audio();
    if (!m.youtube) {
      audio.src = m.src;
      audio.loop = true;
      audio.preload = "auto";
    }
    // carry on from where the last page left off
    const KEY = m.keep ? "music:" + m.keep : null;
    let saved = null;
    try {
      saved = KEY && JSON.parse(sessionStorage.getItem(KEY) || "null");
    } catch (e) {
      saved = null;
    }
    if (saved && saved.src === m.src && saved.t > 0) {
      // time has moved on while the next page loaded
      const t = saved.t + (saved.on ? Math.min(5, (Date.now() - saved.at) / 1000) : 0);
      audio.addEventListener("loadedmetadata", () => {
        audio.currentTime = audio.duration ? t % audio.duration : t;
      }, { once: true });
    }
    const keep = () => {
      if (!KEY) return;
      try {
        sessionStorage.setItem(KEY, JSON.stringify({ src: m.src, t: audio.currentTime, on: !audio.paused, paused: !!paused, at: Date.now() }));
      } catch (e) {
        /* private mode: just start over on the next page */
      }
    };
    if (KEY) {
      setInterval(() => !audio.paused && keep(), 1000);
      root.addEventListener("pagehide", keep);
      document.addEventListener("visibilitychange", keep);
    }

    // notes fly on a canvas round the record
    const cv = document.createElement("canvas");
    cv.className = "music-notes";
    cv.setAttribute("aria-hidden", "true");
    document.body.append(cv);
    const x = cv.getContext("2d");
    const SPAN = beside ? 90 : 150; // how far notes travel out from the record's edge
    let box = null, dpr = 1;
    function place() {
      const r = btn.getBoundingClientRect();
      dpr = Math.min(root.devicePixelRatio || 1, 2);
      box = { cx: r.left + r.width / 2, cy: r.top + r.height / 2, r: r.width / 2 };
      // the notes canvas covers the window exactly (reaching past it would make the page scroll sideways)
      const vw = document.documentElement.clientWidth, vh = root.innerHeight;
      Object.assign(cv.style, { left: "0px", top: "0px", width: vw + "px", height: vh + "px" });
      if (cv.width !== Math.round(vw * dpr) || cv.height !== Math.round(vh * dpr)) {
        cv.width = Math.round(vw * dpr);
        cv.height = Math.round(vh * dpr);
      }
    }
    place();
    root.addEventListener("resize", place);
    if (beside) root.addEventListener("scroll", place, { passive: true });

    // how loud the music is right now (0..1), when the browser lets us listen
    let analyser = null, bins = null;
    function listen() {
      if (analyser || m.youtube || !(root.AudioContext || root.webkitAudioContext)) return;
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
        ink: INKS[Math.floor(Math.random() * INKS.length)], size: (13 + Math.random() * 10 + lift * 8) * (beside ? 0.75 : 1),
        speed: (34 + Math.random() * 30 + lift * 30) * (beside ? 0.6 : 1), curl: (Math.random() - 0.5) * 1.4, sway: 0.6 + Math.random() * 1.4, ph: Math.random() * 6.28,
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
        const px = box.cx + Math.cos(a) * d - Math.sin(a) * side, py = box.cy + Math.sin(a) * d + Math.cos(a) * side - 10 * age;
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
      btn.setAttribute("aria-label", (on ? "Pause music: " : "Play music: ") + (song.title || "music"));
      if (on) {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(frame);
      }
    }
    let paused = !!(saved && saved.src === m.src && saved.paused); // the visitor paused it: don't start it again for them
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
    // start as the page opens; if the browser holds the sound back, start on the
    // first interaction it accepts (a finger going down isn't one, lifting it is)
    const GESTURES = ["pointerdown", "keydown", "touchend"];
    let unlocking = false;
    const settle = () => GESTURES.forEach((g) => document.removeEventListener(g, unlock, true));
    const begin = (gesture) => play(gesture).then(settle, (e) => {
      if (e && e.name === "NotAllowedError") return;
      settle();
      failed();
    });
    const unlock = (e) => {
      if (playing || paused) return settle();
      if (btn.contains(e.target)) unlocking = true; // this tap is on the record: it starts it, not toggles it
      begin(true);
    };
    if (!paused) {
      GESTURES.forEach((g) => document.addEventListener(g, unlock, true));
      begin(false);
    }
    btn.addEventListener("click", () => {
      if (unlocking) {
        unlocking = false;
        return;
      }
      if (playing) {
        paused = true;
        audio.pause();
        setOn(false);
        keep();
        return;
      }
      paused = false;
      play(true).catch(failed);
    });
    audio.addEventListener("pause", () => playing && setOn(false));
    audio.addEventListener("playing", () => playing || setOn(true));
    return { button: btn, audio };
  }

  // the shop's music, carried from page to page beside the title
  function site() {
    return mount({
      src: "audio/pufino-serenity.mp3", cover: "img/juliet-cascade-disc.jpg", title: "Serenity · Pufino", credit: "freetouse.com",
      beside: ".mark", keep: "site",
    });
  }

  root.Music = { mount, site };
})(typeof window !== "undefined" ? window : globalThis);
