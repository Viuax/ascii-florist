/*
 * Wrapping styles. Each draws in two parts around the flowers:
 *   part "back"  - behind the greenery and heads
 *   part "front" - in front of the stems and the lowest heads
 * w: {style, color (c1), c2, texture, C {x, y} dome centre, a, b dome radii,
 *     bind {x, y}, bottom, t, part}
 */
(function (root) {
  "use strict";
  const F = root.Flora;
  const { rgb, lin, path } = F;
  const TAU = Math.PI * 2;
  const c3 = (c, k) => rgb(c[0], c[1], c[2], k == null ? 1 : k);
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const hash = (i) => {
    const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const edge = (P, pts, a, w) => P.detail(() => {
    path(P.ctx, pts);
    P.ctx.strokeStyle = `rgba(0,0,0,${a == null ? 0.45 : a})`;
    P.ctx.lineWidth = w || 3;
    P.ctx.stroke();
  });
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // A sheet of paper standing out from (x, y) toward angle ang: two halves
  // shaded differently so it reads as folded down the middle.
  function sheet(P, x, y, ang, L, W, c, t, slant) {
    const dx = Math.cos(ang), dy = Math.sin(ang), px = -dy, py = dx;
    const at = (u, v) => ({ x: x + dx * u + px * v, y: y + dy * u + py * v });
    const s = slant || 0.1;
    const base0 = at(0, -W * 0.22), base1 = at(0, W * 0.22);
    const tip0 = at(L * (1 - s), -W / 2), tipM = at(L, 0), tip1 = at(L * (1 - s * 0.4), W / 2);
    const left = [base0, tip0, tipM, at(0, 0)], right = [at(0, 0), tipM, tip1, base1];
    path(P.ctx, left);
    P.fill(lin(x, y, tipM.x, tipM.y, [[0, c3(c, 0.7)], [1, c3(c, 0.92)]]), t);
    path(P.ctx, right);
    P.fill(lin(x, y, tipM.x, tipM.y, [[0, c3(c, 0.95)], [1, c3(c, 1.16)]]), t);
    edge(P, [base0, tip0, tipM, tip1, base1], 0.55, 4);
    P.detail(() => {
      P.ctx.strokeStyle = "rgba(255,255,255,0.85)";
      P.ctx.lineWidth = 7;
      P.ctx.beginPath();
      P.ctx.moveTo(tip0.x, tip0.y);
      P.ctx.lineTo(tipM.x, tipM.y);
      P.ctx.lineTo(tip1.x, tip1.y);
      P.ctx.stroke();
    });
  }

  // The shadowed inside of the wrap, so the flowers stand off the paper.
  function innerShadow(P, w) {
    const { C, a, b } = w;
    P.ctx.beginPath();
    P.ctx.ellipse(C.x, C.y + b * 0.08, a * 1.02, b * 1.02, 0, 0, TAU);
    P.fill((ctx) => {
      const g = ctx.createRadialGradient(C.x, C.y, a * 0.3, C.x, C.y + b * 0.08, a * 1.04);
      g.addColorStop(0, "rgba(22,10,14,0.92)");
      g.addColorStop(0.8, "rgba(40,18,24,0.7)");
      g.addColorStop(1, "rgba(60,26,34,0)");
      return g;
    }, w.t);
  }

  // Pleated paper gathered from a wide top edge down to the tie, then flaring out.
  function skirt(P, w, c, x0, x1, y0, flare) {
    const B = w.bind, t = w.t;
    const top = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: B.x + 55, y: B.y }, { x: B.x - 55, y: B.y }];
    path(P.ctx, top);
    P.fill(lin(x0, 0, x1, 0, [[0, c3(c, 0.7)], [0.45, c3(c, 1.02)], [1, c3(c, 0.74)]]), t);
    P.detail(() => {
      P.ctx.strokeStyle = "rgba(0,0,0,0.28)";
      P.ctx.lineWidth = 3;
      for (let i = 1; i < 6; i++) {
        P.ctx.beginPath();
        P.ctx.moveTo(x0 + ((x1 - x0) * i) / 6, y0);
        P.ctx.lineTo(B.x - 50 + (100 * i) / 6, B.y);
        P.ctx.stroke();
      }
    });
    edge(P, top, 0.4, 2.5);
    if (!flare) return;
    // crumpled flare below the tie
    const n = 9, bot = w.bottom, half = flare;
    for (let i = 0; i < n; i++) {
      const xa = B.x - half + ((2 * half) * i) / n, xb = B.x - half + ((2 * half) * (i + 1)) / n;
      const tri = [{ x: B.x - 40 + (80 * i) / n, y: B.y + 4 }, { x: B.x - 40 + (80 * (i + 1)) / n, y: B.y + 4 }, { x: xb, y: bot - (i % 2 ? 0 : 36) }, { x: xa, y: bot - (i % 2 ? 36 : 0) }];
      path(P.ctx, tri);
      P.fill(c3(c, i % 2 ? 0.78 : 1.02), t);
      edge(P, tri, 0.3, 2);
    }
  }

  const STYLES = {
    // Korean layered fan, like the reference: sheets fanned behind, crossing sheets in front.
    fan: {
      back(P, w) {
        const { C, a, b } = w;
        const R = Math.max(a, b) * 1.34, n = 8;
        const white = w.c2 || [250, 248, 244];
        // a few tall white sheets at the back, then the pink fan in front of them
        const sheets = [];
        // pink sheets alternate light and deep so each one reads on its own
        for (let i = 0; i < n; i++) {
          const tone = i % 2 ? 0.88 : 1.08;
          sheets.push({ ang: -Math.PI - 0.4 + ((Math.PI + 0.8) * (i + 0.5)) / n, c: w.color.map((v) => v * tone), k: 1, layer: 1 });
        }
        for (const f of [0.16, 0.36, 0.7]) sheets.push({ ang: -Math.PI + Math.PI * f, c: white, k: 1.14, layer: 0 });
        sheets.sort((p, q) => p.layer - q.layer).forEach((sh, i) => {
          const ax = C.x + Math.cos(sh.ang) * a * 0.18, ay = C.y + Math.sin(sh.ang) * b * 0.18;
          let L = R * sh.k * (0.92 + hash(i * 7) * 0.14);
          if (Math.cos(sh.ang) < -0.01) L = Math.min(L, (ax - 12) / -Math.cos(sh.ang));
          if (Math.cos(sh.ang) > 0.01) L = Math.min(L, (988 - ax) / Math.cos(sh.ang));
          if (Math.sin(sh.ang) < -0.01) L = Math.min(L, (ay - 12) / -Math.sin(sh.ang));
          sheet(P, ax, ay, sh.ang, L, a * (sh.layer ? 0.7 : 0.64), sh.c, w.t + sh.layer * 0.01, 0.14 + hash(i) * 0.12);
        });
        innerShadow(P, w);
      },
      front(P, w) {
        const { C, a, b } = w;
        skirt(P, w, w.color, C.x - a * 0.5, C.x + a * 0.5, C.y + b * 0.9, a * 0.62);
        // two sheets curving around the bottom of the flowers, meeting at the front
        for (const sd of [-1, 1]) {
          const pts = [];
          for (let k = 0; k <= 10; k++) {
            const th = Math.PI / 2 + sd * (0.12 + (k / 10) * 1.42);
            pts.push({ x: C.x + Math.cos(th) * a * 1.14, y: C.y + b * 0.12 + Math.sin(th) * b * 1.06 });
          }
          for (let k = 10; k >= 0; k--) {
            const th = Math.PI / 2 + sd * (0.02 + (k / 10) * 1.42);
            pts.push({ x: C.x + Math.cos(th) * a * 0.84, y: C.y + b * 0.12 + Math.sin(th) * b * 0.8 });
          }
          path(P.ctx, pts);
          P.fill(lin(C.x + sd * a, C.y, C.x, C.y + b * 1.1, [[0, c3(w.color, sd < 0 ? 1.08 : 0.92)], [1, c3(w.color, sd < 0 ? 0.8 : 0.7)]]), w.t + 0.02);
          edge(P, pts, 0.6, 4);
          P.detail(() => {
            P.ctx.strokeStyle = "rgba(255,255,255,0.55)";
            P.ctx.lineWidth = 5;
            P.ctx.beginPath();
            pts.slice(11).forEach((q, k) => (k ? P.ctx.lineTo(q.x, q.y) : P.ctx.moveTo(q.x, q.y)));
            P.ctx.stroke();
          });
        }
      },
    },

    // glossy sheets rolled into curls around a white tissue lining (owner's reference)
    rolled: {
      horn(P, x, y, ang, L, W, c, t) {
        sheet(P, x, y, ang, L, W, c, t, 0.05);
        const dx = Math.cos(ang), dy = Math.sin(ang);
        const tx = x + dx * L * 0.97, ty = y + dy * L * 0.97;
        // the rolled lip: an oval opening, its inside catching the light
        P.ctx.beginPath();
        P.ctx.ellipse(tx, ty, W * 0.5, W * 0.2, ang + Math.PI / 2, 0, TAU);
        P.fill(lin(tx - W / 2, ty, tx + W / 2, ty, [[0, c3(c, 0.6)], [0.5, rgb(150, 150, 160)], [1, c3(c, 0.7)]]), t + 0.01);
        P.detail(() => {
          P.ctx.strokeStyle = "rgba(255,255,255,0.55)";
          P.ctx.lineWidth = Math.max(2, W * 0.04);
          P.ctx.beginPath();
          P.ctx.ellipse(tx, ty, W * 0.5, W * 0.2, ang + Math.PI / 2, Math.PI, TAU);
          P.ctx.stroke();
          // a glossy streak down the sheet
          P.ctx.strokeStyle = "rgba(255,255,255,0.3)";
          P.ctx.lineWidth = Math.max(2, W * 0.06);
          P.ctx.beginPath();
          P.ctx.moveTo(x + dx * L * 0.2 - dy * W * 0.15, y + dy * L * 0.2 + dx * W * 0.15);
          P.ctx.lineTo(x + dx * L * 0.85 - dy * W * 0.25, y + dy * L * 0.85 + dx * W * 0.25);
          P.ctx.stroke();
        });
      },
      back(P, w) {
        const { C, a, b } = w, n = 9, R = Math.max(a, b) * 1.28;
        for (let i = 0; i < n; i++) {
          const ang = -Math.PI - 0.45 + ((Math.PI + 0.9) * (i + 0.5)) / n;
          const ax = C.x + Math.cos(ang) * a * 0.2, ay = C.y + Math.sin(ang) * b * 0.2;
          let L = R * (0.92 + hash(i * 5) * 0.12);
          if (Math.cos(ang) < -0.01) L = Math.min(L, (ax - 14) / -Math.cos(ang));
          if (Math.cos(ang) > 0.01) L = Math.min(L, (986 - ax) / Math.cos(ang));
          if (Math.sin(ang) < -0.01) L = Math.min(L, (ay - 14) / -Math.sin(ang));
          STYLES.rolled.horn(P, ax, ay, ang, L, a * 0.5, w.color.map((v) => v * (i % 2 ? 1.25 : 1)), w.t);
        }
        // white tissue lining around the flowers
        P.ctx.beginPath();
        P.ctx.ellipse(C.x, C.y + b * 0.1, a * 1.02, b * 1.0, 0, 0, TAU);
        P.fill((ctx) => {
          const g = ctx.createRadialGradient(C.x, C.y, a * 0.3, C.x, C.y + b * 0.1, a * 1.02);
          g.addColorStop(0, c3(w.c2, 0.55));
          g.addColorStop(1, c3(w.c2, 0.95));
          return g;
        }, w.t + 0.01);
      },
      front(P, w) {
        const { C, a, b } = w;
        skirt(P, w, w.color, C.x - a * 0.5, C.x + a * 0.5, C.y + b * 0.9, a * 0.6);
        for (const sd of [-1, 1]) STYLES.rolled.horn(P, C.x + sd * a * 0.1, C.y + b * 1.05, Math.PI / 2 + sd * 1.15, a * 0.95, a * 0.42, w.color, w.t + 0.02);
      },
    },

    // white sheets edged in black that curl into loops at the bottom (owner's reference)
    trim: {
      edged(P, x, y, ang, L, W, w, t) {
        sheet(P, x, y, ang, L, W, w.color, t, 0.06);
        const dx = Math.cos(ang), dy = Math.sin(ang), px = -dy, py = dx;
        const at = (u, v) => ({ x: x + dx * u + px * v, y: y + dy * u + py * v });
        P.detail(() => {
          const ctx = P.ctx;
          ctx.strokeStyle = c3(w.c2);
          ctx.lineWidth = Math.max(3, W * 0.07);
          ctx.lineJoin = "round";
          ctx.beginPath();
          const pts = [at(0, -W * 0.22), at(L * 0.94, -W / 2), at(L, 0), at(L * 0.98, W / 2), at(0, W * 0.22)];
          ctx.moveTo(pts[0].x, pts[0].y);
          for (const q of pts.slice(1)) ctx.lineTo(q.x, q.y);
          ctx.stroke();
        });
      },
      back(P, w) {
        const { C, a, b } = w, R = Math.max(a, b) * 1.3;
        for (const [n, k, off] of [[7, 1.08, 0.5], [8, 0.96, 0]]) {
          for (let i = 0; i < n; i++) {
            const ang = -Math.PI - 0.42 + ((Math.PI + 0.84) * (i + off + 0.25)) / n;
            const ax = C.x + Math.cos(ang) * a * 0.18, ay = C.y + Math.sin(ang) * b * 0.18;
            let L = R * k;
            if (Math.cos(ang) < -0.01) L = Math.min(L, (ax - 14) / -Math.cos(ang));
            if (Math.cos(ang) > 0.01) L = Math.min(L, (986 - ax) / Math.cos(ang));
            if (Math.sin(ang) < -0.01) L = Math.min(L, (ay - 14) / -Math.sin(ang));
            STYLES.trim.edged(P, ax, ay, ang, L, a * 0.55, w, w.t);
          }
        }
        innerShadow(P, w);
      },
      front(P, w) {
        const { C, a, b, bind } = w;
        // a white sleeve with a black edge
        const sl = [{ x: C.x - a * 0.42, y: C.y + b * 0.92 }, { x: C.x + a * 0.42, y: C.y + b * 0.92 }, { x: bind.x + 60, y: w.bottom }, { x: bind.x - 60, y: w.bottom }];
        path(P.ctx, sl);
        P.fill(lin(sl[0].x, 0, sl[1].x, 0, [[0, c3(w.color, 0.82)], [0.5, c3(w.color, 1)], [1, c3(w.color, 0.85)]]), w.t);
        edge(P, sl, 0.9, Math.max(3, a * 0.03));
        // loops curling along the lower rim
        const n = 9;
        for (let i = 0; i < n; i++) {
          const th = Math.PI * 0.12 + (Math.PI * 0.76 * i) / (n - 1);
          const cx = C.x + Math.cos(th) * a * 1.0, cy = C.y + b * 0.15 + Math.sin(th) * b * 0.98, r = a * 0.075;
          P.ctx.beginPath();
          P.ctx.arc(cx, cy, r, 0, TAU);
          P.fill(c3(w.color, 0.95), w.t + 0.02);
          P.ctx.beginPath();
          P.ctx.arc(cx, cy, r, 0, TAU);
          P.stroke(c3(w.c2), w.t + 0.02, Math.max(3, a * 0.022));
        }
      },
    },

    // classic cone (the original wrap)
    cone: {
      geo(w) {
        const top = w.C.y + w.b * 0.62;
        return { x: w.bind.x, y: top, w: Math.max(300, 2 * w.a * 0.95), h: w.bottom - top, color: w.color, texture: w.texture };
      },
      back: (P, w) => F.wrapPaper(P, Object.assign({ part: "back", t: w.t }, STYLES.cone.geo(w))),
      front: (P, w) => F.wrapPaper(P, Object.assign({ part: "front", t: w.t + 0.03 }, STYLES.cone.geo(w))),
    },

    // round posy in a scalloped collar
    collar: {
      ring(w, k, n, ph) {
        const pts = [];
        for (let i = 0; i < 72; i++) {
          const th = (i / 72) * TAU, r = 1 + 0.06 * Math.abs(Math.sin((th * n) / 2 + ph));
          pts.push({ x: w.C.x + Math.cos(th) * w.a * k * r, y: w.C.y + w.b * 0.1 + Math.sin(th) * w.b * k * r });
        }
        return pts;
      },
      back(P, w) {
        const outer = STYLES.collar.ring(w, 1.3, 26, 0), inner = STYLES.collar.ring(w, 1.15, 22, 1);
        path(P.ctx, outer);
        P.fill((ctx) => {
          const g = ctx.createRadialGradient(w.C.x, w.C.y, w.a * 0.6, w.C.x, w.C.y, w.a * 1.35);
          g.addColorStop(0, c3(w.color, 0.75));
          g.addColorStop(1, c3(w.color, 1.08));
          return g;
        }, w.t);
        edge(P, outer, 0.35, 2.5);
        path(P.ctx, inner);
        P.fill(c3(w.c2, 0.95), w.t + 0.01);
        edge(P, inner, 0.3, 2);
        innerShadow(P, w);
      },
      front(P, w) {
        const { C, a, b, bind } = w;
        const sl = [{ x: C.x - a * 0.36, y: C.y + b * 0.95 }, { x: C.x + a * 0.36, y: C.y + b * 0.95 }, { x: bind.x + 46, y: w.bottom }, { x: bind.x - 46, y: w.bottom }];
        path(P.ctx, sl);
        P.fill(lin(sl[0].x, 0, sl[1].x, 0, [[0, c3(w.color, 0.7)], [0.5, c3(w.color, 1)], [1, c3(w.color, 0.72)]]), w.t);
        edge(P, sl, 0.4, 2.5);
        // the collar's front lip, in front of the lowest flowers
        const outer = STYLES.collar.ring(w, 1.3, 26, 0).filter((p) => p.y > C.y + b * 0.75);
        const inner = STYLES.collar.ring(w, 1.0, 26, 0).filter((p) => p.y > C.y + b * 0.75).reverse();
        if (outer.length > 2 && inner.length > 2) {
          const lip = outer.concat(inner);
          path(P.ctx, lip);
          P.fill(c3(w.color, 1.02), w.t + 0.02);
          edge(P, lip, 0.35, 2.5);
        }
      },
    },

    // two square sheets turned like diamonds, folded front with a turned-down corner
    diamond: {
      back(P, w) {
        const { C, a, b } = w;
        for (const [c, rot, k, dy] of [[w.c2, -0.12, 1.0, 0.05], [w.color, 0.3, 0.92, 0.15]]) {
          const s = a * 1.3 * k, cx = C.x, cy = C.y + b * dy;
          const pts = [0, 1, 2, 3].map((i) => ({ x: clamp(cx + Math.cos(rot + (i * Math.PI) / 2) * s, 10, 990), y: Math.max(10, cy + Math.sin(rot + (i * Math.PI) / 2) * s) }));
          path(P.ctx, pts);
          P.fill(lin(cx - s, cy - s, cx + s, cy + s, [[0, c3(c, 1.06)], [1, c3(c, 0.78)]]), w.t);
          edge(P, pts, 0.4, 2.5);
        }
      },
      front(P, w) {
        const { C, a, b, bind } = w;
        const front = [{ x: C.x - a * 0.98, y: C.y + b * 0.58 }, { x: C.x + a * 0.98, y: C.y + b * 0.45 }, { x: bind.x + 40, y: w.bottom }, { x: bind.x - 40, y: w.bottom }];
        path(P.ctx, front);
        P.fill(lin(front[0].x, 0, front[1].x, 0, [[0, c3(w.color, 0.74)], [0.4, c3(w.color, 1.04)], [1, c3(w.color, 0.8)]]), w.t + 0.02);
        edge(P, front, 0.45, 3);
        // turned-down corner shows the paper's pale inside
        const flap = [front[0], { x: C.x - a * 0.38, y: C.y + b * 0.66 }, { x: C.x - a * 0.7, y: C.y + b * 1.08 }];
        path(P.ctx, flap);
        P.fill(c3(w.c2, 0.98), w.t + 0.03);
        edge(P, flap, 0.4, 2.5);
      },
    },

    // Paris market: loose printed sheets
    news: {
      print(P, pts, seed) {
        P.detail(() => {
          const ctx = P.ctx;
          ctx.save();
          path(ctx, pts);
          ctx.clip();
          const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
          const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
          ctx.strokeStyle = "rgba(40,40,40,0.6)";
          ctx.lineWidth = 5;
          for (let y = y0 + 10, r = 0; y < y1; y += 22, r++) {
            for (let x = x0 + 14; x < x1; x += 140) {
              const len = 110 * (0.55 + hash(seed + r * 11 + x) * 0.45);
              ctx.beginPath();
              ctx.moveTo(x, y);
              ctx.lineTo(x + len, y - 5);
              ctx.stroke();
            }
          }
          ctx.fillStyle = "rgba(30,30,30,0.7)";
          ctx.fillRect(x0 + 20, y0 + 20, Math.min(220, (x1 - x0) * 0.5), 26);
          ctx.restore();
        });
      },
      back(P, w) {
        const { C, a, b, bind } = w;
        for (const [rot, dx, k] of [[0.16, a * 0.1, 0.94], [-0.1, -a * 0.05, 1.0]]) {
          const cx = C.x + dx, top = Math.max(15, C.y - b * 1.3), hw = a * 0.78;
          const pts = [{ x: cx - hw, y: top }, { x: cx + hw, y: top + 20 }, { x: cx + hw * 0.6, y: bind.y }, { x: cx - hw * 0.6, y: bind.y }].map((p) => {
            const ox = p.x - cx, oy = p.y - C.y;
            return { x: clamp(cx + ox * Math.cos(rot) - oy * Math.sin(rot), 10, 990), y: C.y + ox * Math.sin(rot) + oy * Math.cos(rot) };
          });
          path(P.ctx, pts);
          P.fill(c3(w.color, k), w.t);
          STYLES.news.print(P, pts, rot * 100);
          edge(P, pts, 0.4, 2.5);
        }
      },
      front(P, w) {
        const { C, a, b, bind } = w;
        const pts = [{ x: C.x - a * 0.98, y: C.y + b * 0.25 }, { x: C.x + a * 0.9, y: C.y + b * 0.78 }, { x: bind.x + 70, y: w.bottom }, { x: bind.x - 85, y: w.bottom }];
        path(P.ctx, pts);
        P.fill(lin(pts[0].x, 0, pts[1].x, 0, [[0, c3(w.color, 0.82)], [0.5, c3(w.color, 1.04)], [1, c3(w.color, 0.86)]]), w.t + 0.02);
        STYLES.news.print(P, pts, 7);
        edge(P, pts, 0.45, 3);
      },
    },

    // tulle cloud: soft puffs all around, ruffled sleeve
    ruffle: {
      back(P, w) {
        const { C, a, b } = w;
        for (let i = 0; i < 20; i++) {
          const th = (i / 20) * TAU + 0.1, r = a * (0.34 + hash(i) * 0.08);
          const x = clamp(C.x + Math.cos(th) * a * 1.02, r * 0.6, 1000 - r * 0.6), y = Math.max(r * 0.6, C.y + b * 0.12 + Math.sin(th) * b * 1.0);
          const c = i % 2 ? w.c2 : w.color;
          P.ctx.beginPath();
          P.ctx.ellipse(x, y, r, r * 0.8, th, 0, TAU);
          P.fill((ctx) => {
            const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
            g.addColorStop(0, rgba(c, 0.95));
            g.addColorStop(1, rgba(c, 0.55));
            return g;
          }, w.t);
          P.detail(() => {
            P.ctx.strokeStyle = "rgba(255,255,255,0.6)";
            P.ctx.lineWidth = 3;
            P.ctx.beginPath();
            for (let k = 0; k <= 24; k++) {
              const q = (k / 24) * TAU, rr = r * (1 + 0.06 * Math.sin(q * 9));
              const px = x + Math.cos(q) * rr, py = y + Math.sin(q) * rr * 0.8;
              k ? P.ctx.lineTo(px, py) : P.ctx.moveTo(px, py);
            }
            P.ctx.stroke();
          });
        }
        innerShadow(P, w);
      },
      front(P, w) {
        const { C, a, b, bind } = w;
        const pts = [];
        for (let i = 0; i <= 16; i++) {
          const x = C.x - a * 0.72 + (a * 1.44 * i) / 16;
          pts.push({ x, y: C.y + b * 0.68 + (i % 2 ? 22 : -6) + Math.abs(i - 8) * 4 });
        }
        pts.push({ x: bind.x + 50, y: bind.y }, { x: bind.x - 50, y: bind.y });
        path(P.ctx, pts);
        P.fill(lin(C.x - a, 0, C.x + a, 0, [[0, c3(w.color, 0.8)], [0.5, c3(w.color, 1.04)], [1, c3(w.color, 0.82)]]), w.t + 0.02);
        edge(P, pts, 0.35, 2.5);
        skirt(P, w, w.c2, bind.x - 50, bind.x + 50, bind.y - 2, a * 0.5);
      },
    },

    // round hat box: flowers sit in it, stems hidden
    box: {
      geo(w) {
        const top = w.C.y + w.b * 0.55;
        return { top, rx: w.a * 0.98, ry: w.a * 0.2, bot: w.bottom + 30 };
      },
      back(P, w) {
        const g = STYLES.box.geo(w);
        P.ctx.beginPath();
        P.ctx.ellipse(w.C.x, g.top, g.rx, g.ry, 0, 0, TAU);
        P.fill(c3(w.color, 0.75), w.t);
      },
      front(P, w) {
        const g = STYLES.box.geo(w), x = w.C.x;
        const body = () => {
          P.ctx.beginPath();
          P.ctx.moveTo(x - g.rx, g.top);
          P.ctx.lineTo(x - g.rx, g.bot);
          P.ctx.ellipse(x, g.bot, g.rx, g.ry, 0, Math.PI, 0, true);
          P.ctx.lineTo(x + g.rx, g.top);
          P.ctx.ellipse(x, g.top, g.rx, g.ry, 0, 0, Math.PI);
          P.ctx.closePath();
        };
        body();
        P.fill(lin(x - g.rx, 0, x + g.rx, 0, [[0, c3(w.color, 0.75)], [0.3, c3(w.color, 1.25)], [0.6, c3(w.color, 1.0)], [1, c3(w.color, 0.7)]]), w.t + 0.02);
        // gold rim
        P.ctx.beginPath();
        P.ctx.ellipse(x, g.top, g.rx, g.ry, 0, 0, Math.PI);
        P.stroke(c3(w.c2), w.t + 0.03, 14);
        P.ctx.beginPath();
        P.ctx.ellipse(x, g.top + (g.bot - g.top) * 0.12, g.rx, g.ry, 0, 0, Math.PI);
        P.stroke(c3(w.c2, 0.85), w.t + 0.03, 6);
        P.detail(() => {
          body();
          P.ctx.strokeStyle = "rgba(0,0,0,0.5)";
          P.ctx.lineWidth = 3;
          P.ctx.stroke();
          P.ctx.fillStyle = rgba(w.c2, 0.9);
          P.ctx.font = `italic ${g.rx * 0.16}px Georgia, serif`;
          P.ctx.fillText("fleurs", x - g.rx * 0.22, g.top + (g.bot - g.top) * 0.62);
        });
      },
    },

    // clear sleeve with white polka dots
    clear: {
      dots(P, pts, seed) {
        P.detail(() => {
          const ctx = P.ctx;
          ctx.save();
          path(ctx, pts);
          ctx.clip();
          ctx.fillStyle = "rgba(255,255,255,0.85)";
          for (let i = 0; i < 90; i++) {
            ctx.beginPath();
            ctx.arc(100 + hash(seed + i) * 800, 60 + hash(seed + i + 500) * 1150, 9, 0, TAU);
            ctx.fill();
          }
          ctx.strokeStyle = "rgba(255,255,255,0.5)";
          ctx.lineWidth = 4;
          for (let i = 0; i < 7; i++) {
            const x = 150 + hash(seed + i + 77) * 700, y = 200 + hash(seed + i + 99) * 800;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + 30, y + 120);
            ctx.stroke();
          }
          ctx.restore();
        });
      },
      back(P, w) {
        const { C, a, b, bind } = w;
        const pts = [{ x: Math.max(10, C.x - a * 1.12), y: Math.max(12, C.y - b * 0.95) }, { x: Math.min(990, C.x + a * 1.12), y: Math.max(12, C.y - b * 1.05) }, { x: bind.x + a * 0.4, y: bind.y }, { x: bind.x - a * 0.4, y: bind.y }];
        path(P.ctx, pts);
        P.fill(rgba(w.color, 0.22), w.t);
        STYLES.clear.dots(P, pts, 3);
        P.detail(() => {
          path(P.ctx, pts);
          P.ctx.strokeStyle = "rgba(230,245,255,0.7)";
          P.ctx.lineWidth = 4;
          P.ctx.stroke();
        });
      },
      front(P, w) {
        const { C, a, b, bind } = w;
        const pts = [{ x: C.x - a * 0.95, y: C.y + b * 0.5 }, { x: C.x + a * 0.95, y: C.y + b * 0.42 }, { x: bind.x + 45, y: w.bottom }, { x: bind.x - 45, y: w.bottom }];
        path(P.ctx, pts);
        P.fill(rgba(w.color, 0.26), w.t + 0.02);
        STYLES.clear.dots(P, pts, 9);
        P.detail(() => {
          path(P.ctx, pts);
          P.ctx.strokeStyle = "rgba(230,245,255,0.7)";
          P.ctx.lineWidth = 4;
          P.ctx.stroke();
        });
      },
    },
  };

  function wrapStyle(P, w, part) {
    const st = STYLES[w.style] || STYLES.cone;
    st[part](P, w);
  }

  Object.assign(F, { wrapStyle, WRAP_STYLES: STYLES });
})(typeof window !== "undefined" ? window : globalThis);
