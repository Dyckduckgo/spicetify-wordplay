import { placeSource } from "./places.ts";
import type { Place } from "./reader.ts";

export const GLYPH_VS = `#version 300 es
layout(location=0) in vec2 corner;
layout(location=1) in vec3 org;
layout(location=2) in vec3 ax;
layout(location=3) in vec3 ay;
layout(location=4) in vec4 box;
layout(location=5) in vec2 uv0;
layout(location=6) in vec4 c0;
layout(location=7) in vec4 c1;
layout(location=8) in vec4 fx;
layout(location=9) in vec2 fx2;
uniform mat4 view;
uniform float dist, aspect;
out vec2 uv; flat out vec4 lim; out vec4 col; flat out vec4 f; flat out vec2 g;
void main() {
  vec2 grow = abs(fx.xy) * .5;
  vec2 p = box.xy + corner * box.zw + (corner * 2. - 1.) * grow;
  vec4 q = view * vec4(org + ax * p.x + ay * p.y, 1.);
  float w = (dist - q.z) / dist;
  gl_Position = vec4(q.x / aspect, q.y, 0., w);
  uv = uv0 + vec2(p.x - box.x, box.w - (p.y - box.y));
  lim = vec4(uv0 + .5, uv0 + box.zw - .5);
  // The colour runs from c0 at the foot of the letter to c1 at its top.
  float pad = 29.;
  col = mix(c0, c1, clamp((p.y - box.y - pad) / max(1., box.w - 2. * pad), 0., 1.));
  f = fx; g = fx2;
}`;

export const GLYPH_FS = `#version 300 es
precision highp float;
in vec2 uv; flat in vec4 lim; in vec4 col; flat in vec4 f; flat in vec2 g;
uniform sampler2D atlas;
uniform float size, reach;
out vec4 o;
float cover(vec2 p, float s) {
  // g.y: blocky pixels this many texels wide. g.x: draw only a line this far either side of the edge.
  if (g.y > 0.) p = lim.xy + (floor((p - lim.xy) / g.y) + .5) * g.y;
  float d = (texture(atlas, clamp(p, lim.xy, lim.zw) / size).r * 2. - 1.) * reach + f.w;
  if (g.x > 0.) d = g.x - abs(d);
  return smoothstep(-s, s, d);
}
void main() {
  vec2 w = fwidth(uv);
  float s = max(max(w.x, w.y) * .7, .35) + f.z;
  float a;
  if (dot(f.xy, f.xy) < 1.) a = cover(uv, s);
  else {
    a = 0.;
    float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
    for (int i = 0; i < 18; i++) a += cover(uv + f.xy * vec2(1., -1.) * ((float(i) + .5 + j) / 18. - .5), s);
    a /= 18.;
  }
  a *= col.a;
  if (a < .003) discard;
  o = vec4(col.rgb * a, a);
}`;

export const SOLID_VS = `#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in vec4 c;
uniform mat4 view; uniform float dist, aspect;
out vec4 col;
void main() {
  vec4 q = view * vec4(pos, 1.);
  gl_Position = vec4(q.x / aspect, q.y, 0., (dist - q.z) / dist);
  col = c;
}`;
export const SOLID_FS = `#version 300 es
precision highp float;
in vec4 col; out vec4 o;
void main() { o = vec4(col.rgb * col.a, col.a); }`;

export const COVER_VS = `#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in vec4 c;
uniform mat4 view; uniform float dist, aspect;
out vec2 uv; out float a;
void main() {
  vec4 q = view * vec4(pos, 1.);
  gl_Position = vec4(q.x / aspect, q.y, 0., (dist - q.z) / dist);
  uv = c.xy; a = c.z;
}`;
export const COVER_FS = `#version 300 es
precision highp float;
in vec2 uv; in float a; uniform sampler2D cover; uniform float pix; out vec4 o;
void main() {
  vec2 p = pix > 0. ? (floor(uv * pix) + .5) / pix : uv;
  vec3 c = pix > 0. ? floor(textureLod(cover, p, 3.).rgb * 9. + .5) / 9. : texture(cover, p).rgb;
  o = vec4(c * a, a);
}`;

export const BG_VS = `#version 300 es
layout(location=0) in vec2 corner;
out vec2 v;
void main() { v = corner; gl_Position = vec4(corner * 2. - 1., 0., 1.); }`;

const BG_HEAD = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform float t, beat, loud, aspect, seed, hasCover;
uniform vec3 c0, c1, c2, c3;
uniform sampler2D cover, mask, photo;
uniform float kind, photoWide;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
vec2 rotate2(vec2 p, float a) { return vec2(p.x * cos(a) + p.y * sin(a), p.y * cos(a) - p.x * sin(a)); }
vec3 grain(vec3 c, float k) { return c + (h21(gl_FragCoord.xy + fract(t) * 91.7) - .5) * k; }
`;

/** Full-screen backgrounds. c0..c3 come from the palette and mean something different in each. */
export const BACKGROUNDS = {
  // The album cover, filling the view, drifting and breathing.
  cover: `
void main() {
  vec2 p = (v - .5) * vec2(aspect, 1.);
  float z = 1.12 + .05 * sin(t * .13) + .012 * beat;
  p /= z * max(1., aspect);
  p += vec2(sin(t * .11 + seed), cos(t * .09 + seed)) * .03;
  p += .006 * vec2(sin(p.y * 9. + t * .6), cos(p.x * 8. + t * .5));
  vec3 art = texture(cover, p + .5).rgb;
  float g = dot(art, vec3(.3, .59, .11));
  art = mix(vec3(g), art, 1.18);
  vec3 plain = mix(c0, c1, smoothstep(.2, .8, fbm(p * 3. + t * .05)));
  vec3 c = mix(plain, art, hasCover);
  float vig = smoothstep(1.25, .25, length((v - .5) * vec2(1.25, 1.35)));
  c = mix(c * c0, c, .5 + .5 * vig) * (.76 + .1 * loud);
  o = vec4(grain(c, .05), 1.);
}`,
  // Slow folds of colour, one dark corner.
  mesh: `
void main() {
  vec2 p = (v - .5) * vec2(aspect, 1.) * .9;
  float s = t * .07 + seed;
  vec2 q = vec2(fbm(p * 1.1 + s), fbm(p * 1.1 - s + 5.2));
  float n = fbm(p * .9 + 2.2 * q + vec2(s * .6, -s * .4));
  float d = dot(p, normalize(vec2(.55 + .3 * sin(s), -.8))) + (n - .5) * 1.5;
  vec3 c = mix(c0, c1, smoothstep(-.55, .15, d));
  c = mix(c, c2, smoothstep(.1, .75, d + .12 * loud));
  c = mix(c, c3, smoothstep(.62, 1.15, d + q.x * .4) * .75);
  c *= 1. + .07 * beat;
  c *= smoothstep(1.35, .35, length((v - .5) * 1.5)) * .45 + .55;
  o = vec4(grain(c, .045), 1.);
}`,
  // Dusk: dark at the top, hot at the ground.
  dusk: `
void main() {
  float y = v.y + (fbm(vec2(v.x * 1.6 + seed, t * .06)) - .5) * .22;
  vec3 c = mix(c2, c1, smoothstep(-.02, .5, y));
  c = mix(c, c0, smoothstep(.35, .95, y));
  float glow = exp(-pow(length((v - vec2(.5, .08)) * vec2(1.3, 1.8)), 2.) * 3.2);
  c += c3 * glow * (.16 + .12 * beat);
  o = vec4(grain(c, .05), 1.);
}`,
  // Paper or a dark board, with fibres and a soft edge.
  paper: `
void main() {
  vec2 p = v * vec2(aspect, 1.);
  float fibre = fbm(p * vec2(70., 9.) + seed) * .5 + fbm(p * vec2(8., 80.)) * .5;
  float blot = fbm(p * 1.7 + seed * 3.);
  vec3 c = mix(c0, c1, smoothstep(.35, .8, blot) * .55);
  c += (fibre - .47) * .07;
  c *= 1. - .22 * pow(length((v - .5) * vec2(1.15, 1.25)), 3.);
  o = vec4(grain(c, .035), 1.);
}`,
  // A fogged window at night. Whatever is drawn in the mask wipes the fog away, like a finger on the glass.
  rain: `
vec3 lights(vec2 p, float soft) {
  vec3 c = mix(c0, c1, smoothstep(.75, -.6, p.y + .15 * sin(p.x * 2. + seed)));
  for (int k = 0; k < 3; k++) {
    float s = 2.3 + float(k) * 1.5;
    vec2 q = p * s + vec2(seed + float(k) * 7.3 + t * .015 * float(k + 1), float(k) * 3.7);
    vec2 id = floor(q), f = fract(q) - .5;
    float n = h21(id + float(k) * 11.), n2 = h21(id + 31.7);
    float low = smoothstep(.95, -.35, p.y);
    float r = mix(.05, .2 + .12 * n2, soft);
    float d = length(f - (vec2(n, n2) - .5) * .5);
    float glow = smoothstep(r, r * mix(.35, .72, soft), d) * step(.42, n) * low;
    c += mix(c2, vec3(.55, .75, 1.), step(.7, n2)) * glow * mix(1.6, .5, soft) * (.8 + .2 * sin(t * .7 + n * 40.));
  }
  return c;
}
void main() {
  vec2 p = (v - .5) * vec2(aspect, 1.) * 2.;
  vec2 bend = vec2(0.);
  float clear = 0., shine = 0.;
  for (int k = 0; k < 2; k++) {
    vec2 g = vec2(4.6 + float(k) * 3.1, 1.15 + float(k) * .5);
    vec2 q = p * g;
    float n = h21(vec2(floor(q.x) + seed, float(k) + 5.));
    q.y += t * (.1 + .2 * n) + n * 13.;
    vec2 id = vec2(floor(q.x), floor(q.y));
    float m = h21(id + 3.1);
    vec2 f = fract(q) - .5;
    float slip = -.2 + .2 * sin(t * (.4 + m) + m * 40.);
    float x = (m - .5) * .55 + .05 * sin(q.y * 7. + m * 20.);
    vec2 d = (f - vec2(x, slip)) / g;
    float on = step(.66, m);
    float size = .012 + .02 * h21(id + 8.8);
    float drop = smoothstep(size, size * .55, length(d * vec2(1., .8))) * on;
    float trail = smoothstep(size * .55, size * .1, abs(d.x)) * smoothstep(0., .03, d.y) * smoothstep(.62 / g.y, .05 / g.y, d.y) * on;
    trail *= .55 + .45 * noise(vec2(id.x * 9., q.y * 26.));
    bend += d * drop * 14.;
    shine += smoothstep(size * .4, 0., length(d - vec2(-size, size) * .3)) * on;
    clear = max(clear, max(drop, trail * .7));
  }
  vec2 bq = p * 13.;
  vec2 bid = floor(bq);
  float bn = h21(bid + seed);
  vec2 bd = (fract(bq) - .5 - (vec2(bn, h21(bid + 9.)) - .5) * .6) / 13.;
  float life = fract(bn * 7. + t * .05);
  float bead = smoothstep(.013, .006, length(bd)) * step(.55, bn) * smoothstep(0., .1, life) * smoothstep(1., .6, life);
  bend += bd * bead * 14.;
  clear = max(clear, bead);
  vec2 e = vec2(.0028 / aspect, .0028);
  float wipe = texture(mask, v).r;
  float rim = texture(mask, v + e).r - texture(mask, v - e).r;
  float edge = abs(rim);
  bend += rim * .05;
  float haze = .7 + .16 * fbm(p * 1.6 + seed) - .06 * loud;
  vec3 fog = mix(lights(p, 1.) * 1.25, c3 * (.86 + .2 * v.y), haze);
  fog += (h21(floor(gl_FragCoord.xy * .7)) - .5) * .02;
  vec3 seen = lights(p + bend, .12) * 1.08;
  vec3 c = mix(fog, seen, max(clear * .9, wipe * .97));
  c += rim * .2 + edge * .1 + shine * .5;
  c *= 1. - .3 * pow(length((v - .5) * vec2(1.2, 1.3)), 2.5);
  o = vec4(grain(c, .035), 1.);
}`,
  // A glowing horizon and an endless floor that rolls towards you.
  grid: `
void main() {
  vec2 p = (v - .5) * vec2(aspect, 1.) * 2.;
  float h = -.22;
  vec3 c = mix(c1, c0, smoothstep(h, .85, p.y));
  c += c2 * exp(-abs(p.y - h) * 7.) * (.5 + .35 * beat);
  if (p.y < h) {
    float z = .42 / (h - p.y);
    vec2 q = vec2(p.x * z * 1.5, z * 1.7 + t * 1.6);
    vec2 w = fwidth(q);
    vec2 l = abs(fract(q) - .5);
    vec2 a = smoothstep(.5 - .035 - w * 1.4, vec2(.5), l) * smoothstep(1.2, .25, w);
    float line = max(a.x, a.y);
    float wave = exp(-pow((z - (1. - beat) * 7. - .4) * .9, 2.));
    float far = exp(-z * .16);
    c = mix(c0 * .7, c, exp(-z * .05) * .25);
    c += c3 * line * far * (.55 + 1.1 * wave) + c2 * wave * .1;
    c += c2 * exp(-(h - p.y) * 6.) * .35;
  } else {
    float s = step(.9965, h21(floor(gl_FragCoord.xy / 2.)));
    c += s * .35 * smoothstep(0., .5, p.y);
  }
  o = vec4(grain(c, .04), 1.);
}`,
  // The cover run through a bad photocopier, shifting a few times a second.
  zine: `
void main() {
  float k = floor(t * 7.);
  vec2 jig = (vec2(h21(vec2(k, 1.)), h21(vec2(k, 2.))) - .5) * .008;
  vec2 p = (v - .5) * vec2(aspect, 1.);
  mat2 m = mat2(.966, -.259, .259, .966);
  float n = 74.;
  vec2 q = m * (p + jig) * n;
  vec2 cell = (floor(q) + .5) * m / n;
  vec2 u = cell / (1.12 * max(1., aspect)) + .5;
  float g = mix(fbm(cell * 4. + seed), dot(textureLod(cover, u, 2.).rgb, vec3(.3, .59, .11)), hasCover);
  g = clamp((g - .5) * 1.5 + .56, 0., 1.);
  float d = length(fract(q) - .5);
  float dot_ = smoothstep(-.07, .07, sqrt(1. - g) * .7 - d);
  float dirt = fbm(p * vec2(3., 60.) + k * 3.1);
  float fold = smoothstep(.006, 0., abs(p.x + .02 * sin(p.y * 7.) - (h21(vec2(seed, 4.)) - .5) * aspect * .6));
  vec3 c = mix(c1, c0, dot_ * .82);
  c = mix(c, c0, smoothstep(.62, .75, dirt) * .4 + fold * .35);
  c = mix(c, c1, step(.985, h21(floor(p * 210.) + k)) * .7);
  c *= 1. - .35 * pow(length((v - .5) * vec2(1.2, 1.3)), 2.);
  o = vec4(grain(c, .09), 1.);
}`,
  // City lights, far out of focus.
  bokeh: `
void main() {
  vec2 p = (v - .5) * vec2(aspect, 1.) * 2.;
  vec3 c = mix(c1, c0, smoothstep(-.9, .7, p.y + .3 * fbm(p + seed)));
  for (int k = 0; k < 4; k++) {
    float s = 1.1 + float(k) * .7;
    vec2 q = p * s + vec2(seed + t * .03 * float(k + 1), float(k) * 5.1 + .15 * sin(t * .1 + float(k)));
    vec2 id = floor(q), f = fract(q) - .5;
    float n = h21(id + float(k) * 17.), m = h21(id + 41.);
    float r = .2 + .2 * m;
    float d = length(f - (vec2(n, m) - .5) * .35);
    float disc = smoothstep(r, r - .05, d) * (.55 + .45 * smoothstep(r - .14, r - .02, d)) * step(.5, n);
    c += mix(c2, c3, step(.6, m)) * disc * .36 * smoothstep(1.5, -.5, abs(p.y + .1)) * (.75 + .25 * sin(t * (.3 + n) + n * 30.) + .15 * loud);
  }
  // Wet ground catches the light.
  float wet = smoothstep(-.62, -.95, p.y);
  c = mix(c, c * .45 + c2 * .1 * fbm(vec2(p.x * 9., p.y * 1.5 + t * .1)), wet);
  o = vec4(grain(c, .045), 1.);
}`,
  // Heavy silk, lit from one side.
  silk: `
void main() {
  vec2 p = (v - .5) * vec2(aspect, 1.);
  float s = t * .09 + seed;
  float w = p.x * 1.5 + p.y * .8 + .8 * fbm(p * 1.2 + s * .5);
  float fold = sin(w * 5. + 1.7 * sin(p.y * 2.3 + s) + s);
  float shade = .5 + .5 * fold;
  float shine = pow(max(0., cos(w * 5. + 1.7 * sin(p.y * 2.3 + s) + s - 1.)), 9.);
  vec3 c = mix(c0, c1, shade);
  c = mix(c, c2, shine * .5);
  c += c3 * exp(-dot(p - vec2(.0, .12), p - vec2(.0, .12)) * 5.) * (.2 + .06 * beat);
  c *= 1. - .55 * pow(length((v - .5) * vec2(1.2, 1.3)), 2.);
  o = vec4(grain(c, .04), 1.);
}`,
  // The artist's picture in the song's inks. Five ways to print it.
  portrait: `
uniform float side, calm;
float pic(vec2 q, out float in_) {
  // q runs from -1 to 1 over a square; the middle of the picture fills it.
  vec2 u = q * .5; if (photoWide > 1.) u.x /= photoWide; else u.y *= photoWide;
  u += .5;
  vec2 e = smoothstep(vec2(-.002), vec2(.004), u) * smoothstep(vec2(1.002), vec2(.996), u);
  in_ = e.x * e.y;
  float l = dot(texture(photo, clamp(u, 0., 1.)).rgb, vec3(.3, .59, .11));
  return smoothstep(.02, .95, l);
}
vec3 duo(float l) { return mix(mix(c3, c0, smoothstep(0., .32, l)), mix(c1, c2, smoothstep(.52, .98, l)), smoothstep(.2, .66, l)); }
void main() {
  vec2 p = (v - .5) * vec2(aspect, 1.) * 2.;
  float k = floor(kind + .5), a, l;
  float slow = 1. + .05 * sin(t * .17 + seed);
  vec2 at = vec2(side * min(aspect * .46, .86), 0.);
  vec3 c = mix(c3, c0, .55 + .45 * smoothstep(-1., 1., p.y + .3 * sin(p.x + t * .1)));
  if (k < .5) {
    vec2 q = (p - at) / (1.12 * slow);
    float d0 = pic(q, a); q += (d0 - .5) * .035 * vec2(sin(t * .5), cos(t * .4));
    l = pic(q, a);
    float edge = smoothstep(-1.02, -.25, q.x * (side == 0. ? 1. : side)) * a; if (side == 0.) edge = a * smoothstep(-1., -.1, q.y);
    float dots = length(fract(rotate2(p, .5) * 26.) - .5);
    vec3 m = duo(l + (smoothstep(.55, .1, dots) - .5) * .16 * (1. - l));
    c = mix(c, m, edge);
  } else if (k < 1.5) {
    float n = 6., s = floor((p.x / aspect * .5 + .5) * n), r = h21(vec2(s, seed));
    vec2 q = (p - vec2(side * aspect * .24, (r - .5) * .5 + .1 * sin(t * (.4 + r) + s * 2.) + .05 * beat * (r - .5))) / (1.42 * slow);
    q.x += (r - .5) * .16;
    l = pic(q, a);
    vec3 m = mod(s, 2.) < 1. ? duo(l) : mix(c1 * .55, c2, smoothstep(.1, .9, l));
    float f = fract((p.x / aspect * .5 + .5) * n);
    c = mix(mix(c3, c0, .6), m, a * .95) * (1. - .5 * smoothstep(.04, .0, min(f, 1. - f)));
    c = mix(c, c * .42 + c3 * .3, side == 0. ? smoothstep(.2, -.6, p.y) : smoothstep(.25, -.7, p.x * side));
  } else if (k < 2.5) {
    float o1, o2, o3, g = .1 + .05 * sin(t * .6) + .03 * beat;
    vec2 q = (p - at) / (1.06 * slow);
    float l1 = pic(q - vec2(g * 2.4, 0.), o1), l2 = pic(q + vec2(g * 2.4, .0), o2), l3 = pic(q, o3);
    c = mix(c, mix(c, c1, .75), smoothstep(.42, .75, l1) * o1);
    c = mix(c, mix(c, c2, .6), smoothstep(.5, .85, l2) * o2);
    c = mix(c, duo(l3), o3 * smoothstep(1.02, .7, abs(q.x)));
  } else if (k < 3.5) {
    vec2 q = p - at; float r = length(q), rad = .74 + .015 * beat, ang = atan(q.y, q.x);
    float rays = step(.5, fract(ang / 6.2832 * 14. + t * .025));
    c = mix(mix(c0, c1, .32), mix(c0, c1, .62), rays);
    c = mix(c, c * .55, smoothstep(.2, 1.9, r));
    for (float i = 1.; i < 4.; i++) c = mix(c, mix(c2, c1, i / 4.), smoothstep(.012, .004, abs(r - rad - i * .075 - .02 * loud)) * (1. - i * .2));
    l = pic(q / rad * 1.02, a);
    c = mix(c, duo(l), smoothstep(rad, rad - .008, r) * a);
    c = mix(c, c2, smoothstep(.02, .012, abs(r - rad)));
  } else {
    vec2 q = (p - at) / (1.12 * slow);
    float n = 34.; vec2 g = rotate2(q, .62) * n, id = floor(g) + .5, f = g - id;
    l = pic(rotate2(id / n, -.62), a);
    float r = sqrt(1. - l) * .72, dot_ = smoothstep(r + .06, r - .06, length(f));
    vec3 paper = mix(c2, vec3(1.), .25), inkc = mix(c0, c3, .35);
    float edge = a * (side == 0. ? 1. : smoothstep(-1.04, -.5, q.x * side));
    c = mix(paper, mix(paper, c1, .55), smoothstep(-1., 1., p.x * -side + p.y * .4) * .6);
    c = mix(c, inkc, dot_ * edge);
    c = mix(c, c0, .55 * smoothstep(.1, -1., (side == 0. ? p.y : p.x * side)));
  }
  o = vec4(grain(c * (1. - .22 * pow(length((v - .5) * vec2(1.2, 1.3)), 2.)), .04), 1.);
}`,
  // Two flat poster colours melting into each other.
  wash: `
void main() {
  vec2 p = v * vec2(aspect, 1.);
  float n = fbm(p * .9 + seed + t * .04);
  float d = v.y + (n - .5) * .7 + (v.x - .5) * .25;
  vec3 c = mix(c1, c0, smoothstep(.15, .85, d));
  c += (h21(floor(gl_FragCoord.xy / 2.)) - .5) * .022;
  o = vec4(grain(c, .03), 1.);
}`,
} as const;
export type BackgroundId = keyof typeof BACKGROUNDS | `at-${Place}`;
export const backgroundSource = (id: BackgroundId) => BG_HEAD + (id.startsWith("at-") ? placeSource(id.slice(3) as Place) : BACKGROUNDS[id as keyof typeof BACKGROUNDS]);
