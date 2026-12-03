/*
 * Gifts for the shop: plush animals and gift items, drawn big and detailed.
 *   plush(P, {x, y (floor, centre), h, kind: teddy|polar|panda|bunny|kitten, t})
 *   perfume, macarons, candle, jewelry, champagne, balloon
 */
(function (root) {
  "use strict";
  const F = root.Flora;
  const { rgb, lin, path } = F;
  const TAU = Math.PI * 2;
  const hash = (i) => {
    const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const c3 = (c, k) => rgb(c[0], c[1], c[2], k == null ? 1 : k);
  const soft = (x, y, r, c) => (ctx) => {
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.08, x, y, r * 1.12);
    g.addColorStop(0, c3(c, 1.16));
    g.addColorStop(0.6, c3(c, 1));
    g.addColorStop(1, c3(c, 0.64));
    return g;
  };
  const outline = (ctx, draw, w, a) => {
    draw();
    ctx.strokeStyle = `rgba(0,0,0,${a == null ? 0.45 : a})`;
    ctx.lineWidth = w;
    ctx.stroke();
  };

  // ---------- plush animals ----------
  const SPECIES = {
    teddy: { fur: [176, 126, 84], light: [234, 206, 168], muzzle: [238, 214, 180], nose: [62, 36, 22], ears: "round", bow: [196, 28, 48] },
    polar: { fur: [234, 232, 224], light: [250, 249, 244], muzzle: [246, 244, 238], nose: [58, 58, 64], ears: "round", bow: [84, 130, 206] },
    panda: { fur: [238, 238, 232], light: [250, 250, 246], muzzle: [248, 248, 244], nose: [50, 48, 54], ears: "round", bow: [196, 28, 48], dark: [62, 60, 66] },
    bunny: { fur: [244, 230, 232], light: [252, 246, 246], nose: [236, 136, 160], ears: "long", bow: [232, 132, 164] },
    hero: { fur: [206, 40, 52], light: [52, 92, 196], skin: [246, 212, 184], nose: [214, 120, 110], ears: "none", hero: true },
    kitten: { fur: [170, 168, 172], light: [230, 228, 230], nose: [236, 148, 166], ears: "pointy", bow: [150, 108, 220], stripes: [110, 108, 114] },
  };

  function plush(P, o) {
    const ctx = P.ctx, h = o.h, X = o.x, Y = o.y, t = o.t == null ? 0.74 : o.t;
    const S = SPECIES[o.kind] || SPECIES.teddy;
    const limb = S.dark || S.fur, pad = S.dark ? [96, 94, 100] : S.light;
    const px = (u) => X + u * h, py = (v) => Y + v * h;
    let seed = 1;
    // ellipse in units of h, with optional fur texture
    const E = (cx, cy, rx, ry, a, c, tt, furry) => {
      const x = px(cx), y = py(cy), RX = rx * h, RY = ry * h;
      const shape = () => {
        ctx.beginPath();
        ctx.ellipse(x, y, RX, RY, a, 0, TAU);
      };
      shape();
      P.fill(soft(x, y, Math.max(RX, RY), c), tt);
      const s0 = seed++ * 1000;
      P.detail(() => {
        if (furry) {
          ctx.save();
          shape();
          ctx.clip();
          const n = Math.round(rx * ry * 2400);
          ctx.lineWidth = Math.max(1, h * 0.006);
          ctx.lineCap = "round";
          for (let i = 0; i < n; i++) {
            const qx = x + (hash(s0 + i * 3) * 2 - 1) * RX, qy = y + (hash(s0 + i * 3 + 1) * 2 - 1) * RY;
            const an = -Math.PI / 2 + (hash(s0 + i * 3 + 2) - 0.5) * 2.4, L = h * 0.02;
            ctx.strokeStyle = i % 3 ? `rgba(${(c[0] * 0.55) | 0},${(c[1] * 0.55) | 0},${(c[2] * 0.55) | 0},0.4)` : "rgba(255,255,255,0.22)";
            ctx.beginPath();
            ctx.moveTo(qx, qy);
            ctx.lineTo(qx + Math.cos(an) * L, qy + Math.sin(an) * L);
            ctx.stroke();
          }
          ctx.restore();
        }
        outline(ctx, shape, Math.max(1.5, h * 0.005), 0.4);
      });
    };
    const stitch = (cx, cy, rx, ry) => P.detail(() => {
      ctx.setLineDash([h * 0.008, h * 0.01]);
      ctx.strokeStyle = "rgba(90,60,50,0.6)";
      ctx.lineWidth = Math.max(1, h * 0.004);
      ctx.beginPath();
      ctx.ellipse(px(cx), py(cy), rx * h, ry * h, 0, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    });

    if (o.armOnly) return armOnly();
    // tail (kitten) and ears behind the head
    if (o.kind === "kitten") {
      ctx.beginPath();
      ctx.moveTo(px(0.2), py(-0.08));
      ctx.bezierCurveTo(px(0.48), py(-0.06), px(0.5), py(-0.34), px(0.36), py(-0.44));
      P.stroke(c3(S.fur), t, h * 0.07);
      P.detail(() => {
        ctx.strokeStyle = c3(S.stripes);
        ctx.lineWidth = h * 0.02;
        for (const [u, v] of [[0.4, -0.12], [0.46, -0.24], [0.42, -0.36]]) {
          ctx.beginPath();
          ctx.moveTo(px(u - 0.03), py(v - 0.02));
          ctx.lineTo(px(u + 0.03), py(v + 0.02));
          ctx.stroke();
        }
      });
    }
    if (S.hero) {
      // a short cape behind the shoulders
      path(ctx, [{ x: px(-0.22), y: py(-0.58) }, { x: px(0.22), y: py(-0.58) }, { x: px(0.38), y: py(-0.1) }, { x: px(0), y: py(-0.16) }, { x: px(-0.38), y: py(-0.1) }]);
      P.fill(lin(px(-0.38), py(-0.6), px(0.38), py(-0.1), [[0, rgb(150, 20, 36)], [0.5, rgb(196, 34, 48)], [1, rgb(120, 14, 28)]]), t);
    } else if (S.ears === "long") {
      for (const s of [-1, 1]) {
        E(s * 0.09, -1.08, 0.068, 0.23, s * 0.14, S.fur, t, true);
        E(s * 0.09, -1.06, 0.034, 0.16, s * 0.14, [242, 168, 186], t + 0.01);
      }
    } else if (S.ears === "pointy") {
      for (const s of [-1, 1]) {
        path(ctx, [{ x: px(s * 0.07), y: py(-0.86) }, { x: px(s * 0.2), y: py(-1.03) }, { x: px(s * 0.24), y: py(-0.78) }]);
        P.fill(c3(S.fur), t);
        path(ctx, [{ x: px(s * 0.11), y: py(-0.86) }, { x: px(s * 0.195), y: py(-0.98) }, { x: px(s * 0.21), y: py(-0.82) }]);
        P.fill(c3([236, 168, 180]), t + 0.01);
      }
    } else if (S.ears !== "none") {
      for (const s of [-1, 1]) {
        E(s * 0.18, -0.9, 0.09, 0.09, 0, S.dark || S.fur, t, true);
        E(s * 0.18, -0.9, 0.05, 0.05, 0, S.dark ? [86, 84, 90] : S.light, t + 0.01);
      }
    }
    // body
    E(0, -0.28, 0.3, 0.2, 0, S.fur, t, true);
    E(0, -0.4, 0.27, 0.26, 0, S.fur, t + 0.01, true);
    if (S.dark) E(0, -0.53, 0.25, 0.08, 0, S.dark, t + 0.015, true);
    E(0, -0.34, 0.17, 0.18, 0, S.light, t + 0.02, true);
    // legs stretched forward, big foot pads facing us
    for (const s of [-1, 1]) {
      E(s * 0.21, -0.15, 0.14, 0.15, s * 0.3, limb, t + 0.02, true);
      E(s * 0.25, -0.09, 0.125, 0.105, 0, limb, t + 0.03, true);
      E(s * 0.25, -0.085, 0.078, 0.068, 0, pad, t + 0.04);
      stitch(s * 0.25, -0.085, 0.078, 0.068);
    }
    // arms (one can be left out and drawn separately to wave)
    function armOnly() {
      const s = o.armOnly.s, piv = { x: px(s * 0.2), y: py(-0.56) };
      ctx.save();
      ctx.translate(piv.x, piv.y);
      ctx.rotate(-s * o.armOnly.ang);
      ctx.translate(-piv.x, -piv.y);
      E(s * 0.27, -0.43, 0.088, 0.17, s * 0.5, limb, t + 0.04, true);
      E(s * 0.335, -0.3, 0.055, 0.048, 0, pad, t + 0.05);
      ctx.restore();
    }
    for (const s of [-1, 1]) {
      if (o.skipArm === s) continue;
      E(s * 0.27, -0.43, 0.088, 0.17, s * 0.5, limb, t + 0.04, true);
      E(s * 0.335, -0.3, 0.055, 0.048, 0, pad, t + 0.05);
      if (S.stripes) P.detail(() => {
        ctx.strokeStyle = c3(S.stripes);
        ctx.lineWidth = h * 0.014;
        for (const v of [-0.5, -0.44, -0.38]) {
          ctx.beginPath();
          ctx.moveTo(px(s * 0.22), py(v));
          ctx.lineTo(px(s * 0.31), py(v + 0.04));
          ctx.stroke();
        }
      });
    }
    // head
    E(0, -0.72, 0.25, 0.225, 0, S.fur, t + 0.05, true);
    if (S.dark) for (const s of [-1, 1]) E(s * 0.095, -0.745, 0.062, 0.08, s * -0.55, S.dark, t + 0.06);
    if (S.stripes) P.detail(() => {
      ctx.strokeStyle = c3(S.stripes);
      ctx.lineWidth = h * 0.016;
      for (const u of [-0.06, 0, 0.06]) {
        ctx.beginPath();
        ctx.moveTo(px(u), py(-0.93));
        ctx.lineTo(px(u * 0.8), py(-0.84));
        ctx.stroke();
      }
    });
    if (S.hero) {
      // the face shows through the hood; a star on the chest; big headphones
      E(0, -0.69, 0.17, 0.15, 0, S.skin, t + 0.055);
      const star = [];
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5, r = k % 2 ? 0.035 : 0.085;
        star.push({ x: px(Math.cos(a) * r), y: py(-0.42 + Math.sin(a) * r) });
      }
      path(ctx, star);
      P.fill(rgb(252, 208, 64), t + 0.06);
      ctx.beginPath();
      ctx.arc(px(0), py(-0.74), h * 0.26, Math.PI * 1.08, Math.PI * 1.92);
      P.stroke(rgb(46, 44, 50), t + 0.07, h * 0.035);
      for (const s of [-1, 1]) {
        E(s * 0.245, -0.72, 0.07, 0.105, 0, [54, 52, 58], t + 0.07);
        E(s * 0.25, -0.72, 0.035, 0.06, 0, [92, 90, 98], t + 0.075);
      }
    }
    // muzzle, nose, eyes, mouth
    if (S.hero) {
      // no muzzle: a little nose on the face
    } else if (S.muzzle) E(0, -0.655, 0.115, 0.085, 0, S.muzzle, t + 0.06);
    else for (const s of [-1, 1]) E(s * 0.045, -0.655, 0.052, 0.042, 0, S.light, t + 0.06);
    if (S.muzzle || S.hero) {
      ctx.beginPath();
      ctx.ellipse(px(0), py(-0.685), h * (S.hero ? 0.022 : 0.044), h * (S.hero ? 0.017 : 0.032), 0, 0, TAU);
      P.fill(soft(px(0), py(-0.685), h * 0.044, S.nose), t + 0.07);
    } else {
      path(ctx, [{ x: px(-0.025), y: py(-0.695) }, { x: px(0.025), y: py(-0.695) }, { x: px(0), y: py(-0.672) }]);
      P.fill(c3(S.nose), t + 0.07);
    }
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(px(s * 0.09), py(-0.755), h * 0.027, h * 0.03, 0, 0, TAU);
      P.fill(rgb(30, 22, 20), t + 0.07);
    }
    P.detail(() => {
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(px(s * 0.09 + 0.008), py(-0.765), h * 0.009, 0, TAU);
        ctx.fill();
      }
      ctx.strokeStyle = "rgba(60,36,28,0.85)";
      ctx.lineWidth = Math.max(1.5, h * 0.006);
      ctx.beginPath();
      ctx.moveTo(px(0), py(-0.67));
      ctx.lineTo(px(0), py(-0.64));
      ctx.quadraticCurveTo(px(-0.03), py(-0.615), px(-0.05), py(-0.635));
      ctx.moveTo(px(0), py(-0.64));
      ctx.quadraticCurveTo(px(0.03), py(-0.615), px(0.05), py(-0.635));
      ctx.stroke();
      if (o.kind === "kitten" || o.kind === "bunny") {
        ctx.strokeStyle = "rgba(255,255,255,0.7)";
        ctx.lineWidth = Math.max(1, h * 0.004);
        for (const s of [-1, 1]) for (const d of [-0.02, 0, 0.02]) {
          ctx.beginPath();
          ctx.moveTo(px(s * 0.07), py(-0.655 + d));
          ctx.lineTo(px(s * 0.2), py(-0.665 + d * 2));
          ctx.stroke();
        }
      }
    });
    if (S.bow) F.bow(P, { x: X, y: py(-0.53), color: S.bow, style: "bow", s: h / 620, t: t + 0.08 });
  }

  // ---------- perfume set: gilded red box + crystal bottle ----------
  function perfume(P, o) {
    const ctx = P.ctx, w = o.w, x = o.x, y = o.y, t = o.t, bh = w * 1.35, d = w * 0.16;
    const bx = x - w * 0.62;
    // box side, then front
    path(ctx, [{ x: bx + w, y: y - bh }, { x: bx + w + d, y: y - bh - d * 0.6 }, { x: bx + w + d, y: y - d * 0.6 }, { x: bx + w, y }]);
    P.fill(rgb(96, 12, 24), t);
    path(ctx, [{ x: bx, y: y - bh }, { x: bx + d, y: y - bh - d * 0.6 }, { x: bx + w + d, y: y - bh - d * 0.6 }, { x: bx + w, y: y - bh }]);
    P.fill(rgb(176, 40, 54), t);
    ctx.beginPath();
    ctx.rect(bx, y - bh, w, bh);
    P.fill(lin(bx, y - bh, bx + w, y, [[0, rgb(178, 34, 50)], [1, rgb(118, 14, 30)]]), t);
    P.detail(() => {
      const gold = "rgba(232,196,110,0.95)";
      ctx.strokeStyle = gold;
      ctx.lineWidth = w * 0.02;
      ctx.strokeRect(bx + w * 0.07, y - bh + w * 0.07, w * 0.86, bh - w * 0.14);
      // arch and columns
      ctx.beginPath();
      ctx.arc(bx + w * 0.5, y - bh + w * 0.5, w * 0.26, Math.PI, 0);
      ctx.moveTo(bx + w * 0.24, y - bh + w * 0.5);
      ctx.lineTo(bx + w * 0.24, y - w * 0.42);
      ctx.moveTo(bx + w * 0.76, y - bh + w * 0.5);
      ctx.lineTo(bx + w * 0.76, y - w * 0.42);
      ctx.stroke();
      ctx.lineWidth = w * 0.012;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(bx + w * 0.3, y - w * (0.32 - i * 0.07));
        ctx.lineTo(bx + w * (0.7 - i * 0.08), y - w * (0.32 - i * 0.07));
        ctx.stroke();
      }
    });
    // crystal bottle in front
    const cx = x + w * 0.42, gw = w * 0.42, gh = w * 0.55;
    ctx.beginPath();
    ctx.rect(cx - gw / 2, y - gh, gw, gh);
    P.fill(lin(cx - gw / 2, 0, cx + gw / 2, 0, [[0, rgb(196, 160, 110)], [0.3, rgb(250, 232, 196)], [0.6, rgb(226, 190, 136)], [1, rgb(170, 130, 84)]]), t + 0.03);
    ctx.beginPath();
    ctx.rect(cx - gw * 0.18, y - gh - w * 0.2, gw * 0.36, w * 0.2);
    P.fill(lin(cx - gw * 0.2, 0, cx + gw * 0.2, 0, [[0, rgb(180, 140, 60)], [0.5, rgb(246, 214, 130)], [1, rgb(170, 130, 54)]]), t + 0.04);
    P.detail(() => {
      outline(ctx, () => { ctx.beginPath(); ctx.rect(cx - gw / 2, y - gh, gw, gh); }, 2, 0.5);
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      ctx.fillRect(cx - gw * 0.36, y - gh * 0.9, gw * 0.08, gh * 0.75);
      ctx.fillStyle = "rgba(120,20,30,0.85)";
      ctx.fillRect(cx - gw * 0.3, y - gh * 0.55, gw * 0.6, gh * 0.22);
    });
  }

  // ---------- macarons in an open box ----------
  const MAC = [[240, 168, 188], [178, 220, 176], [250, 220, 140], [200, 180, 236], [246, 196, 160], [238, 236, 226]];
  function macarons(P, o) {
    const ctx = P.ctx, w = o.w, x = o.x, y = o.y, t = o.t;
    const rows = o.variant === "12" ? 3 : 2, cols = o.variant === "12" ? 4 : 3;
    const bh = w * 0.3, top = y - bh, d = w * (0.16 + rows * 0.05);
    path(ctx, [{ x: x - w * 0.46, y: top - d }, { x: x + w * 0.5, y: top - d }, { x: x + w * 0.56, y: top - d - w * 0.48 }, { x: x - w * 0.38, y: top - d - w * 0.5 }]);
    P.fill(lin(x - w / 2, 0, x + w / 2, 0, [[0, rgb(226, 214, 220)], [1, rgb(250, 242, 246)]]), t);
    P.detail(() => {
      ctx.strokeStyle = "rgba(220,140,170,0.9)";
      ctx.lineWidth = w * 0.04;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.06, top - d);
      ctx.lineTo(x + w * 0.1, top - d - w * 0.49);
      ctx.stroke();
    });
    path(ctx, [{ x: x - w / 2, y: top }, { x: x + w / 2, y: top }, { x: x + w * 0.44, y: top - d }, { x: x - w * 0.44, y: top - d }]);
    P.fill(rgb(236, 226, 230), t + 0.01);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const sx = (w * (0.88 - r * 0.05)) / cols;
        const cx = x + (c - (cols - 1) / 2) * sx, cy = top - d * (0.84 - (r * 0.7) / Math.max(1, rows - 1));
        const col = MAC[(r * cols + c + r) % MAC.length], mr = sx * 0.4;
        ctx.beginPath();
        ctx.ellipse(cx, cy - mr * 0.2, mr, mr * 0.45, 0, 0, TAU);
        P.fill(soft(cx, cy - mr * 0.2, mr, col), t + 0.03);
        ctx.beginPath();
        ctx.ellipse(cx, cy + mr * 0.12, mr * 0.9, mr * 0.16, 0, 0, TAU);
        P.fill(rgb(250, 246, 236), t + 0.035);
        ctx.beginPath();
        ctx.ellipse(cx, cy + mr * 0.35, mr, mr * 0.35, 0, 0, Math.PI);
        P.fill(c3(col, 0.85), t + 0.03);
      }
    }
    ctx.beginPath();
    ctx.rect(x - w / 2, top, w, bh);
    P.fill(lin(x - w / 2, 0, x + w / 2, 0, [[0, rgb(220, 150, 174)], [0.5, rgb(246, 188, 206)], [1, rgb(206, 136, 160)]]), t);
    P.detail(() => {
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.font = `italic ${w * 0.1}px Georgia, serif`;
      ctx.fillText("macarons", x - w * 0.22, top + bh * 0.62);
    });
  }

  // ---------- scented candle in a glass jar ----------
  const WAX = { vanilla: [246, 234, 204], rose: [238, 170, 184] };
  function candle(P, o) {
    const ctx = P.ctx, w = o.w, x = o.x, y = o.y, t = o.t, h = w * 1.15;
    const wax = WAX[o.variant] || WAX.vanilla;
    if (o.flameOnly) return flame();
    function flame() {
      const k = o.flameK || 1, sw = o.flameSway || 0, gl = o.glow || 0.32;
      ctx.beginPath();
      ctx.arc(x, y - h - w * 0.24, w * 0.5 * k, 0, TAU);
      P.fill((cx) => {
        const g = cx.createRadialGradient(x, y - h - w * 0.24, 0, x, y - h - w * 0.24, w * 0.5 * k);
        g.addColorStop(0, `rgba(255,200,110,${gl})`);
        g.addColorStop(1, "rgba(255,160,60,0)");
        return g;
      }, t + 0.1);
      const fy = y - h - w * 0.08;
      ctx.beginPath();
      ctx.moveTo(x, fy);
      ctx.bezierCurveTo(x - w * 0.15 * k, fy - w * 0.05, x - w * 0.06 + sw * w * 0.3, fy - w * 0.25 * k, x + sw * w * 0.6, fy - w * 0.42 * k);
      ctx.bezierCurveTo(x + w * 0.06 + sw * w * 0.3, fy - w * 0.25 * k, x + w * 0.15 * k, fy - w * 0.05, x, fy);
      P.fill(lin(x, fy, x, fy - w * 0.42 * k, [[0, rgb(255, 252, 230)], [0.45, rgb(255, 216, 110)], [1, rgb(250, 130, 40)]]), t + 0.12);
    }
    body();
    if (!o.noFlame) flame();
    function body() {
    ctx.beginPath();
    ctx.rect(x - w / 2, y - h, w, h);
    P.fill(lin(x - w / 2, 0, x + w / 2, 0, [[0, rgb(150, 160, 166)], [0.25, rgb(230, 236, 240)], [0.7, rgb(190, 198, 204)], [1, rgb(130, 140, 146)]]), t);
    ctx.beginPath();
    ctx.rect(x - w * 0.44, y - h * 0.82, w * 0.88, h * 0.78);
    P.fill(lin(x - w / 2, 0, x + w / 2, 0, [[0, c3(wax, 0.75)], [0.35, c3(wax, 1.05)], [1, c3(wax, 0.7)]]), t + 0.02);
    ctx.beginPath();
    ctx.rect(x - w / 2, y - h * 0.55, w, h * 0.26);
    P.fill(rgb(204, 172, 124), t + 0.03);
    ctx.beginPath();
    ctx.moveTo(x, y - h * 0.82);
    ctx.lineTo(x, y - h - w * 0.08);
    P.stroke(rgb(60, 50, 40), t + 0.04, w * 0.03);
    P.detail(() => {
      outline(ctx, () => { ctx.beginPath(); ctx.rect(x - w / 2, y - h, w, h); }, 2.5, 0.5);
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.fillRect(x - w * 0.36, y - h * 0.95, w * 0.07, h * 0.85);
      ctx.fillStyle = "rgba(90,60,30,0.85)";
      ctx.font = `italic ${w * 0.14}px Georgia, serif`;
      ctx.fillText(o.variant === "rose" ? "rose" : "vanilla", x - w * 0.24, y - h * 0.38);
    });
    }
  }

  // ---------- jewelry: open velvet box with a ring or necklace ----------
  function jewelry(P, o) {
    const ctx = P.ctx, w = o.w, x = o.x, y = o.y, t = o.t;
    const velvet = [44, 54, 120], bh = w * 0.42, lid = w * 0.62;
    // lid, open behind
    path(ctx, [{ x: x - w / 2, y: y - bh }, { x: x + w / 2, y: y - bh }, { x: x + w * 0.46, y: y - bh - lid }, { x: x - w * 0.46, y: y - bh - lid }]);
    P.fill(soft(x, y - bh - lid / 2, w * 0.5, velvet), t);
    path(ctx, [{ x: x - w * 0.42, y: y - bh - w * 0.04 }, { x: x + w * 0.42, y: y - bh - w * 0.04 }, { x: x + w * 0.39, y: y - bh - lid + w * 0.07 }, { x: x - w * 0.39, y: y - bh - lid + w * 0.07 }]);
    P.fill(lin(x - w / 2, 0, x + w / 2, 0, [[0, rgb(220, 214, 228)], [0.5, rgb(250, 248, 252)], [1, rgb(210, 204, 220)]]), t + 0.01);
    // base
    ctx.beginPath();
    ctx.rect(x - w / 2, y - bh, w, bh);
    P.fill(soft(x, y - bh / 2, w * 0.5, velvet), t);
    ctx.beginPath();
    ctx.ellipse(x, y - bh, w * 0.4, w * 0.07, 0, 0, TAU);
    P.fill(rgb(30, 36, 84), t + 0.02);
    const gold = (k) => rgb(236 * k, 196 * k, 104 * k);
    if (o.variant === "necklace") {
      ctx.beginPath();
      ctx.moveTo(x - w * 0.3, y - bh - lid * 0.82);
      ctx.quadraticCurveTo(x, y - bh - lid * 0.05, x + w * 0.3, y - bh - lid * 0.82);
      P.stroke(gold(1), t + 0.04, w * 0.025);
      ctx.beginPath();
      ctx.moveTo(x, y - bh - lid * 0.36);
      ctx.lineTo(x - w * 0.06, y - bh - lid * 0.24);
      ctx.lineTo(x, y - bh - lid * 0.08);
      ctx.lineTo(x + w * 0.06, y - bh - lid * 0.24);
      ctx.closePath();
      P.fill(rgb(240, 246, 255), t + 0.06);
    } else {
      ctx.beginPath();
      ctx.ellipse(x, y - bh - w * 0.1, w * 0.14, w * 0.17, 0, 0, TAU);
      P.stroke(gold(1), t + 0.04, w * 0.045);
      ctx.beginPath();
      ctx.moveTo(x, y - bh - w * 0.27);
      ctx.lineTo(x - w * 0.08, y - bh - w * 0.35);
      ctx.lineTo(x, y - bh - w * 0.46);
      ctx.lineTo(x + w * 0.08, y - bh - w * 0.35);
      ctx.closePath();
      P.fill(lin(x - w * 0.08, 0, x + w * 0.08, 0, [[0, rgb(200, 220, 255)], [0.5, rgb(255, 255, 255)], [1, rgb(180, 200, 240)]]), t + 0.06);
    }
    P.detail(() => {
      ctx.strokeStyle = "rgba(255,255,255,0.95)";
      ctx.lineWidth = Math.max(1.5, w * 0.012);
      const sy = o.variant === "necklace" ? y - bh - lid * 0.22 : y - bh - w * 0.37;
      for (const a of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
        ctx.beginPath();
        ctx.moveTo(x + w * 0.11 + Math.cos(a) * w * 0.05, sy - w * 0.08 + Math.sin(a) * w * 0.05);
        ctx.lineTo(x + w * 0.11 - Math.cos(a) * w * 0.05, sy - w * 0.08 - Math.sin(a) * w * 0.05);
        ctx.stroke();
      }
    });
  }

  // ---------- champagne bottle and a flute ----------
  function champagne(P, o) {
    const ctx = P.ctx, h = o.h, x = o.x, y = o.y, t = o.t, w = h * 0.24;
    const bottle = () => {
      ctx.beginPath();
      ctx.moveTo(x - w / 2, y);
      ctx.lineTo(x - w / 2, y - h * 0.55);
      ctx.quadraticCurveTo(x - w / 2, y - h * 0.68, x - w * 0.16, y - h * 0.75);
      ctx.lineTo(x - w * 0.16, y - h);
      ctx.lineTo(x + w * 0.16, y - h);
      ctx.lineTo(x + w * 0.16, y - h * 0.75);
      ctx.quadraticCurveTo(x + w / 2, y - h * 0.68, x + w / 2, y - h * 0.55);
      ctx.lineTo(x + w / 2, y);
      ctx.closePath();
    };
    bottle();
    P.fill(lin(x - w / 2, 0, x + w / 2, 0, [[0, rgb(28, 62, 40)], [0.3, rgb(70, 120, 80)], [0.6, rgb(40, 84, 54)], [1, rgb(22, 50, 32)]]), t);
    ctx.beginPath();
    ctx.rect(x - w * 0.17, y - h, w * 0.34, h * 0.2);
    P.fill(lin(x - w * 0.2, 0, x + w * 0.2, 0, [[0, rgb(170, 130, 50)], [0.5, rgb(246, 216, 130)], [1, rgb(160, 120, 44)]]), t + 0.02);
    ctx.beginPath();
    ctx.rect(x - w * 0.46, y - h * 0.44, w * 0.92, h * 0.2);
    P.fill(rgb(240, 230, 204), t + 0.02);
    P.detail(() => {
      outline(ctx, bottle, 2.5, 0.55);
      ctx.strokeStyle = "rgba(200,160,70,0.95)";
      ctx.lineWidth = 3;
      ctx.strokeRect(x - w * 0.4, y - h * 0.42, w * 0.8, h * 0.16);
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect(x - w * 0.34, y - h * 0.62, w * 0.08, h * 0.55);
    });
    // flute
    const fx = x + w * 1.05, fh = h * 0.62, fw = w * 0.55;
    ctx.beginPath();
    ctx.moveTo(fx - fw / 2, y - fh);
    ctx.quadraticCurveTo(fx - fw * 0.45, y - fh * 0.48, fx, y - fh * 0.42);
    ctx.quadraticCurveTo(fx + fw * 0.45, y - fh * 0.48, fx + fw / 2, y - fh);
    ctx.closePath();
    P.fill(lin(fx, y - fh, fx, y - fh * 0.42, [[0, rgb(250, 240, 200)], [0.3, rgb(244, 214, 130)], [1, rgb(220, 180, 90)]]), t + 0.04);
    ctx.beginPath();
    ctx.moveTo(fx, y - fh * 0.42);
    ctx.lineTo(fx, y - fh * 0.06);
    P.stroke(rgb(220, 230, 236), t + 0.04, Math.max(2, w * 0.05));
    ctx.beginPath();
    ctx.ellipse(fx, y - fh * 0.04, fw * 0.4, fw * 0.08, 0, 0, TAU);
    P.fill(rgb(220, 230, 236), t + 0.04);
    P.detail(() => {
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc(fx + (hash(i) - 0.5) * fw * 0.5, y - fh * (0.55 + hash(i + 9) * 0.38), Math.max(1.5, fw * 0.03), 0, TAU);
        ctx.fill();
      }
    });
  }

  // ---------- heart balloon on a string ----------
  const BALLOON = { red: [226, 40, 60], pink: [244, 150, 180], gold: [232, 192, 100] };
  // o: {x, y (string end), cx, cy (balloon centre), s (size), variant, t}
  function balloon(P, o) {
    const ctx = P.ctx, c = BALLOON[o.variant] || BALLOON.red, s = o.s, t = o.t;
    const bottom = { x: o.cx, y: o.cy + s * 0.5 };
    ctx.beginPath();
    ctx.moveTo(o.x, o.y);
    ctx.bezierCurveTo(o.x + 40, o.y - 120, bottom.x - 60, bottom.y + 140, bottom.x, bottom.y + 18);
    P.stroke(rgb(226, 226, 220), [o.x, o.y, t, bottom.x, bottom.y, t + 0.04], 3);
    const heart = () => {
      ctx.beginPath();
      ctx.moveTo(bottom.x, bottom.y);
      ctx.bezierCurveTo(o.cx - s * 0.7, o.cy + s * 0.05, o.cx - s * 0.6, o.cy - s * 0.75, o.cx, o.cy - s * 0.32);
      ctx.bezierCurveTo(o.cx + s * 0.6, o.cy - s * 0.75, o.cx + s * 0.7, o.cy + s * 0.05, bottom.x, bottom.y);
      ctx.closePath();
    };
    heart();
    P.fill((cx) => {
      const g = cx.createRadialGradient(o.cx - s * 0.2, o.cy - s * 0.25, s * 0.05, o.cx, o.cy, s * 0.8);
      g.addColorStop(0, c3(c, 1.35));
      g.addColorStop(0.5, c3(c, 1));
      g.addColorStop(1, c3(c, 0.6));
      return g;
    }, t + 0.04);
    path(ctx, [{ x: bottom.x - 10, y: bottom.y + 16 }, { x: bottom.x + 10, y: bottom.y + 16 }, { x: bottom.x, y: bottom.y - 2 }]);
    P.fill(c3(c, 0.8), t + 0.05);
    P.detail(() => {
      outline(ctx, heart, 2.5, 0.45);
      ctx.strokeStyle = "rgba(255,255,255,0.8)";
      ctx.lineWidth = s * 0.05;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(o.cx - s * 0.22, o.cy - s * 0.2, s * 0.16, Math.PI * 1.05, Math.PI * 1.5);
      ctx.stroke();
    });
  }

  Object.assign(F, { plush, perfume, macarons, candle, jewelry, champagne, balloon, PLUSH_SPECIES: SPECIES });
  F.teddy = (P, o) => plush(P, Object.assign({ kind: "teddy" }, o));
})(typeof window !== "undefined" ? window : globalThis);
