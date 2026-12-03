/*
 * Backdrops: optional backgrounds behind a bouquet, painted in code and then
 * turned into dots (like the bouquets) and dimmed so the flowers stay in front.
 *   Backdrops.paint(canvas, id)   id: none | gold | swan | swans | starry
 * Original paintings in the moods the owner picked: a golden mosaic with a
 * flower meadow, a white swan on a starry lake, a black and a white swan on a
 * split lake, and a swirling starry night.
 */
(function (root) {
  "use strict";
  const TAU = Math.PI * 2;
  function rng(seed) {
    let a = seed | 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- the paintings ----------
  function gold(x, W, H, R) {
    const g = x.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H / 2, Math.max(W, H) * 0.75);
    g.addColorStop(0, "#7a5514");
    g.addColorStop(1, "#3c2706");
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);
    for (let i = 0; i < W * H * 0.004; i++) {
      x.fillStyle = R() < 0.5 ? "#e8b84a" : "#a8781e";
      x.fillRect(R() * W, R() * H, 1.5, 1.5);
    }
    // two golden robes of mosaic down the sides
    const robe = (x0, w) => {
      x.save();
      x.beginPath();
      x.roundRect(x0, H * 0.06, w, H * 0.8, w * 0.45);
      x.clip();
      x.fillStyle = "#d9a52c";
      x.fillRect(x0, 0, w, H);
      for (let i = 0; i < 70; i++) {
        const rw = w * (0.08 + R() * 0.18), rh = rw * (1 + R() * 2.2);
        x.fillStyle = ["#111", "#f4efe0", "#c9c9c9", "#8a5a10", "#f2c24a"][Math.floor(R() * 5)];
        x.fillRect(x0 + R() * w, H * 0.06 + R() * H * 0.8, rw, rh);
      }
      for (let i = 0; i < 22; i++) {
        const cx = x0 + R() * w, cy = H * 0.1 + R() * H * 0.72, r = w * (0.06 + R() * 0.08);
        for (let k = 3; k > 0; k--) {
          x.beginPath();
          x.arc(cx, cy, (r * k) / 3, 0, TAU);
          x.strokeStyle = k % 2 ? "#7a4e0c" : "#f7d36a";
          x.lineWidth = Math.max(1, r * 0.18);
          x.stroke();
        }
      }
      x.restore();
    };
    robe(W * 0.02, W * 0.24);
    robe(W * 0.74, W * 0.24);
    // jewel-like circles in red, blue and green
    for (let i = 0; i < 26; i++) {
      const cx = R() < 0.5 ? W * (0.05 + R() * 0.2) : W * (0.75 + R() * 0.2), cy = H * (0.1 + R() * 0.7), r = Math.min(W, H) * (0.012 + R() * 0.014);
      const c = ["#c0262d", "#2b4fa8", "#2f7a43", "#f2efe4"][Math.floor(R() * 4)];
      for (let k = 2; k > 0; k--) {
        x.beginPath();
        x.arc(cx, cy, (r * k) / 2, 0, TAU);
        x.fillStyle = k === 2 ? c : "#f2efe4";
        x.fill();
      }
    }
    // a flower meadow along the bottom
    x.fillStyle = "#24502a";
    x.fillRect(0, H * 0.84, W, H * 0.16);
    for (let i = 0; i < W * 0.9; i++) {
      x.fillStyle = ["#d63a3a", "#3557b8", "#e486b0", "#f2d14a", "#f4f1e6", "#4f9a4a"][Math.floor(R() * 6)];
      x.beginPath();
      x.arc(R() * W, H * (0.84 + R() * 0.16), 1.5 + R() * 3, 0, TAU);
      x.fill();
    }
  }

  function stars(x, W, H, R, n) {
    for (let i = 0; i < n; i++) {
      x.fillStyle = `rgba(255,255,255,${0.4 + R() * 0.6})`;
      x.beginPath();
      x.arc(R() * W, R() * H, 0.6 + R() * 1.6, 0, TAU);
      x.fill();
    }
  }

  // a swan facing left, body centre (cx, cy), size s; col its colour, beak colour
  function swan(x, cx, cy, s, col, beak, alpha) {
    x.save();
    x.globalAlpha = alpha == null ? 1 : alpha;
    x.fillStyle = col;
    // body and lifted wing
    x.beginPath();
    x.moveTo(cx - s * 0.55, cy);
    x.quadraticCurveTo(cx - s * 0.5, cy + s * 0.32, cx + s * 0.1, cy + s * 0.3);
    x.quadraticCurveTo(cx + s * 0.75, cy + s * 0.25, cx + s * 0.9, cy - s * 0.35);
    x.lineTo(cx + s * 0.62, cy - s * 0.18);
    x.lineTo(cx + s * 0.7, cy - s * 0.42);
    x.lineTo(cx + s * 0.38, cy - s * 0.12);
    x.quadraticCurveTo(cx - s * 0.1, cy - s * 0.22, cx - s * 0.55, cy);
    x.fill();
    // neck and head
    x.lineWidth = s * 0.12;
    x.lineCap = "round";
    x.strokeStyle = col;
    x.beginPath();
    x.moveTo(cx - s * 0.38, cy - s * 0.02);
    x.bezierCurveTo(cx - s * 0.5, cy - s * 0.6, cx - s * 0.18, cy - s * 0.95, cx - s * 0.42, cy - s * 1.05);
    x.stroke();
    x.beginPath();
    x.ellipse(cx - s * 0.47, cy - s * 1.05, s * 0.1, s * 0.075, -0.3, 0, TAU);
    x.fill();
    x.fillStyle = beak;
    x.beginPath();
    x.moveTo(cx - s * 0.55, cy - s * 1.07);
    x.lineTo(cx - s * 0.72, cy - s * 0.98);
    x.lineTo(cx - s * 0.56, cy - s * 1.0);
    x.fill();
    x.restore();
  }
  function reflection(x, cx, cy, s, col, R) {
    x.save();
    x.translate(0, cy * 2 + s * 0.62);
    x.scale(1, -1);
    swan(x, cx, cy, s, col, col, 0.35);
    x.restore();
    x.strokeStyle = "rgba(0,0,0,0.55)";
    x.lineWidth = s * 0.025;
    for (let i = 0; i < 14; i++) {
      const y = cy + s * 0.35 + i * s * 0.07;
      x.beginPath();
      x.moveTo(cx - s * (0.7 + R() * 0.4), y);
      x.lineTo(cx + s * (0.6 + R() * 0.5), y);
      x.stroke();
    }
  }

  function swanLake(x, W, H, R) {
    x.fillStyle = "#050507";
    x.fillRect(0, 0, W, H);
    stars(x, W, H, R, Math.round(W * H * 0.0006));
    const tall = H > W, s = Math.min(W, H) * (tall ? 0.22 : 0.16);
    const cx = tall ? W * 0.5 : W * 0.16, cy = tall ? H * 0.84 : H * 0.72;
    swan(x, cx, cy, s, "#f4f2ee", "#b8b2a8");
    reflection(x, cx, cy, s, "#cfcac2", R);
  }

  function twoSwans(x, W, H, R) {
    x.fillStyle = "#050507";
    x.fillRect(0, 0, W, H);
    stars(x, W, H * 0.6, R, Math.round(W * H * 0.0002));
    // a lake split by a curving shore: pale on the left, dark on the right
    const top = H * (H > W ? 0.72 : 0.62);
    x.fillStyle = "#e9e6df";
    x.beginPath();
    x.moveTo(0, top);
    x.bezierCurveTo(W * 0.3, top - H * 0.04, W * 0.42, top + H * 0.08, W * 0.46, top + H * 0.14);
    x.bezierCurveTo(W * 0.5, top + H * 0.22, W * 0.36, H * 0.92, W * 0.56, H);
    x.lineTo(0, H);
    x.closePath();
    x.fill();
    const s = Math.min(W, H) * 0.13, y = top + (H - top) * 0.45;
    swan(x, W * 0.3, y, s, "#141416", "#d0342c");
    reflection(x, W * 0.3, y, s, "#6c6a66", R);
    x.save();
    x.translate(W * 1.32, 0);
    x.scale(-1, 1); // the white swan faces the black one
    swan(x, W * 0.62, y, s, "#f6f4f0", "#d0342c");
    x.restore();
  }

  function starry(x, W, H, R) {
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#0b1d4a");
    g.addColorStop(0.7, "#123a7a");
    g.addColorStop(1, "#071230");
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);
    // swirling brush strokes following a few whirlpools
    const swirls = [[0.45, 0.32, 1], [0.62, 0.42, -1], [0.25, 0.22, 1], [0.8, 0.2, -1]].map(([u, v, d]) => ({ x: u * W, y: v * H, d }));
    const flow = (px, py) => {
      let a = 0.15, w = 0;
      for (const s of swirls) {
        const dx = px - s.x, dy = py - s.y, d = Math.hypot(dx, dy) + 1, k = Math.min(1, (Math.min(W, H) * 0.22) / d);
        a += k * s.d * (Math.atan2(dy, dx) + Math.PI / 2);
        w += k;
      }
      return w > 0.05 ? a / Math.max(1, w) : 0.15;
    };
    const len = Math.min(W, H) * 0.03;
    for (let i = 0; i < W * H * 0.0035; i++) {
      const px = R() * W, py = R() * H * 0.78, a = flow(px, py);
      x.strokeStyle = ["#3a6fd0", "#7fb2f0", "#1d4aa0", "#c9e0f6", "#5a8fd8", "#e4d77a"][Math.floor(R() * (py < H * 0.6 ? 6 : 5))];
      x.lineWidth = 1.5 + R() * 2.5;
      x.lineCap = "round";
      x.beginPath();
      x.moveTo(px, py);
      x.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len);
      x.stroke();
    }
    // glowing stars and a crescent moon
    for (let i = 0; i < 11; i++) {
      const sx = R() * W, sy = R() * H * 0.55, r = Math.min(W, H) * (0.012 + R() * 0.02);
      const h = x.createRadialGradient(sx, sy, 0, sx, sy, r * 3);
      h.addColorStop(0, "rgba(255,236,140,0.95)");
      h.addColorStop(0.35, "rgba(240,210,90,0.45)");
      h.addColorStop(1, "rgba(240,210,90,0)");
      x.fillStyle = h;
      x.beginPath();
      x.arc(sx, sy, r * 3, 0, TAU);
      x.fill();
    }
    const mx = W * 0.84, my = H * 0.14, mr = Math.min(W, H) * 0.06;
    x.fillStyle = "#f6dc6a";
    x.beginPath();
    x.arc(mx, my, mr, 0, TAU);
    x.fill();
    x.fillStyle = "#123a7a";
    x.beginPath();
    x.arc(mx + mr * 0.45, my - mr * 0.25, mr * 0.85, 0, TAU);
    x.fill();
    // hills, a sleeping village and its lights
    x.fillStyle = "#0a1636";
    x.beginPath();
    x.moveTo(0, H * 0.8);
    x.bezierCurveTo(W * 0.3, H * 0.7, W * 0.6, H * 0.82, W, H * 0.7);
    x.lineTo(W, H);
    x.lineTo(0, H);
    x.fill();
    for (let i = 0; i < 40; i++) {
      x.fillStyle = R() < 0.6 ? "#f4c650" : "#20345e";
      x.fillRect(W * (0.3 + R() * 0.6), H * (0.8 + R() * 0.1), 3 + R() * 6, 3 + R() * 5);
    }
    // a dark cypress rising on the left
    x.fillStyle = "#06090f";
    x.beginPath();
    x.moveTo(W * 0.04, H);
    x.bezierCurveTo(W * 0.0, H * 0.6, W * 0.1, H * 0.35, W * 0.11, H * 0.12);
    x.bezierCurveTo(W * 0.14, H * 0.4, W * 0.2, H * 0.62, W * 0.18, H);
    x.fill();
  }

  const ART = { gold, swan: swanLake, swans: twoSwans, starry };
  const DIM = { gold: 0.5, swan: 0.85, swans: 0.6, starry: 0.55 };

  // ---------- turned into dots ----------
  function paint(cv, id) {
    const draw = ART[id];
    cv.hidden = !draw;
    if (!draw) return false;
    const W = Math.max(1, cv.clientWidth), H = Math.max(1, cv.clientHeight);
    const dpr = Math.min(root.devicePixelRatio || 1, 2);
    const src = document.createElement("canvas");
    src.width = Math.ceil(W);
    src.height = Math.ceil(H);
    const sx = src.getContext("2d", { willReadFrequently: true });
    draw(sx, W, H, rng(7));
    const d = sx.getImageData(0, 0, src.width, src.height).data;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    const x = cv.getContext("2d");
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, W, H);
    const step = Math.max(3, Math.round(Math.min(W, H) / 210));
    x.globalAlpha = DIM[id];
    for (let y = 0; y < H; y += step) {
      for (let xx = 0; xx < W; xx += step) {
        const i = ((Math.min(src.height - 1, Math.floor(y + step / 2)) * src.width) + Math.min(src.width - 1, Math.floor(xx + step / 2))) * 4;
        const r = d[i], g = d[i + 1], b = d[i + 2], lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lum < 10) continue;
        const sz = step * (0.35 + 0.7 * Math.min(1, lum / 230));
        x.fillStyle = `rgb(${r},${g},${b})`;
        x.beginPath();
        x.arc(xx + step / 2, y + step / 2, sz / 2, 0, TAU);
        x.fill();
      }
    }
    return true;
  }

  // keeps a backdrop canvas painted at its size
  function attach(cv, getId) {
    const go = () => paint(cv, getId());
    let t = 0;
    root.addEventListener("resize", () => {
      clearTimeout(t);
      t = setTimeout(go, 200);
    });
    return go;
  }

  root.Backdrops = { paint, attach, ART };
})(typeof window !== "undefined" ? window : globalThis);
