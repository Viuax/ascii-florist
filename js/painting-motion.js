/*
 * Painting motion: brings a bouquet's painting to life once it has formed.
 *   PaintingMotion.create(stageCanvas, image, cfg) -> null (no WebGL2) | layer
 *   layer.layout({W, H, dpr, cell, gx, gy, cols, rows, covered}); layer.show(); layer.hide(); layer.destroy()
 * The engine (js/ascii-engine.js) calls this when it hands the painting over:
 * from then on the painting moves on this layer, just under the stage canvas,
 * drawn in the same dots on the same grid (and with the same glow), so the
 * hand-over can't be seen. The bouquet keeps its own dots on the stage canvas;
 * cells it covers ("covered") stay empty here.
 *
 * The motion comes from the painting itself and never moves it as a whole:
 *  - round each glowing light the strokes circulate in place, as a current
 *    of paint (turning with the heart, fading out past the halo, drawn
 *    slightly inward), at its own speed and direction; its gold breathes softly
 *  - the blue swirls turn the same way, without the glow
 *  - everywhere else in the sky the paint flows along its own brushstrokes
 *    (their directions are measured from the image when it loads), circulating
 *    round the nearest lights, with a slow wave of wind across it
 *  - the water: ripples of several sizes travel across it with the wind, the
 *    strokes drift along their own direction, and the gold reflections
 *    shimmer and stretch as the ripples pass under them
 *  - the land and village stay still; only their lit windows glow a little
 * Flowing parts use the flow-map technique (two samples, each advected for
 * half a cycle and cross-faded), so strokes travel continuously without ever
 * being smeared out, and everything loops seamlessly. The motion eases in
 * over a few seconds from the still picture.
 *
 * cfg (in the painting's own coordinates, 0..1 across and down; r and the
 * speeds in widths of the painting):
 *   lights: [[x, y, r, spin], ...]  spin: radians per second, + = clockwise on screen
 *   swirls: [[x, y, r, spin], ...]
 *   sky:    [[x, y], ...]  the skyline (sky above it), left to right
 *   shore:  [[x, y], ...]  where the water starts (water below it)
 */
(function (root) {
  "use strict";

  const MAX_LIGHTS = 10, MAX_SWIRLS = 8, MAX_LINE = 8;
  const EASE_IN = 1.2; // seconds for the motion to grow from the still picture

  // ---------------------------------------------------------- brushstrokes --
  // The direction of the strokes everywhere in the painting, from its
  // structure tensor (strokes run across the brightness gradient), signed so
  // that they flow round the lights in the sky and with the wind on the water.
  function strokeField(img, cfg) {
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const fw = 184, fh = Math.round((fw * ih) / iw);
    const cv = document.createElement("canvas");
    cv.width = fw;
    cv.height = fh;
    const x = cv.getContext("2d", { willReadFrequently: true });
    x.drawImage(img, 0, 0, fw, fh);
    const px = x.getImageData(0, 0, fw, fh).data;
    const n = fw * fh, L = new Float32Array(n);
    for (let i = 0; i < n; i++) L[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
    const at = (xx, yy) => L[Math.min(fh - 1, Math.max(0, yy)) * fw + Math.min(fw - 1, Math.max(0, xx))];
    let A = new Float32Array(n), B = new Float32Array(n), C = new Float32Array(n);
    for (let yy = 0; yy < fh; yy++) {
      for (let xx = 0; xx < fw; xx++) {
        const gx = at(xx + 1, yy - 1) + 2 * at(xx + 1, yy) + at(xx + 1, yy + 1) - at(xx - 1, yy - 1) - 2 * at(xx - 1, yy) - at(xx - 1, yy + 1);
        const gy = at(xx - 1, yy + 1) + 2 * at(xx, yy + 1) + at(xx + 1, yy + 1) - at(xx - 1, yy - 1) - 2 * at(xx, yy - 1) - at(xx + 1, yy - 1);
        const i = yy * fw + xx;
        A[i] = gx * gx;
        B[i] = gx * gy;
        C[i] = gy * gy;
      }
    }
    // smooth the tensor (box blur, both ways, twice)
    const blur = (S) => {
      const T = new Float32Array(n), R = 3;
      for (let pass = 0; pass < 2; pass++) {
        for (let yy = 0; yy < fh; yy++) {
          for (let xx = 0; xx < fw; xx++) {
            let s = 0, m = 0;
            for (let k = -R; k <= R; k++) {
              const q = xx + k;
              if (q >= 0 && q < fw) {
                s += S[yy * fw + q];
                m++;
              }
            }
            T[yy * fw + xx] = s / m;
          }
        }
        for (let xx = 0; xx < fw; xx++) {
          for (let yy = 0; yy < fh; yy++) {
            let s = 0, m = 0;
            for (let k = -R; k <= R; k++) {
              const q = yy + k;
              if (q >= 0 && q < fh) {
                s += T[q * fw + xx];
                m++;
              }
            }
            S[yy * fw + xx] = s / m;
          }
        }
      }
      return S;
    };
    A = blur(A);
    B = blur(B);
    C = blur(C);
    const aspect = ih / iw, out = new Uint8Array(n * 4);
    const line = (pts, u) => {
      if (u <= pts[0][0]) return pts[0][1];
      for (let i = 1; i < pts.length; i++) {
        if (u <= pts[i][0]) return pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * (u - pts[i - 1][0])) / (pts[i][0] - pts[i - 1][0]);
      }
      return pts[pts.length - 1][1];
    };
    const spinners = (cfg.lights || []).concat(cfg.swirls || []);
    for (let yy = 0; yy < fh; yy++) {
      for (let xx = 0; xx < fw; xx++) {
        const i = yy * fw + xx, u = (xx + 0.5) / fw, v = (yy + 0.5) / fh;
        const a = A[i], b = B[i], c = C[i];
        const th = 0.5 * Math.atan2(2 * b, a - c) + Math.PI / 2; // along the stroke
        let dx = Math.cos(th), dy = Math.sin(th);
        const tr = (a + c) / 2, df = Math.sqrt(((a - c) / 2) ** 2 + b * b);
        const coh = tr > 1e-3 ? (df / tr) ** 2 : 0;
        // which way along the stroke: round the nearby lights in the sky, with the wind on the water
        let rx = 0.25, ry = 0;
        if (v > line(cfg.shore, u)) {
          rx = 1;
        } else {
          for (const [cx, cy, r, w] of spinners) {
            const ex = u - cx, ey = (v - cy) * aspect, d = Math.hypot(ex, ey) / r;
            const k = Math.sign(w || 1) * Math.exp(-(d * d) / 9);
            rx += -ey / (Math.hypot(ex, ey) || 1) * k;
            ry += ex / (Math.hypot(ex, ey) || 1) * k;
          }
        }
        if (dx * rx + dy * ry < 0) {
          dx = -dx;
          dy = -dy;
        }
        // where the strokes are unclear, follow the general current
        const rm = Math.hypot(rx, ry) || 1;
        dx = dx * coh + (rx / rm) * (1 - coh) * 0.6;
        dy = dy * coh + (ry / rm) * (1 - coh) * 0.6;
        const m = Math.hypot(dx, dy) || 1;
        out[i * 4] = Math.round((dx / m) * 127.5 + 127.5);
        out[i * 4 + 1] = Math.round((dy / m) * 127.5 + 127.5);
        out[i * 4 + 2] = Math.round(Math.min(1, coh) * 255);
        out[i * 4 + 3] = 255;
      }
    }
    return { w: fw, h: fh, data: out };
  }

  // ---------------------------------------------------------------- shaders --
  const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

  // pass 1: one fragment per grid cell: the moving painting, averaged over
  // the cell and turned into a dot (colour, size) exactly as the engine does
  const CELLS = `#version 300 es
precision highp float;
uniform sampler2D uImg, uFlow, uCover;
uniform vec2 uView, uGrid, uImgSize;
uniform float uCell, uTime, uTau, uAmt;
uniform vec4 uLights[${MAX_LIGHTS}];
uniform vec4 uSwirls[${MAX_SWIRLS}];
uniform int uNLights, uNSwirls, uNSky, uNShore;
uniform vec2 uSky[${MAX_LINE}], uShore[${MAX_LINE}];
out vec4 o;

float aspect;
vec3 tex(vec2 q) { return texture(uImg, clamp(vec2(q.x, q.y / aspect), 0.0, 1.0)).rgb; }
float skyline(float u) {
  float y = uSky[0].y;
  for (int i = 1; i < ${MAX_LINE}; i++) {
    if (i >= uNSky) break;
    vec2 a = uSky[i - 1], b = uSky[i];
    if (u >= a.x) y = mix(a.y, b.y, clamp((u - a.x) / max(1e-4, b.x - a.x), 0.0, 1.0));
  }
  return y;
}
float shoreline(float u) {
  float y = uShore[0].y;
  for (int i = 1; i < ${MAX_LINE}; i++) {
    if (i >= uNShore) break;
    vec2 a = uShore[i - 1], b = uShore[i];
    if (u >= a.x) y = mix(a.y, b.y, clamp((u - a.x) / max(1e-4, b.x - a.x), 0.0, 1.0));
  }
  return y;
}
float gold(vec3 c) { return clamp(((c.r + c.g) * 0.5 - c.b) * 2.6 - 0.12, 0.0, 1.0); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

// two samples carried along the flow for half a cycle each, cross-faded
vec3 flowing(vec2 q, vec2 vel, float period) {
  float pa = fract(uTau / period), pb = fract(uTau / period + 0.5);
  float wa = 1.0 - abs(2.0 * pa - 1.0);
  return tex(q - vel * period * (pa - 0.5)) * wa + tex(q - vel * period * (pb - 0.5)) * (1.0 - wa);
}

vec3 sky(vec2 q, float edge) {
  vec2 vel = vec2(0.0);
  float core = 0.0, breathe = 0.0;
  for (int i = 0; i < ${MAX_LIGHTS + MAX_SWIRLS}; i++) {
    bool light = i < ${MAX_LIGHTS};
    int j = light ? i : i - ${MAX_LIGHTS};
    if (light ? j >= uNLights : j >= uNSwirls) continue;
    vec4 L = light ? uLights[j] : uSwirls[j];
    vec2 c = vec2(L.x, L.y * aspect), d = q - c;
    float dist = length(d) / L.z;
    // the current round it: rigid at the heart, fading out past the halo, drawn slightly inward
    // its speed swells and eases a little over time
    float ph = float(i) * 1.7;
    float spin = L.w * (1.0 + 0.18 * sin(uTau * 0.11 + ph));
    float fall = dist < 1.0 ? 1.0 : exp(-(dist - 1.0) * (dist - 1.0) * 0.9);
    vel += spin * (vec2(-d.y, d.x) - 0.1 * d) * fall;
    // its heart: the strokes circulate in place (no wind across it)
    core = max(core, 1.0 - smoothstep(0.62, 1.05, dist));
    if (light) breathe += exp(-dist * dist * 0.35) * sin(uTime * (0.55 + 0.07 * float(j)) + float(j) * 2.1);
  }
  // elsewhere the paint flows along its own strokes, with a slow wave of wind across the sky
  vec4 f = texture(uFlow, vec2(q.x, q.y / aspect));
  vec2 dir = f.rg * 2.0 - 1.0;
  vel += dir * 0.0065 * (0.45 + 0.55 * f.b) * (1.0 - min(1.0, core * 1.4));
  vel.y += 0.0016 * sin(q.x * 11.0 - uTau * 0.5 + 1.3 * sin(q.y * 7.0 + uTau * 0.21));
  vel *= uAmt * edge;
  vec3 col = flowing(q, vel, 2.6);
  // the gold breathes
  col *= 1.0 + uAmt * 0.1 * gold(col) * clamp(breathe, -1.0, 1.0);
  return col;
}

vec3 water(vec2 q, float edge) {
  float t = uTau, a = uAmt * edge;
  // ripples of several sizes travelling across with the wind
  float dy = 0.0021 * sin(q.x * 37.0 + q.y * 9.0 - t * 1.25)
           + 0.0013 * sin(q.x * 69.0 - q.y * 23.0 - t * 1.9 + 1.3)
           + 0.0008 * sin(q.x * 121.0 + q.y * 41.0 - t * 2.7 + 2.1);
  float dx = 0.0022 * sin(q.y * 57.0 - t * 0.9 + 2.0 * sin(q.x * 6.0 + t * 0.3));
  vec2 disp = vec2(dx, dy) * a;
  // and the strokes drift along their own direction
  vec4 f = texture(uFlow, vec2(q.x, q.y / aspect));
  vec2 dir = normalize(vec2(abs(f.r * 2.0 - 1.0) + 0.35, (f.g * 2.0 - 1.0) * 0.4));
  vec3 col = flowing(q + disp, dir * 0.0045 * a, 3.2);
  // the gold reflections stretch and shimmer as the ripples pass under them
  float g = gold(col);
  if (g > 0.01) {
    vec3 s = tex(q + disp + vec2(0.0, 0.0035 * a * sin(q.x * 48.0 - t * 1.6 + q.y * 20.0)));
    col = mix(col, s, g);
    col *= 1.0 + a * g * (0.2 * sin(q.x * 88.0 + q.y * 37.0 - t * 2.9) + 0.12 * sin(q.y * 140.0 - t * 2.1));
  }
  return col;
}

vec3 land(vec2 q) {
  vec3 col = tex(q);
  // only the lit windows glow a little
  float g = gold(col);
  return col * (1.0 + uAmt * 0.07 * g * sin(uTime * 1.7 + hash(floor(q * 70.0)) * 6.283));
}

vec3 paint(vec2 uv) {
  vec2 q = vec2(uv.x, uv.y * aspect);
  float sl = skyline(uv.x), sh = shoreline(uv.x);
  float s = 1.0 - smoothstep(-0.01, 0.01, uv.y - sl);
  float w = smoothstep(-0.008, 0.008, uv.y - sh);
  float l = clamp(1.0 - s - w, 0.0, 1.0);
  vec3 c = vec3(0.0);
  // the motion fades out toward the skyline and shore, so nothing slides across them
  if (s > 0.001) c += s * sky(q, smoothstep(0.0, 0.035, sl - uv.y));
  if (w > 0.001) c += w * water(q, smoothstep(0.0, 0.03, uv.y - sh));
  if (l > 0.001) c += l * land(q);
  return c;
}

void main() {
  aspect = uImgSize.y / uImgSize.x;
  ivec2 cr = ivec2(gl_FragCoord.xy);
  if (texelFetch(uCover, cr, 0).r > 0.5) { o = vec4(0.0); return; }
  // the painting covers the view, cropped to fill it
  float k = max(uView.x / uImgSize.x, uView.y / uImgSize.y);
  vec2 off = (uView - uImgSize * k) * 0.5;
  vec2 base = uGrid + vec2(cr) * uCell;
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 tap = vec2(i == 1 || i == 3 ? 0.75 : 0.25, i >= 2 ? 0.75 : 0.25);
    acc += paint(((base + tap * uCell) - off) / k / uImgSize);
  }
  vec3 rgb = acc * 0.25 * 255.0;
  float lum = dot(rgb, vec3(0.299, 0.587, 0.114));
  if (lum < 12.0) { o = vec4(0.0); return; }
  float cn = mod(float(cr.y) * 131.0 + float(cr.x) * 71.0, 97.0) / 97.0;
  float kk = clamp((lum + (cn - 0.5) * 26.0 - 12.0) / 230.0, 0.0, 1.0);
  float idx = floor(pow(kk, 0.85) * 90.0 + 0.5);
  float sz = max(0.9, uCell * (0.4 + 0.72 * idx / 90.0));
  float mx = max(rgb.r, max(rgb.g, rgb.b));
  o = vec4(min(rgb * min(255.0 / mx, 1.12), 255.0) / 255.0, sz / (uCell * 1.12));
}`;

  // pass 2: the dots on screen, with the engine's glow under them
  const DOTS = `#version 300 es
precision highp float;
uniform sampler2D uCells;
uniform vec2 uGrid, uDims;
uniform float uCell, uDpr, uH, uGlow;
out vec4 o;
float cover(float s, float px) { return min(1.0, s * s * (px > 2.4 ? 0.785 : 1.0)); }
void main() {
  vec2 p = vec2(gl_FragCoord.x, uH - gl_FragCoord.y) / uDpr;
  vec2 g = (p - uGrid) / uCell;
  vec4 m = textureLod(uCells, g / uDims, 1.0);
  float ms = m.a * 1.12;
  vec3 col = m.rgb * cover(ms, ms * uCell) * uGlow;
  ivec2 cr = ivec2(floor(g));
  if (cr.x >= 0 && cr.y >= 0 && float(cr.x) < uDims.x && float(cr.y) < uDims.y) {
    vec4 c = texelFetch(uCells, cr, 0);
    if (c.a > 0.0) {
      float sz = c.a * 1.12 * uCell;
      vec2 d = p - (uGrid + (vec2(cr) + 0.5) * uCell);
      float e = sz > 2.4 ? length(d) : max(abs(d.x), abs(d.y));
      col = mix(col, c.rgb, clamp((sz * 0.5 - e) * uDpr + 0.5, 0.0, 1.0));
    }
  }
  o = vec4(min(col, vec3(1.0)), 1.0);
}`;

  function compile(gl, vs, fs) {
    const make = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, make(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, make(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, "aPos");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, "");
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }

  function create(stage, img, cfg) {
    if (!stage || !img || !img.naturalWidth || !cfg) return null;
    const cv = document.createElement("canvas");
    const gl = cv.getContext("webgl2", { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
    if (!gl) return null;
    let cells, dots;
    try {
      cells = compile(gl, VERT, CELLS);
      dots = compile(gl, VERT, DOTS);
    } catch (e) {
      if (root.console) console.warn("painting motion off:", e.message);
      return null;
    }
    cv.setAttribute("aria-hidden", "true");
    cv.className = "painting-motion";
    Object.assign(cv.style, {
      position: getComputedStyle(stage).position === "fixed" ? "fixed" : "absolute",
      inset: "0", width: "100%", height: "100%", display: "block", zIndex: "0", pointerEvents: "none", visibility: "hidden",
    });
    stage.before(cv);

    // a full-screen triangle
    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const texture = (filter) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter[0]);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter[1]);
      return t;
    };
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    // the painting, as given
    const imgTex = texture([gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    // its brushstrokes
    const field = strokeField(img, cfg);
    const flowTex = texture([gl.LINEAR, gl.LINEAR]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, field.w, field.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, field.data);
    const coverTex = texture([gl.NEAREST, gl.NEAREST]);
    const cellTex = texture([gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR]);
    const fbo = gl.createFramebuffer();

    const pack = (list, max) => {
      const a = new Float32Array(max * 4);
      (list || []).slice(0, max).forEach((e, i) => a.set([e[0], e[1], e[2], e[3]], i * 4));
      return a;
    };
    const line = (pts) => {
      const a = new Float32Array(MAX_LINE * 2);
      pts.slice(0, MAX_LINE).forEach((p, i) => a.set(p, i * 2));
      return a;
    };
    const lights = pack(cfg.lights, MAX_LIGHTS), swirls = pack(cfg.swirls, MAX_SWIRLS);
    const sky = line(cfg.sky), shore = line(cfg.shore);

    let L = null, raf = 0, shown = false, t0 = 0, last = 0, tau = 0;
    function frame(now) {
      raf = requestAnimationFrame(frame);
      draw(now);
    }
    function draw(now) {
      if (!L) return;
      const time = t0 ? (now - t0) / 1000 : 0;
      const dt = Math.min(0.1, Math.max(0, time - last));
      last = time;
      const e = Math.min(1, time / EASE_IN), amt = e * e * (3 - 2 * e);
      tau += dt * amt; // the flowing parts gather speed as the motion eases in
      // pass 1: the cells
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, L.cols, L.rows);
      gl.useProgram(cells.p);
      const u = cells.u;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, imgTex);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, flowTex);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, coverTex);
      gl.uniform1i(u.uImg, 0);
      gl.uniform1i(u.uFlow, 1);
      gl.uniform1i(u.uCover, 2);
      gl.uniform2f(u.uView, L.W, L.H);
      gl.uniform2f(u.uGrid, L.gx, L.gy);
      gl.uniform2f(u.uImgSize, img.naturalWidth, img.naturalHeight);
      gl.uniform1f(u.uCell, L.cell);
      gl.uniform1f(u.uTime, time);
      gl.uniform1f(u.uTau, tau);
      gl.uniform1f(u.uAmt, amt);
      gl.uniform4fv(u.uLights, lights);
      gl.uniform4fv(u.uSwirls, swirls);
      gl.uniform1i(u.uNLights, Math.min(MAX_LIGHTS, (cfg.lights || []).length));
      gl.uniform1i(u.uNSwirls, Math.min(MAX_SWIRLS, (cfg.swirls || []).length));
      gl.uniform2fv(u.uSky, sky);
      gl.uniform2fv(u.uShore, shore);
      gl.uniform1i(u.uNSky, Math.min(MAX_LINE, cfg.sky.length));
      gl.uniform1i(u.uNShore, Math.min(MAX_LINE, cfg.shore.length));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindTexture(gl.TEXTURE_2D, cellTex);
      gl.generateMipmap(gl.TEXTURE_2D);
      // pass 2: the dots
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, cv.width, cv.height);
      gl.useProgram(dots.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, cellTex);
      gl.uniform1i(dots.u.uCells, 0);
      gl.uniform2f(dots.u.uGrid, L.gx, L.gy);
      gl.uniform2f(dots.u.uDims, L.cols, L.rows);
      gl.uniform1f(dots.u.uCell, L.cell);
      gl.uniform1f(dots.u.uDpr, L.dpr);
      gl.uniform1f(dots.u.uH, cv.height);
      gl.uniform1f(dots.u.uGlow, L.glow);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    return {
      // the engine's grid, and which of its cells the bouquet covers
      layout(l) {
        L = l;
        cv.width = Math.round(l.W * l.dpr);
        cv.height = Math.round(l.H * l.dpr);
        gl.bindTexture(gl.TEXTURE_2D, coverTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, l.cols, l.rows, 0, gl.RED, gl.UNSIGNED_BYTE, l.covered);
        gl.bindTexture(gl.TEXTURE_2D, cellTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, l.cols, l.rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, cellTex, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        if (shown) draw(performance.now());
      },
      // take over from the engine's still dots: the first frame is drawn at
      // once (the still picture), so both change in the same frame
      show() {
        if (!L) return;
        if (!shown) {
          shown = true;
          t0 = performance.now();
          last = 0;
          tau = 0;
        }
        draw(performance.now());
        cv.style.visibility = "visible";
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(frame);
      },
      hide() {
        shown = false;
        cancelAnimationFrame(raf);
        cv.style.visibility = "hidden";
      },
      destroy() {
        cancelAnimationFrame(raf);
        cv.remove();
        const lose = gl.getExtension("WEBGL_lose_context");
        if (lose) lose.loseContext();
      },
      canvas: cv,
    };
  }

  root.PaintingMotion = { create, strokeField };
})(typeof window !== "undefined" ? window : globalThis);
