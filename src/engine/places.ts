import { type Palette, type RGBA, lch, toward } from "./color.ts";
import type { Place } from "./reader.ts";

/** Helpers every place shares. `cam` is x, y and push; layers further away move less. */
const HEAD = `
uniform vec3 cam; uniform float lamp, calm, side, sunx;
vec2 P(float d) { return (v - .5) * vec2(aspect, 1.) * 2. / (1. + cam.z * d) + cam.xy * d; }
/** Smooth-edged inside test: d below zero is inside. */
float on(float d) { return clamp(.5 - d / max(fwidth(d), 1e-5), 0., 1.); }
float ridge(float x, float s) { return fbm(vec2(x + s * 13.7, s * 3.1)); }
float stars(vec2 p, float many) {
  vec2 g = p * 21., id = floor(g), f = fract(g) - .5;
  float n = h21(id), r = .035 + .075 * pow(h21(id + 3.), 3.);
  return smoothstep(r, 0., length(f - (vec2(h21(id + 7.), h21(id + 13.)) - .5) * .7)) * step(1. - many, n) * (.65 + .35 * sin(t * (.6 + 1.6 * n) + n * 60.));
}
/** Small lights drifting about: fireflies, embers, dust, bubbles. */
float motes(vec2 p, float size, float many, vec2 way) {
  float s = 0.;
  for (int k = 0; k < 3; k++) {
    float z = 2.2 + float(k) * 1.5;
    vec2 g = p * z - way * t * (.5 + .25 * float(k)) + float(k) * 7.7 + seed, id = floor(g), f = fract(g) - .5;
    float n = h21(id + float(k) * 3.);
    vec2 o = vec2(sin(t * (.5 + n) + n * 40.), cos(t * (.4 + n) + n * 70.)) * .25;
    s += smoothstep(size * z, 0., length(f - o)) * step(1. - many, n) * (.55 + .45 * sin(t * (1. + n) + n * 30.));
  }
  return s;
}
vec3 orb(vec3 c, vec2 p, float r, float rough) {
  float d = length(p);
  c += c2 * lamp * (exp(-d * 2.4) * .34 + exp(-max(0., d - r) * 11.) * .22);
  return mix(c, mix(c2, vec3(1.), .5) * (1. - rough * .22 * fbm(p * 11. + 4.)), lamp * on(d - r));
}
vec3 hills(vec3 c, float from, float to, float amp, float freq, int n) {
  for (int i = 0; i < n; i++) {
    float k = (float(i) + .5) / float(n);
    vec2 q = P(.12 + .8 * k);
    float d = q.y - mix(from, to, k) - (ridge(q.x * freq * (1. + .5 * k), seed + float(i) * 5.) - .47) * amp * (1. - .3 * k);
    vec3 l = mix(mix(c1, c3, .38), c3, k);
    l = mix(l, c1, smoothstep(0., -.6, d) * .35 * (1. - k));
    c = mix(c, l, on(d));
  }
  return c;
}
vec3 puffs(vec3 c, float from, float to, float speed, int n) {
  for (int i = 0; i < n; i++) {
    float k = (float(i) + .5) / float(n);
    vec2 q = P(.1 + .85 * k);
    float x = q.x * (.75 - .2 * k) + t * speed * (.3 + k) + float(i) * 9.1 + seed;
    float top = mix(from, to, k) + (fbm(vec2(x * 1.3, float(i))) - .4) * .85 + (fbm(vec2(x * 4.5, q.y * 2. + float(i))) - .45) * .26;
    float d = q.y - top;
    vec3 l = mix(mix(c1, c2, .75), mix(c1, c3, .3 + .3 * k), smoothstep(.02, -.55, d + (fbm(vec2(x * 3., q.y * 3.)) - .5) * .25));
    c = mix(c, l, smoothstep(.035, -.035, d) * (.85 + .15 * k));
  }
  return c;
}
vec3 finish(vec3 c, float dark) { return grain(c * (1. - dark * pow(length((v - .5) * vec2(1.2, 1.3)), 2.4)), .035); }
float place(float i) { return h21(vec2(seed + i, i * 3.7)); }
`;

const BODY: Record<Place, string> = {
  night: `
void main() {
  vec2 p = P(.05);
  vec3 c = mix(c1, c0, smoothstep(-.7, .7, p.y));
  float band = exp(-pow((p.y - p.x * .3 - .3) * 1.9, 2.));
  c += mix(c1, c2, .4) * band * pow(fbm(p * 2.6 + seed), 2.) * .55;
  c += (stars(p, .3) + stars(p * 1.9 + 5., .22) * .6 * (.4 + band)) * smoothstep(-.6, .3, p.y);
  c = orb(c, P(.08) - vec2(sunx, .5), .2, 1.);
  float cl = smoothstep(.45, .8, fbm(vec2(p.x * .9 + t * .025, p.y * 3.4) + seed));
  c = mix(c, c1 * 1.1, cl * .3);
  c = hills(c, -.3, -.92, .8, .55, 4);
  o = vec4(finish(c, .5), 1.);
}`,
  sea: `
void main() {
  vec2 p = P(.06);
  float h = -.12, sx = sunx;
  vec3 c = mix(c1, c0, smoothstep(h, 1.05, p.y));
  c = mix(c, mix(c1, c2, .6), smoothstep(.5, .85, fbm(vec2(p.x * .8 + t * .015, p.y * 5.) + seed)) * .45 * smoothstep(h, .3, p.y));
  c = orb(c, p - vec2(sx, h + .22), .27, 0.);
  for (int i = 0; i < 8; i++) {
    float k = float(i) / 7.;
    vec2 q = P(.08 + .85 * k);
    float y = h - pow(k, 1.45) * .98 + (.004 + .055 * k) * (sin(q.x * (9. - 6. * k) + t * (.7 + .5 * k) + float(i) * 2.4) + .5 * sin(q.x * (17. - 9. * k) - t * .9 + float(i)));
    float d = q.y - y;
    vec3 l = mix(mix(c1, c3, .45), c3, sqrt(k));
    l += c2 * .22 * exp(-abs(d) * (70. - 45. * k)) * (1. - .5 * k);
    float col = exp(-pow((q.x - sx) / (.17 + .5 * k), 2.));
    l += c2 * lamp * col * smoothstep(.52, .72, noise(vec2(q.x * (16. - 9. * k), d * 60. + t * 1.6 + float(i) * 3.))) * .75;
    c = mix(c, l, on(d));
  }
  o = vec4(finish(c, .42), 1.);
}`,
  road: `
void main() {
  vec2 p = P(.1);
  float h = -.1, go = t * 5.5;
  vec3 c = mix(c1, c0, smoothstep(h, .95, p.y));
  c += stars(p, .16) * smoothstep(.2, .9, p.y);
  vec2 s = p - vec2(0., h + .2);
  float slit = smoothstep(.0, .012, abs(fract(s.y * 11.) - .5) - .08 - .3 * smoothstep(.2, -.3, s.y));
  c += c2 * lamp * exp(-length(s) * 2.) * .35;
  c = mix(c, mix(c1, c2, smoothstep(-.25, .4, s.y)) * 1.12, lamp * on(length(s) - .46) * mix(1., slit, step(s.y, .16)));
  float m = h - .02 + pow(ridge(p.x * 1.1, seed), 1.5) * .42 * smoothstep(.05, .9, abs(p.x));
  c = mix(c, mix(c1, c3, .66), on(p.y - m) * step(h, p.y));
  float down = h - p.y;
  if (down > 0.) {
    float z = .9 / max(down, .012);
    float bend = sin(t * .23 + seed) * .012 * z * z * .12;
    float x = p.x * z - bend * z;
    float far = exp(-z * .07);
    vec3 g = mix(c3, mix(c3, c1, .3), step(.5, fract((z + go) * .16)) * .5 * far);
    vec3 r = mix(c3 * .75, c1 * .3, .25);
    float w = fwidth(x);
    c = mix(g, r, smoothstep(w, -w, abs(x) - 1.05));
    float dash = step(.5, fract((z + go) * .3)) * smoothstep(w, -w, abs(x) - .035);
    float kerb = smoothstep(w, -w, abs(abs(x) - .96) - .03);
    c = mix(c, mix(c2, vec3(1.), .4), (dash + kerb) * far);
    c = mix(c, mix(c1, c2, .3), exp(-down * 13.) * .75);
  }
  for (int i = 0; i < 7; i++) {
    float z = 17.5 * (1. - fract(float(i) / 7. + go / 17.5)) + .55;
    float s = mod(float(i), 2.) < 1. ? 1. : -1.;
    vec2 q = (p - vec2(s * 1.65 / z, h)) * z;
    float a = exp(-z * .05) * smoothstep(17.5, 13., z);
    c = mix(c, c3, a * max(on(abs(q.x) - .03) * step(-.9, q.y) * step(q.y, 1.5), on(abs(q.y - 1.5) - .03) * step(0., -q.x * s) * step(-.5, q.x * s)));
    c += c2 * a * exp(-length(q - vec2(-s * .45, 1.42)) * 7.) * .8;
  }
  o = vec4(finish(c, .45), 1.);
}`,
  city: `
void main() {
  vec2 p = P(.05);
  float g = -.74;
  float wet = step(p.y, g);
  float up = wet > .5 ? 2. * g - p.y : p.y;
  float ripple = wet * (noise(vec2(p.x * 7., p.y * 46. + t * 1.2)) - .5) * .09;
  vec3 c = mix(c1, c0, smoothstep(-.5, .9, up));
  c += stars(vec2(p.x, up), .18) * smoothstep(.1, .8, up);
  c = orb(c, vec2(p.x + ripple, up) - vec2(sunx, .55), .17, 1.);
  for (int i = 0; i < 3; i++) {
    float k = float(i) / 2.;
    vec2 q = vec2(P(.15 + .6 * k).x + ripple, up);
    float n = 5.6 - 1.7 * k;
    float id = floor(q.x * n), f = fract(q.x * n);
    float hgt = mix(.55, -.12, k) * (.35 + .9 * h21(vec2(id, float(i) + seed))) - .28;
    float notch = step(.6, h21(vec2(id, 9. + seed))) * step(abs(f - .5), .2) * .09;
    float in_ = step(q.y, hgt + notch) * step(.03, f);
    vec3 b = mix(mix(c1, c3, .5 + .2 * k), c3, k) * (.85 + .25 * smoothstep(hgt, g, q.y) * (1. - k));
    vec2 w = vec2(f * 6., (hgt - q.y) * (21. - 5. * k)), wid = floor(w), wf = fract(w);
    float lit = step(.58, h21(wid + id * 7.3 + float(i) * 3.)) * step(.22, wf.x) * step(wf.x, .78) * step(.28, wf.y) * step(wf.y, .8) * step(.5, wid.y + .1) * step(.9, w.x) * step(w.x, 5.6);
    float who = h21(wid * 1.7 + id);
    lit *= .55 + .45 * smoothstep(-.2, .2, sin(t * .25 * (1. + who) + who * 50.));
    b += mix(c2, vec3(1., .82, .5), step(.4, who)) * lit * (.5 + .4 * k);
    c = mix(c, b, in_);
  }
  c = mix(c, c * .5 + c1 * .08, wet);
  for (int i = 0; i < 5; i++) {
    float n = place(float(i) + 2.), way = n < .5 ? -1. : 1.;
    float x = (fract(n * 7. + t * (.07 + .06 * n)) * 2.6 - 1.3) * aspect * way;
    vec2 q = p - vec2(x, g - .045 - .05 * n);
    c += (way > 0. ? vec3(1., .9, .7) : vec3(1., .16, .12)) * (exp(-length(q * vec2(4., 26.)) * 2.4) + .35 * exp(-abs(q.y) * 60.) * smoothstep(.55, 0., -q.x * way) * step(q.x * way, 0.));
  }
  o = vec4(finish(c, .5), 1.);
}`,
  field: `
void main() {
  vec2 p = P(.05);
  vec3 c = mix(c1, c0, smoothstep(-.35, .95, p.y));
  c = orb(c, p - vec2(sunx, .5), .2, 0.);
  float cl = smoothstep(.48, .66, fbm(vec2(p.x * 1.2 + t * .03, p.y * 2.6) + seed)) * smoothstep(0., .4, p.y);
  c = mix(c, mix(c2, vec3(1.), .75), cl * .8);
  for (int i = 0; i < 4; i++) {
    float k = float(i) / 3.;
    vec2 q = P(.15 + .85 * k);
    float sway = sin(q.x * 3. + t * 1.1 + float(i)) * .012 * k;
    float base = -.22 - .56 * k + (ridge(q.x * .45 * (1. + .3 * k), seed + float(i) * 4.) - .47) * .5;
    float blade = abs(fract((q.x + sway * (q.y - base) * 9.) * (34. - 13. * k) + h21(vec2(floor(q.x * 5.), k))) - .5) * 2.;
    float d = q.y - base - (1. - blade) * .09 * k * (.5 + noise(vec2(q.x * 14., k * 9.)));
    vec3 l = mix(mix(c1, c3, .62), c3 * .72, k);
    l = mix(l, mix(c3, c2, .5), smoothstep(-.14, .06, d) * .55);
    vec2 fq = vec2(q.x * (6.5 - 2. * k), (q.y - base) * (9. - 3. * k)), id = floor(fq);
    float n = h21(id + float(i) * 5.);
    float flower = smoothstep(.17, .12, length((fract(fq) - .5 - (vec2(n, h21(id + 4.)) - .5) * .5) * vec2(1., 1.1))) * step(.66, n) * step(d, -.03) * step(.2, k);
    l = mix(l, mix(vec3(1.), c2, step(.85, n)), flower * .9);
    c = mix(c, l, on(d));
  }
  c += c2 * motes(p, .02, .25, vec2(.12, .1)) * .5;
  o = vec4(finish(c, .28), 1.);
}`,
  forest: `
void main() {
  vec2 p = P(.05);
  vec3 c = mix(c1, c0, smoothstep(-.5, 1.1, length(p * vec2(.75, .9) - vec2(.1, .15))));
  c += c2 * exp(-dot(p - vec2(.1, .25), p - vec2(.1, .25)) * 1.8) * .4 * lamp;
  for (int i = 0; i < 4; i++) {
    float k = float(i) / 3.;
    vec2 q = P(.12 + .85 * k);
    float n = 5.2 - 3. * k, id = floor(q.x * n + place(float(i)));
    float f = fract(q.x * n + place(float(i))) - .5;
    float r = h21(vec2(id, float(i) + 2.)), lean = (r - .5) * .12;
    float wide_ = (.07 + .08 * r) * (1. + .55 * smoothstep(-.35, -1., q.y)) * (1. + .1 * noise(vec2(q.y * 9., id)));
    float trunk = on(abs(f - lean * q.y - (r - .5) * .4) - wide_) * step(.18, r);
    vec3 l = mix(mix(c1, c3, .4), c3 * .8, k);
    c = mix(c, l, trunk);
    float leaf = q.y - mix(.55, .95, k) + (fbm(q * vec2(2.4, 2.) + float(i) * 6. + vec2(sin(t * .4) * .04, 0.)) - .3) * 1.15;
    c = mix(c, l * 1.05, smoothstep(-.02, .03, leaf));
    float ground = q.y + .62 + .32 * k - (ridge(q.x * 1.3, float(i)) - .5) * .18;
    c = mix(c, l, on(ground));
    c = mix(c, mix(c1, c2, .2), smoothstep(-.1, -.8, q.y) * .22 * (1. - k));
  }
  float a = p.x * .9 + p.y * .55;
  c += c2 * lamp * smoothstep(.45, .8, noise(vec2(a * 3.4 + t * .04, 2. + seed))) * smoothstep(-.9, .9, p.y) * .22;
  c += mix(c2, vec3(1., .95, .6), .5) * motes(p, .022, .42, vec2(.05, .06));
  o = vec4(finish(c, .55), 1.);
}`,
  sky: `
void main() {
  vec2 p = P(.05);
  vec3 c = mix(c1, c0, smoothstep(-.6, .95, p.y));
  c = orb(c, p - vec2(sunx, .3), .23, 0.);
  float wisp = smoothstep(.5, .8, fbm(vec2(p.x * .9 + t * .05, p.y * 4.) + seed));
  c = mix(c, mix(c2, vec3(1.), .5), wisp * .4);
  c = puffs(c, -.12, -1., .09, 4);
  o = vec4(finish(c, .3), 1.);
}`,
  space: `
void main() {
  vec2 p = P(.05);
  float s = seed + t * .01;
  float n = fbm(p * 1.1 + s), m = fbm(p * 1.7 - s + 3. * n);
  vec3 c = mix(c0, c1, smoothstep(.35, .8, n) * .8);
  c += c2 * pow(m, 3.) * smoothstep(.3, .75, n) * .8;
  c += stars(p + t * .004, .4) + stars(P(.2) * 2. + 9., .3) * .6;
  vec2 q = P(.35) - vec2(side * aspect * .72, -.42);
  float r = .62, d = length(q);
  c += c2 * exp(-max(0., d - r) * 6.) * .28;
  if (d < r + .01) {
    vec3 nrm = vec3(q, sqrt(max(0., r * r - d * d))) / r;
    float light = clamp(dot(nrm, normalize(vec3(-side * .7, .6, .45))), 0., 1.);
    float band = fbm(vec2(nrm.x * .8 + t * .02, nrm.y * 4.5 + fbm(nrm.xy * 3. + seed) * .9));
    vec3 b = mix(c3, mix(c1, c2, smoothstep(.3, .7, band)), .92) * (.05 + 1.05 * light);
    b += c2 * pow(1. - nrm.z, 3.) * light * .8;
    c = mix(c, b, on(d - r));
  }
  vec2 e = mat2(.94, .34, -.34, .94) * q;
  float ring = length(e * vec2(1., 4.2));
  float in_ = smoothstep(.82, .86, ring) * smoothstep(1.24, 1.18, ring) * (.5 + .5 * noise(vec2(ring * 42., 1.)));
  c = mix(c, mix(c2, c1, .3), in_ * (e.y < 0. || d > r ? 1. : 0.) * .7);
  o = vec4(finish(c, .4), 1.);
}`,
  fire: `
void main() {
  vec2 p = P(.3);
  vec3 c = mix(c0, c3, smoothstep(-.2, 1., p.y));
  c += c1 * exp(-(p.y + 1.) * 1.3) * .5 * (.85 + .15 * loud);
  for (int i = 0; i < 3; i++) {
    float k = float(i) / 2.;
    vec2 q = P(.25 + .7 * k);
    float x = q.x * (1.3 + .5 * k) + float(i) * 5.3 + seed;
    float n = fbm(vec2(x + .25 * sin(q.y * 4. + t * 1.3), q.y * 1.25 - t * (1. + .35 * k)));
    n = n * 1.25 + noise(vec2(x * 3.2, q.y * 3. - t * 2.4)) * .22;
    float f = n - (q.y + 1.12 - .32 * (1. - k)) * (.68 + .22 * k);
    vec3 l = mix(c1, c2, smoothstep(.06, .4, f));
    l = mix(l, mix(c2, vec3(1.), .6), smoothstep(.4, .75, f));
    c = mix(c, l * (.62 + .38 * k), smoothstep(0., .1, f) * .94);
  }
  vec2 q = P(.7);
  c += mix(c2, vec3(1., .8, .4), .4) * motes(q + vec2(.12 * sin(q.y * 3. + t), 0.), .02, .5, vec2(.1, 1.1)) * 1.4;
  o = vec4(finish(c, .4), 1.);
}`,
  storm: `
void main() {
  vec2 p = P(.05);
  float n = fbm(p * vec2(1., 1.7) + vec2(t * .05, 0.) + seed), m = fbm(p * vec2(2., 3.2) + n * 1.8 - t * .03);
  vec3 c = mix(c3, c0, smoothstep(.2, .7, m + .2 * p.y));
  c = mix(c, c1, smoothstep(.45, .85, m) * .65 + exp(-abs(p.y + .3) * 3.) * .5);
  float w = floor(t / 4.7), age = fract(t / 4.7) * 4.7 - 1. - h21(vec2(w, seed)) * 2.;
  float strike = step(0., age) * exp(-age * 5.) * (1. - calm);
  float bx = (h21(vec2(w, 5.)) - .5) * aspect * 1.4;
  float path = bx + (noise(vec2(p.y * 3.2, w)) - .5) * .5 + (noise(vec2(p.y * 11., w + 4.)) - .5) * .14;
  c += c2 * strike * exp(-length((p - vec2(bx, .55)) * vec2(1., 1.5)) * 2.) * .5;
  c += mix(c2, vec3(1.), .7) * strike * (smoothstep(.014, .004, abs(p.x - path)) + exp(-abs(p.x - path) * 24.) * .4) * step(-.42, p.y);
  c = hills(c, -.42, -.98, .5, .7, 3);
  for (int k = 0; k < 3; k++) {
    float z = float(k);
    vec2 q = P(.4 + .3 * z);
    q.x += q.y * .16;
    q *= vec2(17. - 4. * z, 1.1 - .2 * z);
    float id = floor(q.x), r = h21(vec2(id, z + 2.));
    float y = fract(q.y + t * (1.9 + .8 * r) + r * 9.);
    c += mix(c1, vec3(.8, .9, 1.), .6) * smoothstep(.09, .0, abs(fract(q.x) - .5)) * smoothstep(0., .06, y) * smoothstep(.34, .06, y) * step(.35, r) * (.2 + .08 * z);
  }
  o = vec4(finish(c, .5), 1.);
}`,
  snow: `
void main() {
  vec2 p = P(.05);
  vec3 c = mix(c1, c0, smoothstep(-.4, .95, p.y));
  c += stars(p, .16) * smoothstep(.2, .8, p.y) * .7;
  c = orb(c, p - vec2(sunx, .5), .16, 1.);
  for (int i = 0; i < 4; i++) {
    float k = float(i) / 3.;
    vec2 q = P(.15 + .8 * k);
    float base = -.26 - .55 * k + (ridge(q.x * .6, seed + float(i) * 3.) - .47) * .4;
    float n = 7. - 3.4 * k, id = floor(q.x * n), r = h21(vec2(id, float(i) + seed));
    float f = (fract(q.x * n) - .5) / n;
    float tall = (.22 + .3 * r) * (.7 + .8 * k);
    float yy = (q.y - base + .06) / tall;
    float tier = fract(yy * 4.);
    float half_ = min(tall * .3, .47 / n) * (1. - yy) * (.62 + .38 * (1. - tier)) * 1.05;
    float tree = step(.3, r) * step(0., yy) * step(yy, 1.) * on(abs(f) - half_);
    vec3 wood = mix(mix(c1, c3, .5), c3, k);
    c = mix(c, mix(wood, vec3(.95, .97, 1.), smoothstep(.45, .0, tier) * .55 * step(-.4 * half_, f)), tree);
    float d = q.y - base;
    vec3 l = mix(mix(c1, c2, .55), mix(c2, vec3(1.), .4), k) * (.72 + .28 * smoothstep(-.4, .02, d));
    c = mix(c, l, on(d));
  }
  for (int k = 0; k < 4; k++) {
    float z = 2.1 + 1.5 * float(3 - k);
    vec2 g = P(.4 + .2 * float(k)) * z + vec2(sin(t * .5 + float(k)) * .35, t * (.75 + .1 * float(k))) + float(k) * 5.1 + seed;
    vec2 id = floor(g);
    float n = h21(id);
    c = mix(c, vec3(1.), smoothstep(.1, .03, length(fract(g) - .5 - (vec2(n, h21(id + 2.)) - .5) * .7)) * step(.35, n) * .85);
  }
  o = vec4(finish(c, .32), 1.);
}`,
  room: `
void main() {
  vec2 p = P(.35);
  float floor_ = -.6;
  vec2 w = p - vec2(side * min(.62, aspect * .42), .27);
  vec2 size = vec2(.4, .5);
  float stripes = .5 + .5 * sin(p.x * 34.);
  vec3 c = mix(c0, c3, .25 + .1 * step(.5, stripes)) * (1.05 - .3 * smoothstep(-.6, 1., p.y));
  c += c2 * exp(-length(w * vec2(.8, .7)) * 1.7) * .3 * lamp;
  vec2 a = abs(w) - size;
  float box = max(a.x, a.y);
  c = mix(c, mix(c3, c1, .35), on(box - .055));
  vec2 q = P(.08) - vec2(side * min(.62, aspect * .42), .27);
  vec3 out_ = mix(c1, c0 * 1.5, smoothstep(-.5, .55, q.y)) + stars(q * 1.4, .3) * .8;
  float md = length(q - vec2(.12, .2));
  out_ += c2 * exp(-md * 5.) * .4;
  out_ = mix(out_, mix(c2, vec3(1.), .5), on(md - .11) * lamp);
  float b = floor(q.x * 11.);
  out_ = mix(out_, c3 + mix(c2, vec3(1., .8, .5), .5) * step(.62, h21(floor(vec2(q.x * 44., q.y * 34.)))) * .5, step(q.y, -.44 + .3 * h21(vec2(b, 3.))));
  float bars = min(abs(w.x), abs(w.y));
  c = mix(c, out_, on(box) * smoothstep(.012, .018, bars));
  for (int i = 0; i < 2; i++) {
    float s = float(i) * 2. - 1.;
    float x = w.x * s - size.x + .02, hang = .15 + .035 * sin(p.y * 4. + t * .7 + s);
    float cur = on(abs(x - .06) - hang * (.62 + .3 * smoothstep(.5, -.9, w.y))) * step(-.94, w.y) * step(w.y, size.y + .12);
    c = mix(c, mix(c1, c3, .38 + .3 * sin(x * 72. + sin(p.y * 3. + t * .6))) * .85, cur);
  }
  if (p.y < floor_) {
    float z = .5 / (floor_ - p.y + .28);
    c = mix(c3, c0, .35) * (.75 + .2 * step(.06, fract(p.x * z * 2.2)));
    vec2 f = vec2(p.x + side * (floor_ - p.y) * .55 - side * min(.62, aspect * .42), (floor_ - p.y - .16) * 2.6);
    vec2 g = abs(f) - vec2(.4 + .2 * (floor_ - p.y), .33);
    float lit = smoothstep(.05, -.05, max(g.x, g.y)) * smoothstep(.015, .035, min(abs(f.x), abs(f.y)));
    c += c2 * lit * .36 * lamp;
  }
  c = mix(c, mix(c3, c1, .25), on(abs(p.y - floor_) - .02));
  c += c2 * motes(p, .012, .4, vec2(.03, .02)) * exp(-length(w) * 1.2) * .8;
  o = vec4(finish(c, .6), 1.);
}`,
  stage: `
void main() {
  vec2 p = P(.1);
  vec3 c = mix(c0, c3, smoothstep(-.2, 1., abs(p.y - .1)));
  float bn = 26., id = floor(p.x * bn / 2.), lev = .12 + .5 * loud * (.35 + .65 * noise(vec2(id * .9, t * 2.2))) * exp(-pow(p.x / aspect, 2.) * 1.4);
  float seg = step(.22, fract(p.x * bn / 2.)) * step(.3, fract(p.y * 13.)) * step(abs(p.y + .02), lev);
  c = mix(c, mix(c1, c2, abs(p.y + .02) / .5), seg * .5);
  float haze = .55 + .6 * fbm(p * 1.8 + vec2(t * .08, seed));
  for (int i = 0; i < 7; i++) {
    float f = float(i) - 3.;
    vec2 q = p - vec2(f * aspect * .3, 1.12);
    float a = sin(t * .55 + float(i) * 1.7 + seed) * .5 - f * .1;
    vec2 d = vec2(sin(a), -cos(a));
    float along = dot(q, d), off = abs(q.x * d.y - q.y * d.x);
    float beam = smoothstep(.035 + along * .13, 0., off) * smoothstep(0., .1, along) * exp(-along * .75);
    c += mix(c2, c1, mod(float(i), 2.)) * beam * haze * (.62 + .28 * beat);
    c += vec3(1.) * exp(-length(q) * 24.) * .8;
  }
  for (int r = 0; r < 3; r++) {
    float k = float(r) / 2.;
    vec2 q = P(.5 + .25 * k);
    float n = 6.6 - 2. * k, i = floor(q.x * n + place(float(r))), rnd = h21(vec2(i, float(r) + 3.));
    float f = (fract(q.x * n + place(float(r))) - .5) / n;
    float top = -.6 - .16 * k + .09 * rnd + .035 * beat * step(.35, rnd) + .02 * sin(t * 3. + rnd * 20.);
    float head = length(vec2(f, (q.y - top) * .86)) - .043;
    vec2 b = abs(vec2(f, q.y - top + .62)) - vec2(.028, .5);
    float body = length(max(b, 0.)) - .05;
    float up = q.y - top, sway = sin(t * 2.6 + rnd * 9.) * .16;
    float reach = clamp(up + .08, 0., .3);
    float arms = rnd > .55 ? max(abs(abs(f - sway * reach) - .064 - reach * .06) - .0125, up - .24) + step(up, -.1) : 1.;
    vec3 l = mix(mix(c0, c1, .3), c3 * .5, .3 + .7 * k);
    l += mix(c1, c2, .5) * smoothstep(-.03, .05, up) * .22 * (1. - k);
    c = mix(c, l, max(on(head), max(on(body), smoothstep(.004, -.004, arms))));
  }
  o = vec4(finish(c, .4), 1.);
}`,
  heaven: `
void main() {
  vec2 p = P(.05);
  vec3 c = mix(c1, c0, smoothstep(-.8, 1., length(p - vec2(0., .75)) - .15));
  vec2 q = p - vec2(0., 1.15);
  float a = atan(q.x, -q.y), d = length(q);
  float ray = noise(vec2(a * 9. + t * .06, seed)) * .6 + noise(vec2(a * 23. - t * .09, 4.)) * .4;
  c += c2 * smoothstep(.36, .85, ray) * exp(-d * .62) * .85 * lamp;
  c += mix(c2, vec3(1.), .5) * exp(-d * 1.9) * .75;
  c = puffs(c, -.38, -1.1, .05, 4);
  c += mix(c2, vec3(1.), .5) * motes(p, .018, .5, vec2(.03, .22)) * .9;
  o = vec4(finish(c, .3), 1.);
}`,
  underwater: `
void main() {
  vec2 p = P(.05);
  vec3 c = mix(c3, mix(c0, c1, smoothstep(-.1, 1.1, p.y)), smoothstep(-1.15, .3, p.y));
  float a = p.x * .85 + (1.2 - p.y) * .22 * sin(seed);
  float ray = noise(vec2(a * 4. + t * .13, seed)) * .6 + noise(vec2(a * 9. - t * .17, 7.)) * .4;
  c += c2 * smoothstep(.45, .85, ray) * smoothstep(-1., 1.2, p.y) * .5;
  vec2 w = p * vec2(5., 9.) + vec2(t * .3, 0.);
  c += c2 * pow(1. - abs(noise(w + noise(w * 1.7 + t * .4) * 1.4) * 2. - 1.), 7.) * smoothstep(.45, 1.05, p.y) * .6;
  c = hills(c, -.62, -1.02, .38, .8, 2);
  for (int i = 0; i < 9; i++) {
    float r = place(float(i) + 3.), k = .45 + .5 * fract(r * 7.);
    vec2 q = P(k) - vec2((float(i) / 8. - .5) * 2.3 * aspect + (r - .5) * .3, -1.05);
    float tall = .45 + .65 * r, y = q.y / tall;
    float x = q.x - sin(q.y * 4.5 - t * .9 + r * 9.) * .075 * y;
    float leaf = abs(x) - .062 * (1. - y) * (1. + .45 * sin(q.y * 21. + r * 5. + 1.5 * sign(x)));
    c = mix(c, mix(c3 * .7, c0, .32 * y), smoothstep(.006, -.006, leaf) * step(0., y) * step(y, 1.));
  }
  for (int k = 0; k < 3; k++) {
    float z = 2.6 + 1.7 * float(k);
    vec2 g = P(.6) * z + vec2(.12 * sin(t + p.y * 5.), -t * (.42 + .1 * float(k))) + float(k) * 4.3;
    vec2 id = floor(g), f = fract(g) - .5;
    float n = h21(id + seed), rad = .07 + .12 * h21(id + 6.);
    float dd = length(f - (vec2(n, h21(id + 1.)) - .5) * .5);
    c += mix(c2, vec3(1.), .5) * step(.72, n) * (smoothstep(.035, 0., abs(dd - rad)) * .5 + smoothstep(rad * .4, 0., length(f - (vec2(n, h21(id + 1.)) - .5) * .5 - vec2(-rad, rad) * .4)) * .8);
  }
  o = vec4(finish(c, .5), 1.);
}`,
  desert: `
void main() {
  vec2 p = P(.05);
  float shim = sin(p.y * 60. + t * 3.) * .0035 * smoothstep(.2, -.2, p.y);
  p.x += shim;
  vec3 c = mix(c1, c0, smoothstep(-.3, 1., p.y));
  c += stars(p, .1) * smoothstep(.4, .95, p.y);
  c = orb(c, p - vec2(sunx, .2), .34, 0.);
  for (int i = 0; i < 4; i++) {
    float k = float(i) / 3.;
    vec2 q = P(.14 + .82 * k);
    float x = q.x * (.75 - .2 * k) + float(i) * 3.7 + seed;
    float y = -.14 - .62 * k + (noise(vec2(x, float(i))) - .5) * .56;
    float crest = noise(vec2(x + .012, float(i))) - noise(vec2(x - .012, float(i)));
    float d = q.y - y;
    float dark = smoothstep(-.004, .004, crest + (fbm(vec2(x * 2., q.y * 2.)) - .47) * .02 + d * .024);
    vec3 l = mix(mix(c1, c2, .35), mix(c1, c3, .55), k * .55);
    l = mix(l, mix(c3, c1, .3 * (1. - k)), dark * .75);
    l *= 1. + .05 * sin((q.y * 60. + sin(q.x * 9.) * 3.) * (1.2 - .4 * k)) * k;
    c = mix(c, l, on(d));
  }
  c += c2 * motes(p, .01, .4, vec2(.7, .05)) * .35;
  o = vec4(finish(c, .34), 1.);
}`,
};
export const placeSource = (p: Place) => HEAD + BODY[p];

/** Lightness, colour strength, the place's own hue, and how strongly it insists on it, for sky, horizon, light and foreground. */
type Tone = readonly [number, number, number, number];
const TONES: Record<Place, readonly [Tone, Tone, Tone, Tone]> = {
  night: [[0.15, 0.08, 275, 0.5], [0.4, 0.14, 300, 0.35], [0.93, 0.06, 90, 0.8], [0.09, 0.04, 280, 0.5]],
  sea: [[0.34, 0.11, 262, 0.6], [0.76, 0.14, 45, 0.65], [0.94, 0.1, 82, 0.8], [0.2, 0.08, 248, 0.7]],
  road: [[0.2, 0.12, 295, 0.5], [0.64, 0.2, 10, 0.5], [0.88, 0.15, 75, 0.7], [0.12, 0.06, 295, 0.5]],
  city: [[0.13, 0.08, 275, 0.4], [0.42, 0.15, 325, 0.3], [0.86, 0.13, 70, 0.35], [0.08, 0.04, 275, 0.5]],
  field: [[0.68, 0.12, 240, 0.8], [0.93, 0.07, 80, 0.75], [0.95, 0.12, 95, 0.85], [0.52, 0.14, 138, 0.8]],
  forest: [[0.14, 0.05, 175, 0.6], [0.46, 0.1, 160, 0.6], [0.92, 0.12, 105, 0.75], [0.09, 0.04, 175, 0.6]],
  sky: [[0.5, 0.14, 262, 0.6], [0.8, 0.12, 30, 0.55], [0.96, 0.06, 75, 0.7], [0.42, 0.12, 300, 0.4]],
  space: [[0.08, 0.05, 280, 0.4], [0.32, 0.17, 310, 0.25], [0.84, 0.13, 60, 0.3], [0.05, 0.03, 280, 0.5]],
  fire: [[0.17, 0.09, 25, 0.8], [0.56, 0.22, 33, 0.85], [0.85, 0.18, 75, 0.9], [0.07, 0.03, 20, 0.8]],
  storm: [[0.27, 0.05, 260, 0.6], [0.5, 0.07, 240, 0.5], [0.9, 0.07, 280, 0.6], [0.1, 0.03, 260, 0.6]],
  snow: [[0.34, 0.1, 262, 0.7], [0.72, 0.08, 285, 0.5], [0.93, 0.04, 245, 0.7], [0.2, 0.06, 230, 0.7]],
  room: [[0.24, 0.07, 280, 0.35], [0.42, 0.11, 290, 0.3], [0.88, 0.1, 75, 0.6], [0.1, 0.03, 280, 0.4]],
  stage: [[0.15, 0.1, 300, 0.2], [0.55, 0.23, 330, 0.15], [0.82, 0.16, 200, 0.2], [0.05, 0.03, 290, 0.3]],
  heaven: [[0.45, 0.13, 270, 0.4], [0.82, 0.11, 60, 0.6], [0.96, 0.09, 88, 0.85], [0.5, 0.13, 330, 0.4]],
  underwater: [[0.36, 0.12, 225, 0.7], [0.66, 0.13, 200, 0.7], [0.92, 0.1, 190, 0.7], [0.1, 0.05, 245, 0.7]],
  desert: [[0.4, 0.13, 330, 0.5], [0.76, 0.15, 50, 0.7], [0.94, 0.12, 85, 0.85], [0.27, 0.11, 25, 0.7]],
};
/** Places bright enough that white words need help. */
export const BRIGHT: ReadonlySet<Place> = new Set(["field", "sky", "snow", "heaven", "desert"]);

/** A place in this song's colours: its own light, leaning towards the album cover. */
export function lightOf(place: Place, pal: Palette): [RGBA, RGBA, RGBA, RGBA] {
  return TONES[place].map(([l, c, h, k], i) => lch(l, c * (0.55 + 0.45 * pal.vivid), toward(i === 2 ? pal.h2 : pal.h1, h, k))) as [RGBA, RGBA, RGBA, RGBA];
}
