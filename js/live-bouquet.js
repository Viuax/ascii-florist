/*
 * Live bouquet: a bouquet of 3D lilies drawn afresh every frame (WebGL2).
 *   LiveBouquet.create({ items, spline, rng, w, h }) -> null (no WebGL2) | live
 *   live.box                    the area it draws, in the bouquet's own units
 *   live.render({ scale, cell, grid, t, k, pointer }) -> canvas covering live.box
 *       scale: device pixels per unit   cell: size of a dot in device pixels (0: no dots)
 *       grid: where the page's dots start, from live.box's corner, in device pixels
 *       k: 0 at rest .. 1 moving freely   pointer: {x, y, r, on} in units
 *   live.heads                  each lily's rest place and where it is now {x, y, R, dx, dy, a}
 * A bouquet offers it with live(scene) (js/bouquets/juliet-cascade.js); the engine
 * (js/ascii-engine.js) hands the bouquet over to it once it has formed.
 *
 * One slow wind moves all of it the same way: the bouquet leans as a body from
 * where it is tied, and petals, leaves and ribbon bend with it, tips a little late. Veins, papillae
 * and the satin of the skin are worked out per pixel, from the light on the sheet.
 */
(function (root) {
  "use strict";
  const TAU = Math.PI * 2, NU = 24, NV = 14;

  const PETAL_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aIJ;
uniform vec4 uSpine[${NU + 1}]; // rho, z, angle, half width
uniform vec4 uAxis;  // direction (x, y), inner petal, twist
uniform vec4 uPh;    // two phases, ruffle phase now, sideways bend
uniform vec4 uHead;  // x, y, R
uniform vec4 uLean;  // cos, sin of the tilt; cos, sin of its direction
uniform vec4 uBox;
uniform vec2 uShift;
out vec3 vN;
out vec3 vTv;
out vec2 vUV;
const float PI = 3.14159265;
vec3 at(float fi, float v) {
  float u = fi / ${NU}.0, av = abs(v), sp = sin(PI * u), inner = uAxis.z;
  vec4 s = uSpine[int(fi + 0.5)];
  float ruffle = mix(0.035, 0.075, inner) * av * av * sin(u * 13.0 + uPh.x + v * 1.2 + uPh.z) * sp
               + mix(0.012, 0.03, inner) * av * av * av * av * sin(u * 31.0 + uPh.y + v * 3.0 + uPh.z * 1.6) * sp;
  float lift = 0.3 * s.w * v * v * (1.0 - 1.7 * u) + ruffle - 0.018 * exp(-v * v * 30.0) * sp + uAxis.w * v * s.w * u;
  float edge = 1.0 + mix(0.02, 0.05, inner) * sin(u * 17.0 + (v > 0.0 ? uPh.x : uPh.y)) * av;
  float pr = s.x - cos(s.z) * lift, pz = s.y + sin(s.z) * lift, pt = v * s.w * edge + uPh.w * u * u;
  vec2 er = uAxis.xy, et = vec2(-er.y, er.x);
  vec3 p = vec3(er * pr + et * pt, pz);
  float a = p.x * uLean.z + p.y * uLean.w, b = -p.x * uLean.w + p.y * uLean.z;
  float a2 = a * uLean.x + p.z * uLean.y, z2 = -a * uLean.y + p.z * uLean.x;
  float k = 1.0 / (1.0 - z2 * 0.16);
  return vec3((a2 * uLean.z - b * uLean.w) * k, (a2 * uLean.w + b * uLean.z) * k, z2);
}
void main() {
  float i = aIJ.x, v = aIJ.y;
  vec3 p = at(i, v);
  vec3 du = at(min(i + 1.0, ${NU}.0), v) - at(max(i - 1.0, 0.0), v);
  vec3 dv = at(i, v + 0.09) - at(i, v - 0.09);
  vN = normalize(cross(du, dv) + vec3(0.0, 0.0, 1e-6));
  vTv = normalize(dv + vec3(1e-6));
  vUV = vec2(i / ${NU}.0, v);
  vec2 q = (uHead.xy + p.xy * uHead.z + uShift - uBox.xy) / uBox.zw;
  gl_Position = vec4(q.x * 2.0 - 1.0, 1.0 - q.y * 2.0, -p.z * 0.45, 1.0);
}`;

  const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}`;

  const PETAL_FS = `#version 300 es
precision highp float;
in vec3 vN;
in vec3 vTv;
in vec2 vUV;
uniform float uSeed;
uniform float uInner;
uniform float uShadow;
out vec4 o;
${NOISE}
const vec3 SUN = normalize(vec3(-0.42, -0.56, 0.7));
// a line every 1/n of the petal: x how deep in its groove, y which side of it
vec2 groove(float c, float w) {
  float f = fract(c + 0.5) - 0.5, d = abs(f), fade = 1.0 - smoothstep(0.25, 0.6, fwidth(c));
  return vec2(1.0 - smoothstep(0.0, w, d), clamp(f / w, -1.0, 1.0) * (1.0 - smoothstep(w, w * 1.7, d))) * fade;
}
void main() {
  if (uShadow > 0.0) { o = vec4(vec3(0.015, 0.03, 0.12) * uShadow, uShadow); return; }
  float u = vUV.x, v = vUV.y, av = abs(v);
  vec3 n = normalize(vN), tv = normalize(vTv);
  bool front = n.z > 0.0;
  if (!front) n = -n;
  // the veins run from base to tip, wandering a little; finer ones fork between them
  float wander = 0.16 * sin(u * 5.0 + uSeed * 6.0) + 0.5 * (noise(vec2(u * 4.0, v * 3.0 + uSeed * 40.0)) - 0.5);
  vec2 big = groove(v * 5.0 + wander * v, 0.13);
  vec2 fine = groove(v * 15.0 + wander * 2.2 + 0.9 * sin(u * 9.0 + v * 4.0) * u, 0.24);
  float along = smoothstep(0.02, 0.2, u) * (1.0 - smoothstep(0.86, 1.0, u));
  float rib = exp(-v * v * 95.0) * (1.0 - smoothstep(0.8, 1.0, u));
  float silk = noise(vec2(v * 46.0, u * 9.0 + uSeed * 9.0)) - 0.5;
  float side = front ? 1.0 : -1.0;
  n = normalize(n - tv * side * ((big.y * 0.36 + fine.y * 0.15) * along + clamp(v * 9.0, -1.0, 1.0) * rib * 0.75 * side + silk * 0.2));
  // papillae: little raised points on the inner half of the face
  vec2 g = vec2(u * 30.0, v * 11.0 + 0.5 * mod(floor(u * 30.0), 2.0)), id = floor(g);
  vec2 off = g - id - 0.5 - 0.5 * (vec2(hash(id + uSeed), hash(id + 7.7 + uSeed)) - 0.5);
  float zone = front ? (1.0 - smoothstep(0.3, 0.66, u)) * smoothstep(0.1, 0.2, u) * (1.0 - smoothstep(0.35, 0.8, av)) : 0.0;
  float has = step(0.42, hash(id + 3.1 + uSeed)) * zone;
  float bump = has * (1.0 - smoothstep(0.14, 0.3, length(off)));
  float bumpShade = has * (1.0 - smoothstep(0.16, 0.36, length(off - vec2(0.1, 0.2))));

  float key = dot(n, SUN), lit = smoothstep(-0.25, 1.0, key);
  vec3 skin = vec3(1.0, 0.985, 0.955);
  float throat = front ? 1.0 - smoothstep(0.0, 0.4, u) : 0.0;
  if (front) {
    skin = mix(skin, vec3(0.70, 0.82, 0.38), throat * 0.8);
    skin = mix(skin, vec3(0.80, 0.89, 0.52), rib * (1.0 - smoothstep(0.2, 0.85, u)) * 0.85);
    skin = mix(skin, vec3(1.0, 0.95, 0.80), exp(-v * v * 9.0) * (1.0 - smoothstep(0.15, 0.75, u)) * 0.45);
  } else {
    skin = mix(skin, vec3(0.72, 0.83, 0.54), exp(-v * v * 10.0) * (1.0 - u * 0.75) * (uInner > 0.5 ? 0.42 : 0.62));
  }
  skin *= 1.0 - (0.15 * big.x + 0.07 * fine.x) * along * vec3(1.0, 0.86, 0.62);
  // night in the shade, moonlight in the light, and the painting's gold and blue at the sides
  vec3 c = skin * mix(vec3(0.44, 0.48, 0.60), vec3(1.0, 0.985, 0.95), lit);
  c += vec3(0.30, 0.21, 0.05) * pow(max(dot(n, normalize(vec3(-0.85, -0.45, 0.12))), 0.0), 2.5) * 0.55;
  c += vec3(0.07, 0.10, 0.17) * pow(max(dot(n, normalize(vec3(0.8, 0.5, 0.2))), 0.0), 2.0) * 0.8;
  // light coming through the thin outer half of the petal
  c += skin * vec3(0.11, 0.12, 0.09) * smoothstep(0.35, 0.95, u) * (1.0 - lit);
  c *= 1.0 - 0.58 * throat * throat;
  c = mix(c, c * vec3(0.62, 0.66, 0.58), bumpShade * 0.75);
  c = mix(c, vec3(0.98, 0.97, 0.78) * (0.55 + 0.45 * lit), bump * 0.9);
  // satin, with a fine glitter in it
  float h = max(dot(n, normalize(SUN + vec3(0.0, 0.0, 1.0))), 0.0);
  c += vec3(1.0, 0.98, 0.92) * (pow(h, 46.0) * 0.17 + pow(h, 10.0) * step(0.965, hash(floor(vec2(u * 170.0, v * 70.0)) + uSeed)) * 0.3);
  // the thin edge catches the light
  float rim = smoothstep(0.93, 1.0, av) * smoothstep(0.04, 0.2, u);
  c = mix(c, vec3(1.0) * (0.72 + 0.28 * lit), rim * 0.6);
  o = vec4(min(c, vec3(1.0)), 1.0);
}`;

  const STRIP_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec4 aPos;  // x, y, u, v
layout(location = 1) in vec4 aKind; // kind, two values of its own, which way it faces the light
uniform vec4 uBox;
uniform vec2 uShift;
out vec4 vPos;
out vec4 vKind;
void main() {
  vPos = aPos;
  vKind = aKind;
  vec2 q = (aPos.xy + uShift - uBox.xy) / uBox.zw;
  gl_Position = vec4(q.x * 2.0 - 1.0, 1.0 - q.y * 2.0, 0.0, 1.0);
}`;

  const K = { stem: 0, leaf: 1, ribbon: 2, bud: 3, anther: 4, grass: 5, thread: 6, star: 7, wrap: 8, dot: 9 };
  const STRIP_FS = `#version 300 es
precision highp float;
in vec4 vPos;
in vec4 vKind;
uniform float uShadow;
out vec4 o;
${NOISE}
void main() {
  int k = int(vKind.x + 0.5);
  float u = vPos.z, v = vPos.w, p = vKind.y, q = vKind.z, side = vKind.w, a = 1.0;
  float roundLit = clamp(0.62 * sqrt(max(0.0, 1.0 - v * v)) + 0.55 * v * side + 0.22, 0.0, 1.0); // as on a cylinder
  vec3 c = vec3(1.0);
  if (k == ${K.stem}) {
    c = mix(vec3(0.07, 0.17, 0.13), vec3(0.56, 0.74, 0.42), roundLit) * (0.88 + 0.24 * noise(vPos.xy * vec2(0.6, 0.12)));
  } else if (k == ${K.leaf}) {
    vec3 lo = mix(vec3(0.05, 0.17, 0.12), vec3(0.17, 0.28, 0.35), p), hi = mix(vec3(0.42, 0.65, 0.33), vec3(0.70, 0.82, 0.81), p);
    float veins = smoothstep(0.55, 1.0, abs(sin(v * 13.0 + 0.4 * sin(u * 6.0)))) * 0.13;
    float half_ = 0.5 + 0.42 * side * clamp(v * 6.0, -1.0, 1.0); // folded along the middle: one half lit
    float sheen = exp(-pow((u - q) * 5.0, 2.0)) * (0.35 + 0.65 * half_);
    c = mix(lo, hi, clamp(half_ * (0.3 + 0.55 * u) + sheen * 0.42 - veins + 0.08, 0.0, 1.0));
    c = mix(c, hi * 1.12, (1.0 - smoothstep(0.03, 0.12, abs(v))) * 0.7 * (1.0 - u * 0.6));
    c *= 0.93 + 0.14 * noise(vec2(u * 60.0, v * 8.0));
  } else if (k == ${K.ribbon}) {
    // satin: a sharp sheen that slides as the ribbon turns
    vec3 face = q >= 0.0 ? vec3(0.87, 0.65, 0.27) : vec3(0.69, 0.48, 0.19);
    float s = clamp(p + v * 0.16 * side, 0.0, 1.0);
    c = s > 0.5 ? mix(face, vec3(1.0, 0.94, 0.70), pow((s - 0.5) * 2.0, 1.4)) : mix(vec3(0.38, 0.22, 0.07), face, s * 2.0);
    c *= 0.95 + 0.05 * sin((vPos.x + vPos.y) * 2.4) + 0.05 * (noise(vec2(v * 22.0, u * 5.0)) - 0.5);
    float hem = smoothstep(0.76, 0.8, abs(v)) * (1.0 - smoothstep(0.86, 0.9, abs(v)));
    c *= 1.0 - 0.24 * hem;
    c += vec3(0.20, 0.16, 0.08) * smoothstep(0.92, 1.0, abs(v));
  } else if (k == ${K.bud}) {
    c = mix(mix(vec3(0.34, 0.50, 0.22), vec3(0.74, 0.83, 0.56), smoothstep(0.0, 0.42, u)), vec3(0.97, 0.98, 0.90), smoothstep(0.35, 0.85, u));
    float ribs = exp(-pow((v - 0.36 - 0.1 * sin(u * 3.0)) * 9.0, 2.0)) + exp(-pow((v + 0.42) * 9.0, 2.0));
    c *= mix(vec3(0.40, 0.47, 0.66), vec3(1.05, 1.03, 0.98), roundLit);
    c = mix(c, vec3(0.40, 0.56, 0.27) * (0.5 + 0.6 * roundLit), ribs * 0.62);
    c *= 0.95 + 0.1 * noise(vec2(v * 26.0, u * 6.0));
  } else if (k == ${K.anther}) {
    float grain = hash(floor(vPos.xy * 0.85)) * 0.5 + noise(vPos.xy * 0.5) * 0.5;
    c = mix(vec3(0.36, 0.11, 0.02), vec3(1.0, 0.62, 0.17), clamp(roundLit * 0.85 + (grain - 0.5) * 0.7, 0.0, 1.0));
    c *= 1.0 - 0.45 * exp(-v * v * 70.0);
  } else if (k == ${K.grass}) {
    c = mix(vec3(0.42, 0.60, 0.54), vec3(0.91, 0.96, 0.90), u) * (0.72 + 0.4 * roundLit);
  } else if (k == ${K.thread}) {
    c = mix(vec3(0.60, 0.74, 0.36), vec3(0.90, 0.95, 0.72), u) * mix(vec3(0.42, 0.52, 0.62), vec3(1.08), roundLit);
  } else if (k == ${K.star}) {
    vec2 s = vPos.zw;
    float r = length(s), t = atan(s.x, -s.y), lobe = abs(cos(t * 2.5));
    float edge = 0.30 + 0.70 * pow(lobe, 0.8);
    a = 1.0 - smoothstep(edge - 0.07, edge + 0.02, r);
    vec3 in_ = p > 0.5 ? vec3(0.89, 0.55, 0.14) : vec3(0.62, 0.72, 0.74), out_ = p > 0.5 ? vec3(1.0, 0.88, 0.45) : vec3(1.0);
    c = mix(in_, out_, smoothstep(0.1, 0.8, r)) * (0.86 + 0.14 * lobe) * (0.92 + 0.08 * dot(s, vec2(-0.7)));
    c = mix(c, p > 0.5 ? vec3(1.0, 0.97, 0.80) : vec3(0.98, 0.80, 0.34), 1.0 - smoothstep(0.14, 0.22, r));
    c *= q;
  } else if (k == ${K.wrap}) {
    float s = clamp(0.5 + 0.5 * sin(u * 8.4 - 0.7), 0.0, 1.0) * (1.0 - pow(abs(u * 2.0 - 1.0), 3.0));
    c = mix(vec3(0.42, 0.25, 0.08), vec3(1.0, 0.91, 0.62), s) * (1.0 - 0.35 * smoothstep(0.4, 1.0, v));
    c *= 0.93 + 0.1 * sin(v * 9.0 + u * 5.0);
  } else {
    float r = length(vPos.zw);
    a = 1.0 - smoothstep(0.86, 1.0, r);
    c = mix(vec3(0.30, 0.42, 0.16), vec3(0.78, 0.87, 0.52), clamp(0.6 - dot(vPos.zw, vec2(0.45, 0.55)), 0.0, 1.0));
  }
  if (uShadow > 0.0) { o = vec4(vec3(0.015, 0.03, 0.12), 1.0) * uShadow * a; return; }
  o = vec4(clamp(c, 0.0, 1.0) * a, a);
}`;

  const QUAD_VS = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }`;
  // the picture in dots; the cursor or a finger parts it like a breath of air
  const DOTS_FS = `#version 300 es
precision highp float;
uniform sampler2D uPic;
uniform vec2 uSize;
uniform float uCell;
uniform vec2 uGrid; // from the top left
uniform vec4 uPointer; // x, y (from the bottom), radius, strength
out vec4 o;
void main() {
  vec2 px = gl_FragCoord.xy, org = vec2(uGrid.x, uSize.y - uGrid.y), mid = uCell > 0.0 ? (floor((px - org) / uCell) + 0.5) * uCell + org : px, d = mid - uPointer.xy;
  float r = length(d), f = max(0.0, 1.0 - r / max(uPointer.z, 1.0));
  vec2 at = mid - (r > 0.0 ? d / r : vec2(0.0)) * f * f * uPointer.z * 0.42 * uPointer.w;
  if (uCell <= 0.0) { o = texture(uPic, at / uSize); return; }
  float e = uCell * 0.25;
  vec4 c = 0.25 * (texture(uPic, (at + vec2(e, e)) / uSize) + texture(uPic, (at + vec2(-e, e)) / uSize)
                 + texture(uPic, (at + vec2(e, -e)) / uSize) + texture(uPic, (at - vec2(e, e)) / uSize));
  // brighter dots are bigger, as everywhere on the site
  // whole dots only, with a dark line between them; brighter ones are bigger, as
  // everywhere on the site
  if (c.a < 0.5) { o = vec4(0.0); return; }
  c.rgb /= c.a;
  float lum = dot(c.rgb, vec3(0.299, 0.587, 0.114)), size = max(1.0, floor(uCell * min(0.86, 0.5 + 0.5 * sqrt(lum)) + 0.5));
  vec2 q = floor(px - org - floor((px - org) / uCell) * uCell);
  bool lit = uCell < 3.0 || (q.x < size && q.y < size);
  o = vec4(c.rgb * (lit ? 1.0 : 0.62), 1.0);
}`;

  // ---------------------------------------------------------------- GL --
  // one context serves every bouquet on the page
  let G = null, noGL = false;
  function setup() {
    if (G && !G.gl.isContextLost()) return G;
    if (noGL || typeof document === "undefined") return null;
    const cv = document.createElement("canvas");
    const gl = cv.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
    if (!gl) {
      noGL = true;
      return null;
    }
    const program = (vs, fs) => {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error("live bouquet: " + gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      const u = {};
      for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
        const name = gl.getActiveUniform(p, i).name.replace("[0]", "");
        u[name] = gl.getUniformLocation(p, name);
      }
      return { p, u };
    };
    try {
      G = { cv, gl, petal: program(PETAL_VS, PETAL_FS), strip: program(STRIP_VS, STRIP_FS), dots: program(QUAD_VS, DOTS_FS), w: 0, h: 0 };
    } catch (e) {
      noGL = true;
      console.error(e);
      return null;
    }
    // a petal's sheet of points
    const grid = [], idx = [];
    for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) grid.push(i, (j / NV) * 2 - 1);
    for (let i = 0; i < NU; i++) {
      for (let j = 0; j < NV; j++) {
        const a = i * (NV + 1) + j, b = a + NV + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    G.count = idx.length;
    G.petalVao = gl.createVertexArray();
    gl.bindVertexArray(G.petalVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(grid), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    G.stripVao = gl.createVertexArray();
    G.stripBuf = gl.createBuffer();
    gl.bindVertexArray(G.stripVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, G.stripBuf);
    for (const i of [0, 1]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16);
    }
    G.emptyVao = gl.createVertexArray();
    return G;
  }
  function resize(w, h) {
    if (G.w === w && G.h === h) return;
    const gl = G.gl;
    for (const [k, del] of [["tex", "deleteTexture"], ["col", "deleteRenderbuffer"], ["dep", "deleteRenderbuffer"], ["ms", "deleteFramebuffer"], ["flat", "deleteFramebuffer"]]) if (G[k]) gl[del](G[k]);
    G.cv.width = G.w = w;
    G.cv.height = G.h = h;
    const n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    G.ms = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.ms);
    G.col = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, G.col);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.RGBA8, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, G.col);
    G.dep = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, G.dep);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, G.dep);
    G.flat = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.flat);
    G.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, G.tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, G.tex, 0);
  }

  // -------------------------------------------------------------- wind --
  // One slow breeze for all of it, from -1 to 1 and mostly toward the right. It
  // arrives a moment later further right and further along a part (late).
  const wind = (x, late, t) => {
    const a = t * 0.8 - x * 0.0008 - late * 0.55;
    return (0.12 + 0.72 * Math.sin(a) + 0.16 * Math.sin(a * 1.63 + 1)) * (0.82 + 0.18 * Math.sin(t * 0.19));
  };

  function create({ items, spline, rng, w, h }) {
    if (!setup()) return null;
    const box = { x: -120, y: -60, w: w + 240, h: h + 120 };
    const lilies = items.filter((f) => f.kind === "lily");
    const heads = lilies.map((f) => ({ x: f.x, y: f.y, R: f.R, dx: 0, dy: 0, a: 0 }));
    const jasmine = new Map(items.filter((f) => f.kind === "jasmine").map((f) => {
      const r = rng(f.seed);
      return [f, Array.from({ length: f.n }, () => r() * TAU)];
    }));
    const paths = new Map();
    const path = (f, n) => paths.get(f) || (paths.set(f, spline(f.pts, n)), paths.get(f));

    // --- strips: everything long and thin, rebuilt each frame
    let buf = new Float32Array(1 << 16), n = 0;
    const jobs = []; // what to draw, back to front
    const vert = (x, y, u, v, k, p, q, s) => {
      if (n + 8 > buf.length) {
        const b = new Float32Array(buf.length * 2);
        b.set(buf);
        buf = b;
      }
      buf[n] = x; buf[n + 1] = y; buf[n + 2] = u; buf[n + 3] = v;
      buf[n + 4] = k; buf[n + 5] = p; buf[n + 6] = q; buf[n + 7] = s;
      n += 8;
    };
    // pts: [[x, y], ...]; half(u) its half width; p, q numbers or functions of (u)
    function strip(pts, half, kind, p, q) {
      const m = pts.length - 1, val = (f, u) => (typeof f === "function" ? f(u) : f || 0);
      let prev = null;
      for (let i = 0; i <= m; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(m, i + 1)], u = i / m;
        let tx = b[0] - a[0], ty = b[1] - a[1];
        const l = Math.hypot(tx, ty) || 1;
        tx /= l;
        ty /= l;
        const hw = half(u), cur = [pts[i][0] + lean(pts[i][1]), pts[i][1], -ty * hw, tx * hw, u, val(p, u), val(q, u), ty * 0.6 - tx * 0.8];
        if (prev) {
          const [A, B] = [prev, cur];
          const put = (c, v) => vert(c[0] + c[2] * v, c[1] + c[3] * v, c[4], v, kind, c[5], c[6], c[7]);
          put(A, 1); put(B, 1); put(A, -1);
          put(A, -1); put(B, 1); put(B, -1);
        }
        prev = cur;
      }
    }
    function quad(x, y, s, a, kind, p, q) {
      const c = Math.cos(a) * s, d = Math.sin(a) * s;
      x += lean(y);
      const put = (u, v) => vert(x + u * c - v * d, y + u * d + v * c, u, v, kind, p, q, 0);
      put(-1, -1); put(1, -1); put(-1, 1);
      put(-1, 1); put(1, -1); put(1, 1);
    }
    // the whole bouquet leans from its tie, higher parts further
    const tie = (items.find((f) => f.kind === "wrap") || { y: h }).y;
    let body = 0, open = 0, inLily = false; // a lily is carried as one piece, by its head
    const lean = (y) => (!inLily && y < tie ? body * Math.pow((tie - y) / tie, 1.2) : 0);
    const flush = (shade) => {
      if (n > open) jobs.push({ from: open / 8, count: (n - open) / 8, shade });
      open = n;
    };

    // --- how each kind moves; m is how much of the motion is on
    const MAKE = {
      stem(f) {
        strip(path(f, 18).map((p) => [p.x, p.y]), () => f.w / 2, K.stem);
      },
      grass(f, t, m, i) {
        const pts = path(f, 90).map((p) => {
          return [p.x + 9 * p.u * wind(p.x, p.u, t) * m, p.y];
        });
        strip(pts, (u) => (f.w / 2) * (1 - 0.6 * u), K.grass);
        f.stars.forEach((s, j) => {
          const p = pts[Math.round(s.u * (pts.length - 1))], tw = Math.sin(t * 1.1 + j * 2.1 + i * 1.3) * m;
          quad(p[0], p[1], s.s * (1.12 + 0.16 * tw), s.a, K.star, 1, 1 + 0.22 * tw);
        });
      },
      leaf(f, t, m) {
        const N = 16, b = f.bend * f.L, ca = Math.cos(f.a), sa = Math.sin(f.a);
        const pts = [];
        let x = f.x, y = f.y, lx = 0, ly = 0;
        for (let i = 0; i <= N; i++) {
          const u = i / N, qx = u * f.L, qy = u * (1 - u) * 0.5 * b + u * u * b;
          // each piece turns a little more than the last: the tip whips after the base
          const turn = -sa * 0.2 * u * wind(f.x, u, t) * m;
          const dx = (qx - lx) * ca - (qy - ly) * sa, dy = (qx - lx) * sa + (qy - ly) * ca;
          x += dx * Math.cos(turn) - dy * Math.sin(turn);
          y += dx * Math.sin(turn) + dy * Math.cos(turn);
          pts.push([x, y]);
          lx = qx;
          ly = qy;
        }
        const shine = 0.42 + 0.2 * wind(f.x, 0, t) * m;
        strip(pts, (u) => 3 * f.W * u * (1 - u) + 0.6, K.leaf, f.silver ? 1 : 0, shine);
      },
      bud(f, t, m) {
        const W = f.L * 0.17, sway = -Math.sin(f.a) * 0.07 * wind(f.x, 0.5, t) * m;
        const pts = [];
        for (let i = 0; i <= 18; i++) {
          const u = i / 18, a = f.a + sway * (1 + u);
          pts.push([f.x + Math.cos(a) * f.L * u, f.y + Math.sin(a) * f.L * u]);
        }
        strip(pts, (u) => W * 1.02 * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(0.995, u * 0.97 + 0.012), 1.12)), 0.72), K.bud);
      },
      jasmine(f, t, m) {
        const rest = path(f, 60), len = Math.abs(rest[60].y - rest[0].y) || 1;
        const at = (p) => {
          const g = wind(p.x, p.u * 1.6, t) * m * Math.pow(p.u, 1.4);
          return [p.x + g * len * 0.13, p.y - Math.abs(g) * len * 0.02];
        };
        const pts = rest.map(at);
        strip(pts, () => 1.5, K.stem);
        jasmine.get(f).forEach((a, i) => {
          const u = 0.06 + (0.94 * i) / (f.n - 1), j = Math.min(60, Math.round(u * 60)), p = pts[j], e = pts[Math.min(60, j + 1)], b = pts[Math.max(0, j - 1)];
          const l = Math.hypot(e[0] - b[0], e[1] - b[1]) || 1, tx = (e[0] - b[0]) / l, ty = (e[1] - b[1]) / l, side = i % 2 ? 1 : -1;
          const s = f.s * (1 - 0.5 * u), nx = -ty * side, ny = tx * side, flap = 0.12 * wind(p[0], u * 1.6, t) * m * u;
          const la = Math.atan2(ny + ty * 0.8, nx + tx * 0.8) + flap;
          strip([0, 0.25, 0.5, 0.75, 1].map((k) => [p[0] + Math.cos(la) * s * 2 * k, p[1] + Math.sin(la) * s * 2 * k]), (k) => 1.7 * s * k * (1 - k) + 0.4, K.leaf, 0, 0.5);
          quad(p[0] - nx * s * 0.75, p[1] - ny * s * 0.75, s * 1.08, a + flap * 1.6, K.star, 0, 1);
        });
      },
      wrap(f) {
        for (let i = 0; i < 4; i++) {
          const y = f.y + i * 17, wd = f.w * (1 - i * 0.045), pts = [];
          for (let k = 0; k <= 12; k++) {
            const u = k / 12;
            pts.push([f.x - wd + 2 * wd * u, y + 6 + 2 * u * (1 - u) * 13 - 6 * u * u]);
          }
          strip(pts, () => 11.5, K.wrap);
        }
      },
      ribbon(f, t, m, i) {
        const N = f.n > 40 ? 56 : 14, rest = path(f, N);
        let len = 0;
        for (let j = 1; j <= N; j++) len += Math.hypot(rest[j].x - rest[j - 1].x, rest[j].y - rest[j - 1].y);
        const pts = rest.map((p) => {
          if (f.sway === 3) {
            // a tail: waves run down it and grow toward the free end
            const e = Math.pow(p.u, 1.25) * wind(p.x, p.u * 2.4, t) * m * len;
            return [p.x + e * 0.16, p.y - Math.abs(e) * 0.03];
          }
          if (f.sway === 4) {
            // a loop: free in the middle, held at the knot at both ends
            const e = Math.sin(Math.PI * p.u) * wind(p.x, 0.6, t) * m * len;
            return [p.x + e * 0.02, p.y + e * 0.014];
          }
          return [p.x, p.y];
        });
        const th = (u) => f.ph + f.turns * TAU * u + 0.35 * Math.sin(u * 7 + f.ph) + (f.sway ? 0.45 * u * wind(rest[0].x, u * 2.4, t) * m : 0);
        strip(pts, (u) => (f.w / 2) * Math.max(0.16, Math.abs(Math.cos(th(u)))) * (f.taper ? 1 - 0.25 * u : 1), K.ribbon, (u) => 0.5 + 0.5 * Math.sin(th(u) + 0.9), (u) => Math.cos(th(u)));
      },
    };
    const SHADE = { leaf: 7, bud: 6, jasmine: 5, wrap: 6, ribbon: 8, stem: 4 }; // how far each throws its shadow

    // --- a lily: its head moves on the stem, its petals follow
    function lily(f, t, m, pointer) {
      const H = heads[lilies.indexOf(f)], w = wind(f.x, 0.2, t) * m;
      H.dx = f.R * 0.02 * w + lean(f.y);
      inLily = true;
      H.dy = 0;
      H.a = 0.035 * w;
      let tilt = f.tilt + 0.06 * w * Math.cos(f.dir), dir = f.dir - 0.06 * w * Math.sin(f.dir);
      if (pointer && pointer.on > 0.01) {
        // it leans away from the hand that stirs it
        const dx = f.x - pointer.x, dy = f.y - pointer.y, d = Math.hypot(dx, dy) || 1, near = pointer.on * m * Math.max(0, 1 - d / (f.R * 1.7));
        H.dx += (dx / d) * near * f.R * 0.09;
        H.dy += (dy / d) * near * f.R * 0.09;
        tilt += 0.14 * near;
      }
      const wide = f.open * (1 + 0.02 * w);
      const x = f.x + H.dx, y = f.y + H.dy, spin = H.a;
      const L = [Math.cos(tilt), Math.sin(tilt), Math.cos(dir), Math.sin(dir)];
      const turn = (a, b, c) => {
        const p = a * L[2] + b * L[3], q = -a * L[3] + b * L[2], p2 = p * L[0] + c * L[1], z = -p * L[1] + c * L[0], k = f.R / (1 - z * 0.16);
        return [x + (p2 * L[2] - q * L[3]) * k, y + (p2 * L[3] + q * L[2]) * k];
      };
      const sheet = (p) => {
        const G_ = p.geo, az = G_.az + spin;
        // blown the way the wind goes: petals on that side open out, the ones across
        // from them close, the ones between bend over sideways; the tips follow last
        const w = wind(f.x, 0.4, t) * m, curl = 0.13 * w * Math.cos(az);
        const spine = new Float32Array((NU + 1) * 4);
        let rho = 0.05, z = -0.42;
        for (let k = 0; k <= NU; k++) {
          const u = k / NU, th = (0.2 + 1.5 * Math.pow(u, 0.8) * G_.curl) * wide + curl * u + 0.16 * u * u * u * wind(f.x, 0.4 + u, t) * m * Math.cos(az);
          if (k) {
            rho += (Math.sin(th) * 1.22 * G_.len) / NU;
            z += (Math.cos(th) * 1.22 * G_.len) / NU;
          }
          spine.set([rho, z, th, G_.W * Math.pow(Math.sin(Math.PI * Math.pow(0.05 + u * 0.95, 0.82)), 0.78) * (0.55 + 0.45 * wide)], k * 4);
        }
        jobs.push({
          spine, seed: G_.ph, inner: G_.inner ? 1 : 0, R: f.R,
          axis: [Math.cos(az), Math.sin(az), G_.inner ? 1 : 0, G_.twist + 0.06 * w],
          ph: [G_.ph, G_.ph2, 0.5 * w, -0.07 * w * Math.sin(az)],
          head: [x, y, f.R, 0], lean: L,
        });
      };
      f.petals.forEach((p) => p.inside && sheet(p));
      const S = f.stem3;
      for (const s of S.stamens) {
        // the stamens lean a beat behind the head
        const pts = [], az = s.az + spin, ca = Math.cos(az), sa = Math.sin(az), w = wind(f.x, 0.9, t) * m * 0.05, wob = -w * sa, wob2 = w * ca;
        for (let k = 0; k <= 9; k++) {
          const u = k / 9, r = 0.04 + s.out * Math.pow(u, 1.5) + wob2 * u * u, q = wob * u * u;
          pts.push(turn(ca * r - sa * q, sa * r + ca * q, -0.36 + (s.up + 0.36) * u));
        }
        strip(pts, (u) => f.R * (0.017 - 0.005 * u), K.thread);
        const e = pts[9], a = s.t + spin + wob * 3, r = 0.04 + s.out + wob2, tip = [ca * r - sa * wob, sa * r + ca * wob, s.up];
        const h2 = turn(tip[0] + Math.cos(a) * 0.1, tip[1] + Math.sin(a) * 0.1, tip[2] + 0.03);
        let hx = h2[0] - e[0], hy = h2[1] - e[1];
        const l = Math.hypot(hx, hy) || 1, L = Math.max(0.06 * f.R, l) * 1.05;
        hx = (hx / l) * L;
        hy = (hy / l) * L;
        strip(Array.from({ length: 11 }, (_, k) => [e[0] + hx * (k / 5 - 1), e[1] + hy * (k / 5 - 1)]), (u) => f.R * 0.038 * Math.sqrt(Math.max(0, 1 - Math.pow(2 * u - 1, 4))), K.anther);
      }
      const pw = 0.03 * wind(f.x, 0.9, t) * m, pts = [];
      for (let k = 0; k <= 9; k++) {
        const u = k / 9, a = S.pa + spin;
        pts.push(turn((Math.cos(a) * 0.13 + pw) * u * u, Math.sin(a) * 0.13 * u * u, -0.36 + 0.96 * u));
      }
      strip(pts, () => f.R * 0.021, K.thread);
      for (let k = 0; k < 3; k++) {
        const a = (k * TAU) / 3 + f.spin + spin;
        quad(pts[9][0] + Math.cos(a) * f.R * 0.025, pts[9][1] + Math.sin(a) * f.R * 0.025, f.R * 0.033, 0, K.dot, 0, 0);
      }
      flush(f.R * 0.05);
      f.petals.forEach((p) => !p.inside && sheet(p));
      inLily = false;
    }

    function render({ scale, cell = 0, grid = [0, 0], t = 0, k = 0, pointer = null }) {
      if (!setup()) return null;
      const gl = G.gl, most = Math.min(4096, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
      const s = Math.min(scale, most / box.w, most / box.h), cw = Math.max(1, Math.round(box.w * s)), ch = Math.max(1, Math.round(box.h * s));
      resize(cw, ch);
      n = open = jobs.length = 0;
      body = 20 * wind(w / 2, 0, t) * k;
      items.forEach((f, i) => {
        if (f.kind === "lily") return lily(f, t, k, pointer);
        MAKE[f.kind](f, t, k, i);
        flush(SHADE[f.kind] || 0);
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, G.stripBuf);
      gl.bufferData(gl.ARRAY_BUFFER, buf.subarray(0, n), gl.DYNAMIC_DRAW);

      gl.bindFramebuffer(gl.FRAMEBUFFER, G.ms);
      gl.viewport(0, 0, cw, ch);
      gl.depthMask(true);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.depthFunc(gl.LEQUAL);
      const B = [box.x, box.y, box.w, box.h];
      jobs.forEach((j, i) => {
        const prog = j.spine ? G.petal : G.strip, u = prog.u;
        gl.useProgram(prog.p);
        gl.bindVertexArray(j.spine ? G.petalVao : G.stripVao);
        gl.uniform4fv(u.uBox, B);
        if (j.spine) {
          gl.uniform4fv(u.uSpine, j.spine);
          gl.uniform4fv(u.uAxis, j.axis);
          gl.uniform4fv(u.uPh, j.ph);
          gl.uniform4fv(u.uHead, j.head);
          gl.uniform4fv(u.uLean, j.lean);
          gl.uniform1f(u.uSeed, j.seed);
          gl.uniform1f(u.uInner, j.inner);
        }
        const go = () => (j.spine ? gl.drawElements(gl.TRIANGLES, G.count, gl.UNSIGNED_SHORT, 0) : gl.drawArrays(gl.TRIANGLES, j.from, j.count));
        // its soft shadow, only on what is already there
        const d = j.spine ? j.R * 0.075 : j.shade;
        if (d) {
          gl.disable(gl.DEPTH_TEST);
          gl.blendFuncSeparate(gl.DST_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
          gl.uniform1f(u.uShadow, j.spine ? 0.13 : 0.15);
          for (let q = 0; q < 5; q++) {
            gl.uniform2f(u.uShift, d * (0.12 + 0.13 * q), d * (0.2 + 0.24 * q));
            go();
          }
        }
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.uniform1f(u.uShadow, 0);
        gl.uniform2f(u.uShift, 0, 0);
        if (j.spine) {
          // each petal has its own slice of depth, in front of everything before it
          gl.enable(gl.DEPTH_TEST);
          gl.depthRange(1 - (i + 1) / jobs.length, 1 - i / jobs.length);
        }
        go();
      });
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, G.ms);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, G.flat);
      gl.blitFramebuffer(0, 0, cw, ch, 0, 0, cw, ch, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.useProgram(G.dots.p);
      gl.bindVertexArray(G.emptyVao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, G.tex);
      gl.uniform1i(G.dots.u.uPic, 0);
      gl.uniform2f(G.dots.u.uSize, cw, ch);
      gl.uniform1f(G.dots.u.uCell, cell);
      gl.uniform2f(G.dots.u.uGrid, grid[0], grid[1]);
      const P = pointer && pointer.on > 0.01 ? [(pointer.x - box.x) * s, ch - (pointer.y - box.y) * s, pointer.r * s, pointer.on] : [0, 0, 1, 0];
      gl.uniform4fv(G.dots.u.uPointer, P);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return G.cv;
    }
    return { box, heads, render };
  }

  root.LiveBouquet = { create };
})(typeof window !== "undefined" ? window : globalThis);
