/** Everything story mode can put into a place. Drawn, not icons: dark shapes edged by the scene's own light. */
export const PROP_VS = `#version 300 es
layout(location=0) in vec2 corner;
uniform mat4 view, at; uniform vec4 box; uniform float dist, aspect;
out vec2 v;
void main() {
  v = box.xy + corner * box.zw;
  vec4 q = view * at * vec4(v, 0., 1.);
  gl_Position = vec4(q.x / aspect, q.y, 0., (dist - q.z) / dist);
}`;

const HEAD = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform float t, age, beat, loud, aspect, seed, mode, alpha, gone, calm;
uniform vec2 lit;
uniform vec3 c0, c1, c2, c3, sil;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float h1(float i) { return h21(vec2(i * 1.37 + seed, i * 3.1 + 2.)); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
float on(float d) { return clamp(.5 - d / max(fwidth(d), 1e-5), 0., 1.); }
float seg(vec2 p, vec2 a, vec2 b, float r1, float r2) { vec2 q = p - a, d = b - a; float h = clamp(dot(q, d) / max(dot(d, d), 1e-5), 0., 1.); return length(q - d * h) - mix(r1, r2, h); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float rbox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
vec2 way(float a) { return vec2(sin(a), -cos(a)); }
vec4 over(vec4 under, vec4 top) { return top + under * (1. - top.a); }
vec4 flat_(vec3 c, float a) { return vec4(c * a, a); }
vec4 light(vec3 c, float k) { return vec4(c * k, 0.); }
/** A dark shape with light catching the edge that faces it. */
vec4 ink(float d, float width, vec3 base) {
  vec2 n = vec2(dFdx(d), dFdy(d)); n /= max(length(n), 1e-6);
  float rim = smoothstep(-width, 0., d) * pow(clamp(dot(n, lit) * .75 + .25, 0., 1.), 2.);
  return flat_(base + mix(c2, vec3(1.), .15) * rim * .95, on(d));
}
vec3 shade() { return mix(c3 * .5, c0 * .7, .3); }
`;
const TAIL = `
void main() {
  vec4 c = prop(v) * alpha;
  if (gone > 0.) {
    float k = noise(v * 7. + seed) * .65 + noise(v * 19. + vec2(0., -t * .4)) * .35;
    float g = gone * 1.25 - .1;
    float edge = exp(-abs(k - g) * 26.) * c.a;
    c *= smoothstep(g - .03, g + .03, k);
    c.rgb += c2 * edge * .9;
  }
  o = c;
}`;

const PEOPLE = `
vec2 head_, handL, handR;
/** Angles are from straight down; positive leans towards the right. */
float body(vec2 p, vec2 hip, float lean, float nod, vec4 a, vec4 l) {
  vec2 up = vec2(sin(lean), cos(lean)), neck = hip + up * .335, sh = hip + up * .285;
  head_ = neck + vec2(sin(lean + nod), cos(lean + nod)) * .092;
  float d = smin(seg(p, hip, sh, .056, .066), seg(p, sh + vec2(up.y, -up.x) * .042, sh - vec2(up.y, -up.x) * .042, .034, .034), .05);
  d = smin(d, seg(p, sh, neck + (head_ - neck) * .4, .03, .026), .03);
  d = smin(d, length((p - head_) * vec2(1.1, .92)) - .054, .012);
  vec2 s1 = sh - vec2(up.y, -up.x) * .05, s2 = sh + vec2(up.y, -up.x) * .05;
  vec2 e1 = s1 + way(a.x) * .165, e2 = s2 + way(a.z) * .165;
  handL = e1 + way(a.y) * .165; handR = e2 + way(a.w) * .165;
  d = smin(d, min(seg(p, s1, e1, .031, .025), seg(p, e1, handL, .025, .016)), .018);
  d = smin(d, min(seg(p, s2, e2, .031, .025), seg(p, e2, handR, .025, .016)), .018);
  vec2 h1_ = hip + vec2(-.022, 0.), h2 = hip + vec2(.022, 0.);
  vec2 k1 = h1_ + way(l.x) * .245, k2 = h2 + way(l.z) * .245, f1 = k1 + way(l.y) * .235, f2 = k2 + way(l.w) * .235;
  d = smin(d, min(seg(p, h1_, k1, .045, .034), seg(p, k1, f1, .033, .02)), .022);
  d = smin(d, min(seg(p, h2, k2, .045, .034), seg(p, k2, f2, .033, .02)), .022);
  d = min(d, min(seg(p, f1, f1 + way(l.y + 1.45) * .045, .021, .014), seg(p, f2, f2 + way(l.w + 1.45) * .045, .021, .014)));
  return d;
}
float hair(vec2 p, vec2 h, float blow) { return smin(length((p - h - vec2(-.008, .012)) * vec2(1., .95)) - .061, seg(p, h + vec2(-.03, 0.), h + vec2(-.05 - blow * .06, -.13 + blow * .05), .042, .014), .04); }
float skirt(vec2 p, vec2 hip, float blow) { return seg(p, hip + vec2(0., .1), hip + vec2(-blow * .05, -.17), .052, .125) + .012 * sin(p.x * 60. + t * 2.) * step(p.y, hip.y - .1); }
float coat(vec2 p, vec2 hip, float blow) { return max(seg(p, hip + vec2(0., .2), hip + vec2(-blow * .04, -.13), .07, .098), hip.y - .16 - p.y - .02 * sin(p.x * 34. + t * 3.) * blow); }
vec4 legs(float ph, float wide_, float bend) { float s = sin(ph), c = cos(ph); return vec4(wide_ * s, wide_ * s - bend * max(0., c), -wide_ * s, -wide_ * s - bend * max(0., -c)); }
vec4 prop(vec2 p) {
  float w = .6 + .4 * sin(t * 1.7 + seed) + .2 * sin(t * 4.1);
  float d, m = mode;
  vec4 extra = vec4(0.);
  vec3 base = shade();
  if (m < .5) {
    d = body(p, vec2(0., .5), .0, -.16, vec4(-.14, -.03, .16, .1), vec4(-.08, -.05, .09, .05));
    d = smin(d, coat(p, vec2(0., .5), w), .02);
  } else if (m < 1.5) {
    float ph = t * 5.2;
    d = body(p - vec2(0., .012 * abs(sin(ph))), vec2(0., .485), .06, .05, vec4(-.38 * sin(ph), -.38 * sin(ph) + .2, .38 * sin(ph), .38 * sin(ph) + .3), legs(ph, .46, .6));
    d = smin(d, coat(p, vec2(-.01, .485), w), .03);
  } else if (m < 2.5) {
    float ph = t * 10.;
    d = body(p - vec2(0., .035 * abs(cos(ph))), vec2(0., .47), .24, -.06, vec4(-.95 * sin(ph), -.95 * sin(ph) + 1.45, .95 * sin(ph), .95 * sin(ph) + 1.45), legs(ph, .92, 1.35));
  } else if (m < 3.5) {
    vec2 q = rot(sin(t * .8) * .025) * p;
    vec2 a = q - vec2(-.105, 0.), b = (q - vec2(.1, 0.)) * vec2(-1., 1.) / .94;
    d = body(a, vec2(0., .5), .06, .16, vec4(.75, 1.25, .55, 1.1), vec4(-.06, -.04, .1, .05));
    float e = body(b, vec2(0., .5), .05, -.02, vec4(.95, 1.9, 1.15, 2.35), vec4(-.05, -.05, .12, -.12));
    e = min(e, min(hair(b, head_, w), skirt(b, vec2(0., .5), w)));
    d = min(d, e * .94);
  } else if (m < 4.5) {
    float far = .19 + .27 * (1. - exp(-age * .4)), ph = t * 4.2;
    vec2 a = (p - vec2(-far, 0.)) * vec2(-1., 1.), b = (p - vec2(far, 0.)) / .94;
    d = body(a, vec2(0., .485), .07, .34, vec4(-.25 * sin(ph), -.25 * sin(ph) + .1, .25 * sin(ph), .25 * sin(ph) + .15), legs(ph, .36, .5));
    d = smin(d, coat(a, vec2(-.01, .485), w), .03);
    float e = body(b, vec2(0., .485), .06, .3, vec4(-.3 * sin(ph + 1.), -.3 * sin(ph + 1.) + .15, .3 * sin(ph + 1.), .3 * sin(ph + 1.) + .2), legs(ph + 1., .34, .5));
    d = min(d, min(e, min(hair(b, head_, w), skirt(b, vec2(0., .485), w))) * .94);
  } else if (m < 5.5) {
    float at_ = t * 1.9 + seed, k = floor(at_), s = smoothstep(0., .55, fract(at_));
    vec4 A[4] = vec4[4](vec4(-2.4, -2.9, .9, 2.1), vec4(-.9, -2., 2.5, 2.9), vec4(-1.7, -1.1, 1.5, 2.2), vec4(-2.7, -3.2, 2.6, 3.1));
    vec4 L[4] = vec4[4](vec4(-.38, -.1, .3, -.15), vec4(-.12, -.2, .6, .05), vec4(-.55, -.2, .5, .1), vec4(-.05, -.1, .5, -.75));
    int i = int(mod(k, 4.)), j = int(mod(k + 1., 4.));
    float hop = .03 * beat;
    d = body(p, vec2(.03 * sin(at_ * 3.14), .475 + hop), mix(-.1, .12, .5 + .5 * sin(at_ * 3.14)), .12 * sin(at_ * 3.14), mix(A[i], A[j], s), mix(L[i], L[j], s));
    d = min(d, min(hair(p, head_, 1.4 * sin(at_ * 3.14)), skirt(p, vec2(.03 * sin(at_ * 3.14), .475 + hop), 2. * sin(at_ * 3.14 + .5))));
  } else if (m < 6.5) {
    vec2 q = rot(-1.75 - .22 * sin(age * .9)) * (p - vec2(0., .5)) + vec2(0., .5);
    float f = .16 * sin(t * 4.);
    d = body(q, vec2(0., .5), -.18, -.3, vec4(1.35 + f, 1.7 + f, 1.75 - f, 2.05 - f), vec4(.55 + f, .85, .9 - f, 1.3));
    d = min(d, hair(q, head_, -1.2));
    d = smin(d, seg(q, vec2(0., .62), vec2(.16, .5 + f * .2), .06, .03), .05);
  } else if (m < 7.5) {
    float up = smoothstep(.2, 1., .5 + .5 * sin(t * .9));
    d = body(p, vec2(-.03, .5), .05, -.05, vec4(mix(-.5, -2.5, up), mix(.6, -2.9, up), 1.0, 2.35), vec4(-.18, -.1, .16, .04));
    d = smin(d, coat(p, vec2(-.03, .5), .3), .03);
    float mic = min(seg(p, vec2(.17, 0.), vec2(.17, .8), .007, .006), seg(p, vec2(.17, .8), vec2(.085, .87), .008, .008));
    mic = min(mic, min(length(p - vec2(.08, .875)) - .021, seg(p, vec2(.09, .005), vec2(.25, .005), .009, .009)));
    d = min(d, mic);
  } else if (m < 8.5) {
    float cape = seg(p, vec2(-.01, .77), vec2(-.1 - .05 * w, .08), .065, .19) + .014 * sin(p.x * 40. - p.y * 9. + t * 2.);
    d = body(p, vec2(0., .5), -.03, -.08, vec4(-.5, -.12, .55, .2), vec4(-.12, -.05, .13, .05));
    vec2 c = p - head_ - vec2(-.003, .034);
    float zig = .03 + .03 * abs(fract(c.x * 17. + .5) * 2. - 1.);
    float crown = max(abs(c.x) - .052 - c.y * .25, max(-c.y, c.y - zig));
    d = min(d, cape);
    extra = flat_(mix(vec3(.95, .68, .2), vec3(1., .93, .6), smoothstep(0., .05, c.y)), on(crown)) + light(vec3(1., .8, .35), exp(-length(c) * 13.) * .4);
  } else if (m < 9.5) {
    float f = .07 * sin(t * 1.4);
    d = body(p, vec2(0., .5), -.05, -.3, vec4(-1.95 - f, -2.15 - f, 1.95 + f, 2.15 + f), vec4(-.12, -.06, .13, .05));
    d = smin(d, coat(p, vec2(0., .5), w * 1.6), .03);
    d = min(d, seg(p, vec2(-.02, .79), vec2(-.24 - .05 * w, .74 + .04 * sin(t * 3.)), .022, .012));
  } else if (m < 10.5) {
    d = body(p, vec2(-.07, .06), .3 + .02 * sin(t * 1.3), .62, vec4(.3, 1.05, .42, 1.15), vec4(2.3, .06, 2.18, .16));
    d = min(d, hair(p, head_, .2 * w));
  } else if (m < 11.5) {
    d = body(p, vec2(0., .5), .02, .14, vec4(-.12, -.02, .55, 2.75), vec4(-.07, -.05, .08, .05));
    d = smin(d, coat(p, vec2(0., .5), w), .02);
    vec2 top = vec2(.07, 1.02), q = p - top;
    float dome = max(length(q * vec2(1., 1.12)) - .34, -q.y - .02 + .035 * abs(sin(q.x * 18.5)));
    d = min(d, min(seg(p, handR - vec2(0., .06), top + vec2(0., .34), .007, .006), dome));
  } else if (m < 12.5) {
    float s = .02 * sin(p.y * 9. + t * 1.6);
    d = body(p + vec2(s, 0.), vec2(0., .5), .0, .1, vec4(-.2, -.1, .2, .12), vec4(-.05, -.04, .06, .04));
    d = smin(min(d, hair(p + vec2(s, 0.), head_, w)), skirt(p + vec2(s, 0.), vec2(0., .45), w), .05);
    float veil = smoothstep(-.02, .55, p.y) * (.5 + .5 * noise(p * 6. - vec2(0., t * .7)));
    float edge = smoothstep(-.05, 0., d);
    return light(mix(c2, vec3(.8, .9, 1.), .5), on(d) * veil * (.3 + .7 * edge) + exp(-max(d, 0.) * 16.) * .22 * smoothstep(0., .5, p.y));
  } else if (m < 13.5) {
    d = body(p, vec2(0., .5), .02, -.05, vec4(-.14, -.05, 2.35, 2.8 + .4 * sin(t * 7.)), vec4(-.09, -.05, .1, .05));
    d = smin(d, coat(p, vec2(0., .5), w), .02);
  } else if (m < 14.5) {
    d = body(p, vec2(-.02, .27), .07, .3, vec4(.55, 2.35, .7, 2.4), vec4(.12, -1.5, .2, -1.45));
    d = smin(d, coat(p, vec2(-.02, .3), .2), .03);
  } else if (m > 15.5) {
    if (m < 16.5) {
      // A long scarf in the wind.
      d = body(p, vec2(0., .5), -.02, -.12, vec4(-.3, -.1, .75, 1.7), vec4(-.05, -.04, .07, .04));
      d = min(d, min(hair(p, head_, w), skirt(p, vec2(0., .47), w)));
      vec2 q = p - vec2(-.02, .8);
      float u = clamp(-q.x / .62, 0., 1.), y = q.y - .16 * u + .055 * sin(u * 9. - t * 3.6) * u + .1 * u * u;
      float cloth = max(abs(y) - .045 - .05 * u, max(q.x - .05, -q.x - .62 - .03 * sin(q.y * 40. + t * 5.)));
      extra = ink(cloth, .03, mix(mix(c1, c2, .3), base, .3)) * (.92 - .25 * u);
    } else if (m < 17.5) {
      float at_ = t * 2.05, k = floor(at_), s = smoothstep(0., .6, fract(at_)), side = mod(k, 2.) < 1. ? 1. : -1.;
      float a = mix(-side, side, s), up = abs(sin(at_ * 3.14159));
      d = body(p - vec2(0., .05 * up), vec2(.02 * a, .47), .07 * a, -.05, vec4(-2.45 + .3 * a, -2.95 - .25 * a, 2.45 + .3 * a, 2.95 - .25 * a), vec4(-.2 - .3 * max(0., -a), -.1 + .55 * max(0., -a), .2 + .3 * max(0., a), .1 - .55 * max(0., a)));
      d = smin(d, seg(p - vec2(0., .05 * up), vec2(.02 * a, .62), vec2(0., .33), .07, .125), .03);
      vec2 h = p - vec2(0., .05 * up) - head_ - vec2(0., .035);
      d = min(d, max(length(h * vec2(.95, 1.25)) - .064, -h.y - .015));
      d = min(d, seg(h, vec2(.02, .05), vec2(.055, .1), .018, .004));
    } else if (m < 18.5) {
      float beat_ = sin(t * 9.) * .16;
      d = body(p, vec2(-.02, .49), .1 + .03 * sin(t * 2.2), .22 + .12 * abs(sin(t * 4.5)), vec4(.35, 1.55 + beat_, 1.05, 1.9), vec4(-.3, -.12, .28, .03));
      vec2 q = rot(-.52) * (p - vec2(.07, .56));
      float g = min(length((q - vec2(-.06, 0.)) * vec2(.9, 1.)) - .088, length((q - vec2(.045, 0.)) * vec2(1., 1.05)) - .066);
      g = min(g, min(seg(q, vec2(.08, 0.), vec2(.42, .0), .013, .011), rbox(q - vec2(.45, 0.), vec2(.035, .022), .008)));
      extra = ink(g, .018, mix(base, c1, .22));
      d = min(d, seg(p, vec2(-.05, .5), vec2(.03, .8), .007, .007));
    } else if (m < 19.5) {
      float n = .06 * beat;
      d = body(p - vec2(0., .12 - n * .4), vec2(0., .5), .02, .18 + n * 2., vec4(-.5, .35, mix(.55, 2.7, smoothstep(.3, .8, sin(t * .7))), mix(-.25, 2.95, smoothstep(.3, .8, sin(t * .7)))), vec4(-.08, 0., .08, 0.));
      vec2 h = p - vec2(0., .12 - n * .4) - head_;
      d = min(d, max(abs(length(h) - .066) - .011, -h.y - .01)); d = min(d, min(length(h - vec2(-.066, -.005)), length(h - vec2(.066, -.005))) - .025);
      float desk = rbox(p - vec2(0., .28), vec2(.52, .29), .012);
      extra = ink(desk, .02, mix(base * 1.2, c1, .14));
      for (float k = -1.; k < 2.; k += 2.) { vec2 q = (p - vec2(k * .3, .59)) * vec2(1., 3.2); extra = over(extra, ink(length(q) - .13, .02, base * .7)); extra += light(mix(c2, vec3(1.), .4), smoothstep(.012, .0, abs(length(q) - .1)) * step(.0, sin(atan(q.y, q.x) + t * 4. * k)) * .8); }
      vec2 eq = vec2(p.x * 15., p.y * 13.); float col = floor(eq.x), lev = .5 + 3.2 * noise(vec2(col * .7, t * 5.)) * (.4 + .6 * loud);
      extra += light(mix(c1, c2, clamp((p.y - .05) * 3., 0., 1.)), step(abs(p.x), .44) * step(.22, fract(eq.x)) * step(.3, fract(eq.y)) * step(.05, p.y) * step(p.y - .05, lev * .08) * .95);
    } else if (m < 20.5) {
      float g = sin(t * 4.1) * .28, k = sin(t * 2.05) * .2;
      d = body(p - vec2(0., .012 * abs(sin(t * 4.1))), vec2(.02 * sin(t * 2.05), .48), .08 + .05 * sin(t * 2.05), .12, vec4(-.75 + g, -1.5 - g * 1.4, .75, 2.5 + .08 * sin(t * 4.)), vec4(-.24, -.05 - .08 * k, .26, .1 + .08 * k));
      d = smin(d, seg(p, vec2(0., .74), vec2(0., .44), .088, .098), .03);
      d = min(d, smin(length((p - head_ - vec2(-.012, .004)) * vec2(1., .92)) - .066, seg(p, head_ + vec2(-.04, -.03), vec2(-.045, .76), .05, .06), .04));
      vec2 q = p - handR;
      d = min(d, min(seg(q, vec2(0.), vec2(-.03, .06), .011, .012), length(q - vec2(-.035, .072)) - .02));
      extra = light(vec3(1., .85, .45), smoothstep(.008, .002, abs(length((p - vec2(.0, .655)) * vec2(1.3, 1.)) - .055) - .002) * step(p.y, .67) * .9);
    } else if (m < 21.5) {
      vec2 q = rot(sin(t * .7) * .03) * p;
      vec2 a = q - vec2(-.058, 0.), b = (q - vec2(.06, 0.)) * vec2(-1., 1.) / .93;
      d = body(a, vec2(0., .5), .07, .3, vec4(.85, 1.55, .6, 1.5), vec4(-.05, -.03, .06, .03));
      float e = body(b, vec2(0., .5), .1, .16, vec4(1.2, 2.35, 1.5, 2.5), vec4(-.04, -.03, .1, -.25));
      e = min(e, min(hair(b, head_, w * .7), skirt(b, vec2(0., .5), w)));
      d = smin(d, e * .93, .025);
    } else if (m < 22.5) {
      float ph = t * 4.;
      vec2 a = p - vec2(-.095, .008 * abs(sin(ph))), b = (p - vec2(.085, .008 * abs(cos(ph)))) / .93;
      d = body(a, vec2(0., .485), .03, .08, vec4(-.2 * sin(ph), -.1, .55, 2.8), legs(ph, .3, .45));
      d = smin(d, coat(a, vec2(-.01, .485), w), .03);
      vec2 grip = handR + vec2(-.095, 0.);
      float e = body(b, vec2(0., .485), .0, -.1, vec4(-.6, .4, .2 * sin(ph), .3), legs(ph + .6, .28, .45));
      d = min(d, min(e, min(hair(b, head_, w), skirt(b, vec2(0., .485), w))) * .93);
      vec2 top = vec2(.02, 1.03), z = p - top;
      float dome = max(length(z * vec2(1., 1.2)) - .43, -z.y - .02 + .035 * abs(sin(z.x * 14.6)));
      d = min(d, min(seg(p, grip - vec2(0., .06), top + vec2(0., .37), .007, .006), dome));
    } else if (m < 23.5) {
      // On a swing: the ropes run up out of sight.
      float a = .42 * sin(t * 1.5); vec2 pivot = vec2(0., 2.1), q = rot(-a) * (p - pivot) + pivot;
      float kick = .5 + .5 * cos(t * 1.5);
      d = body(q, vec2(-.03, .42), -.12 + .3 * (kick - .5), -.12, vec4(.75, 2.75, .85, 2.8), vec4(1.35, mix(-.35, 1.1, kick), 1.45, mix(-.2, 1.2, kick)));
      d = min(d, min(hair(q, head_, 2.4 * cos(t * 1.5)), seg(q, vec2(-.06, .5), vec2(-.12 - .12 * cos(t * 1.5), .28), .05, .09)));
      d = min(d, rbox(q - vec2(.02, .375), vec2(.16, .012), .005));
      d = min(d, min(abs(q.x - .165) - .0065, abs(q.x + .125) - .0065) + step(q.y, .37) * 9.);
    } else {
      float nod = .1 + .08 * sin(t * 4.);
      d = body(p, vec2(-.05, .1), -.16, .2 + nod, vec4(-.5, -.15, .6, 1.25), vec4(1.75, .35, 1.5, -.1));
      vec2 h = p - head_;
      extra = ink(min(max(abs(length(h * vec2(1.05, .95)) - .07) - .009, -h.y), min(length(h - vec2(.012, -.004)) - .032, 9.)), .012, mix(c1, c2, .4));
      for (float k = 0.; k < 3.; k++) { float u = fract(t * .5 + k / 3.); extra += light(c2, smoothstep(.006, .0, abs(length(h) - .1 - u * .2)) * (1. - u) * .45 * step(.0, h.y + .06)); }
    }
  } else {
    float f = .22 * sin(t * 1.1 + seed);
    vec2 q = rot(.5 + .14 * sin(t * .5)) * (p - vec2(0., .5)) + vec2(0., .5);
    d = body(q, vec2(0., .5), -.12, -.32, vec4(-1.3 - f, -1.75 - f, 1.25 + f, 1.8 + f), vec4(-.32 + f, -.65, .3 - f, -.2));
    d = min(d, hair(q, head_, -1.3 + f));
  }
  return over(ink(d, .021, base), extra);
}`;

/** Things that come down slowly, turning as they go: notes, petals, leaves, feathers, flecks of gold. */
const FALL = `
vec4 one(vec2 q, float r, float turn, float m) {
  float face = cos(turn), s = max(abs(face), .08);
  q.y /= s;
  float lightness = .86 + .2 * abs(face);
  if (m < .5) {
    float d = rbox(q, vec2(.105, .048), .006), i = abs(rbox(q, vec2(.092, .036), .004)) - .0022;
    float seal = abs(length(q) - .02) - .003;
    vec3 c = mix(vec3(.36, .56, .36), vec3(.76, .88, .66), .5 + .4 * r) * mix(vec3(1.), c2, .3) * lightness;
    c = mix(c, vec3(.16, .32, .2) * lightness, max(on(i), on(seal)) * .8);
    return flat_(c, on(d));
  } else if (m < 1.5) {
    float d = length(vec2(q.x * (1.25 - q.y * 5.), q.y)) - .047;
    return flat_(mix(vec3(.93, .42, .55), vec3(1., .82, .84), smoothstep(-.04, .05, q.y)) * mix(vec3(1.), c2, .3) * lightness, on(d));
  } else if (m < 2.5) {
    float d = max(length(q - vec2(.035, 0.)), length(q + vec2(.035, 0.))) - .068 + .004 * sin(q.y * 120.);
    vec3 c = mix(vec3(.8, .3, .1), vec3(.98, .72, .22), r) * mix(vec3(1.), c2, .25) * lightness;
    return flat_(mix(c, c * .6, on(abs(q.x) - .002)), on(min(d, seg(q, vec2(0., -.05), vec2(.004, -.085), .003, .002))));
  } else if (m < 3.5) {
    q = rot(.5) * q;
    float bend = q.x - q.y * q.y * 2.;
    float d = abs(bend) - .026 * sqrt(max(0., 1. - pow(q.y / .105, 2.))) * (1. + .18 * sin(q.y * 150. + abs(bend) * 260.));
    vec3 c = mix(vec3(.82, .86, .95), vec3(1.), r) * mix(vec3(1.), c2, .3) * lightness;
    return flat_(mix(c, c * .75, on(abs(bend) - .002)), on(max(d, abs(q.y) - .104)));
  }
  float d = abs(q.x) * .8 + abs(q.y) - .02 - .012 * r;
  float glint = pow(max(0., face), 12.);
  return flat_(mix(vec3(.72, .46, .12), vec3(1., .86, .48), .5 + .5 * face), on(d)) + light(vec3(1., .9, .6), glint * (exp(-length(q) * 60.) + .5 * exp(-abs(q.x) * 260. - abs(q.y) * 22.) + .5 * exp(-abs(q.y) * 260. - abs(q.x) * 22.)));
}
vec4 prop(vec2 p) {
  vec4 c = vec4(0.);
  float n = mode > 3.5 ? 34. : 20.;
  for (float i = 0.; i < n; i++) {
    float r = h1(i), z = .55 + 1.1 * h1(i + 60.) * h1(i + 61.);
    float speed = (.13 + .1 * r) * z * (mode < .5 ? 1.3 : mode > 2.5 && mode < 3.5 ? .7 : 1.);
    float u = fract(h1(i + 20.) + t * speed * .5);
    vec2 at_ = vec2((h1(i + 40.) - .5) * 2.5 * aspect + sin(t * (.7 + r) + i) * .12 * z, 1.25 - 2.5 * u);
    float live = smoothstep(0., .4, age - i * .035);
    vec2 q = rot(sin(t * (.9 + r) + i * 2.) * .8 + i) * (p - at_) / z;
    if (dot(q, q) < .03) c = over(c, one(q, r, t * (1.6 + 1.7 * r) + i * 2.3, mode) * live);
  }
  return c;
}`;

const PROPS_ = {
  people: PEOPLE,
  fall: FALL,
  /** What people stand on. The origin is at their feet. */
  ground: `
vec4 prop(vec2 p) {
  float m = mode, d;
  vec3 c = shade();
  if (m < .5) {
    float y = -.09 * p.x * p.x + (noise(vec2(p.x * 1.3 + seed, 1.)) - noise(vec2(seed, 1.))) * .16 * smoothstep(0., .5, abs(p.x));
    float b = p.x * 46. + sin(t * 1.3 + p.x * 4.) * (p.y - y) * 12., id = floor(b);
    float blade = (1. - abs(fract(b) - .5) * 2.) * .055 * (.35 + h21(vec2(id, seed)));
    d = p.y - y - blade;
  } else if (m < 1.5) {
    float x = p.x + .5 + .05 * noise(vec2(p.y * 7., seed));
    float y = (noise(vec2(p.x * 3., seed)) - .5) * .035 - pow(max(0., -x), .55) * 2.6 + min(0., -.05 * p.x);
    d = p.y - y;
    c = mix(c, c * 1.7, smoothstep(.55, .7, noise(vec2(p.x * 7. + p.y * 4., p.y * 3.))) * .4);
  } else if (m < 2.5) {
    d = p.y;
    float wall = step(.0, -p.y - .045);
    c = mix(c * 1.5, c, wall);
    float tank = min(rbox(p - vec2(.86, .42), vec2(.13, .13), .02), max(abs(p.x - .86) - (.68 - p.y) * 1.1, max(p.y - .66, .54 - p.y)));
    tank = min(tank, min(min(seg(p, vec2(.76, 0.), vec2(.78, .32), .009, .009), seg(p, vec2(.96, 0.), vec2(.94, .32), .009, .009)), seg(p, vec2(.76, .02), vec2(.95, .3), .006, .006)));
    float pole = min(seg(p, vec2(-.8, 0.), vec2(-.8, .5), .008, .005), min(seg(p, vec2(-.9, .42), vec2(-.7, .42), .005, .005), seg(p, vec2(-.87, .34), vec2(-.73, .34), .005, .005)));
    d = min(d, min(tank, pole));
  } else if (m < 3.5) {
    float y = -.08 * p.x * p.x + (noise(vec2(p.x * 1.2 + seed, 1.)) - noise(vec2(seed, 1.))) * .14 * smoothstep(0., .5, abs(p.x));
    d = p.y - y;
    vec3 s = mix(mix(c1, c0, .35), mix(c2, vec3(1.), .4), smoothstep(-.5, .02, d));
    return flat_(s + (h21(floor(p * 90.)) - .5) * .03, on(d));
  } else if (m < 4.5) {
    float y = (fbm(vec2(p.x * 1.7 + seed, .3)) - fbm(vec2(seed, .3))) * .5 * smoothstep(.1, .8, abs(p.x)) - .04 * p.x * p.x + (fbm(vec2(p.x * 7. + seed, p.y * 4. + t * .05)) - .45) * .07;
    d = p.y - y;
    return flat_(mix(mix(c1, c3, .45), mix(c2, vec3(1.), .3), smoothstep(-.42, .02, d + (fbm(p * 5. + seed) - .5) * .2)), smoothstep(.02, -.03, d));
  } else if (m > 6.5) {
    // Polished stone tiles.
    float z = .3 / max(.03, -p.y + .05), x = p.x * z * 2.;
    d = p.y;
    vec3 f = mix(mix(c3, c1, .3), c3, smoothstep(0., -.6, p.y)) * (.82 + .3 * step(0., sin(x * 3.14) * sin(z * 9.)));
    return ink(d, .012, f) + light(c2, exp(-abs(p.x) * 2.2) * exp(p.y * 2.4) * .13 * step(p.y, 0.));
  } else if (m > 5.5) {
    d = p.y;
    c *= .7;
    float x = fract(p.x * 4.) - .5;
    vec4 deck = ink(d, .02, c + mix(c1, c2, .4) * .3 * smoothstep(-.07, 0., p.y));
    return deck + light(mix(c2, vec3(1.), .5), exp(-length(vec2(x * .25, p.y + .045)) * 60.) * .9);
  } else {
    float y = -.1 * p.x * p.x + (noise(vec2(p.x + seed, 1.)) - noise(vec2(seed, 1.))) * .16;
    d = p.y - y;
    c = mix(mix(c1, c3, .72), c3 * .8, smoothstep(0., -.5, d)) * (1. + .05 * sin(p.y * 90. + sin(p.x * 9.) * 3.));
  }
  return ink(d, .012, c);
}`,
  car: `
vec4 prop(vec2 p) {
  vec4 c = vec4(0.);
  vec3 paint = mix(mix(c1, c2, .15), c3, .35), dark = shade();
  if (mode < .5) {
    float sh = exp(-pow(length((p - vec2(0., .0)) * vec2(1.6, 9.)), 2.));
    c = flat_(vec3(0.), sh * .6);
    c = over(c, flat_(dark * .5, on(min(rbox(p - vec2(-.35, .07), vec2(.075, .08), .02), rbox(p - vec2(.35, .07), vec2(.075, .08), .02)))));
    float cab = max(abs(p.x) - mix(.385, .27, smoothstep(.34, .6, p.y)), max(p.y - .6, .28 - p.y)) - .025;
    float hull = rbox(p - vec2(0., .235), vec2(.475, .135), .07);
    float d = smin(cab, hull, .06);
    vec3 b = mix(paint * .35, paint * 1.1, smoothstep(.08, .55, p.y));
    b = mix(b, mix(c2, vec3(1.), .3), smoothstep(.02, .0, abs(p.y - .375 + p.x * p.x * .06)) * .35 * step(abs(p.x), .44));
    c = over(c, ink(d, .03, b));
    float win = max(abs(p.x) - mix(.33, .235, smoothstep(.38, .57, p.y)), max(p.y - .57, .39 - p.y)) - .008;
    c = over(c, flat_(mix(c1 * .55, c0 * .8, smoothstep(.38, .58, p.y)) + c2 * .3 * smoothstep(.05, .0, abs(p.x * .6 + p.y - .5)), on(win)));
    c = over(c, flat_(dark * .55, on(rbox(p - vec2(0., .235), vec2(.45, .045), .02))));
    c = over(c, flat_(vec3(.9, .88, .8) * .55, on(rbox(p - vec2(0., .15), vec2(.09, .028), .008))));
    vec2 q = vec2(abs(p.x) - .335, p.y - .238);
    float lamp_ = rbox(q, vec2(.095, .026), .012);
    c = over(c, flat_(vec3(1., .22, .16), on(lamp_)));
    c += light(vec3(1., .12, .08), exp(-max(0., length(q * vec2(.7, 1.3)) - .03) * 9.) * .75 + exp(-abs(q.x) * 6. - max(0., .1 - p.y) * 5.) * step(p.y, .04) * .3);
    return c;
  }
  c = flat_(vec3(0.), exp(-pow(length((p - vec2(0., .02)) * vec2(1.05, 10.)), 2.)) * .6);
  float hull = rbox(p - vec2(0., .2), vec2(.8, .11), .08);
  float cab = max(max(p.y - .5, .2 - p.y), max(p.x - .4 + (p.y - .25) * .9, -p.x - .58 + (p.y - .25) * .55)) - .03;
  float d = smin(hull, cab, .1);
  vec3 b = mix(paint * .4, paint * 1.15, smoothstep(.08, .5, p.y));
  b += c2 * .22 * smoothstep(.012, 0., abs(p.y - .29 - .02 * sin(p.x * 3.)));
  c = over(c, ink(d, .03, b));
  float win = max(max(p.y - .475, .3 - p.y), max(p.x - .33 + (p.y - .25) * .9, -p.x - .5 + (p.y - .25) * .55));
  win = max(win, .018 - abs(p.x + .1));
  c = over(c, flat_(mix(c1 * .6, c0, smoothstep(.3, .5, p.y)) + c2 * .3 * smoothstep(.03, 0., abs(fract(p.x * .8 + p.y * .7 - t * .5) - .5) * .4), on(win)));
  for (float s = -1.; s < 2.; s += 2.) {
    vec2 q = p - vec2(s * .49, .11);
    float r = length(q);
    c = over(c, flat_(vec3(.03), on(r - .115)));
    float spoke = smoothstep(.25, .32, abs(fract(atan(q.y, q.x) / 1.2566 + t * 3.) - .5));
    c = over(c, flat_(mix(vec3(.2), c2 * .8, .4) * (.5 + .5 * spoke), on(r - .068)));
  }
  vec2 h = p - vec2(.78, .24);
  c = over(c, flat_(vec3(1., .96, .82), on(rbox(h, vec2(.03, .025), .012))));
  c += light(vec3(1., .92, .72), exp(-length(h) * 11.) * .9 + smoothstep(0., .02, h.x) * exp(-h.x * 1.7) * smoothstep(.05 + h.x * .22, 0., abs(h.y + h.x * .1)) * .42);
  vec2 r = p - vec2(-.8, .25);
  c = over(c, flat_(vec3(1., .2, .15), on(rbox(r, vec2(.018, .03), .008))));
  c += light(vec3(1., .12, .08), exp(-length(r) * 12.) * .7);
  return c;
}`,
  bike: `
vec2 head2;
vec4 prop(vec2 p) {
  vec4 c = flat_(vec3(0.), exp(-pow(length((p - vec2(0., .01)) * vec2(1.6, 11.)), 2.)) * .6);
  vec3 dark = shade(), paint = mix(mix(c1, c2, .15), c3, .25);
  float bump = .006 * sin(t * 21.);
  float person = 1e3;
  vec2 q = p - vec2(0., bump);
  person = seg(q, vec2(-.13, .43), vec2(-.02, .72), .068, .07);
  person = smin(person, seg(q, vec2(-.02, .72), vec2(.04, .82), .032, .03), .02);
  person = smin(person, length((q - vec2(.05, .86)) * vec2(1., .95)) - .07, .02);
  person = smin(person, seg(q, vec2(-.02, .7), vec2(.14, .56), .034, .026), .02); person = smin(person, seg(q, vec2(.14, .56), vec2(.3, .52), .026, .02), .02);
  person = smin(person, seg(q, vec2(-.12, .42), vec2(.12, .38), .055, .042), .02); person = smin(person, seg(q, vec2(.12, .38), vec2(.03, .16), .04, .026), .02);
  person = min(person, seg(q, vec2(.03, .15), vec2(.1, .15), .024, .018));
  float tail = q.x + .1, flap = max(abs(q.y - .66 - .05 * tail - .035 * sin(q.x * 16. + t * 15.) * -tail * 2.) - .05, max(tail, -q.x - .42));
  person = smin(person, flap, .03);
  float body_ = seg(q, vec2(-.3, .4), vec2(-.02, .4), .035, .045);
  body_ = smin(body_, seg(q, vec2(.02, .42), vec2(.2, .44), .07, .055), .04);
  body_ = min(body_, rbox(q - vec2(.02, .24), vec2(.13, .1), .03));
  body_ = min(body_, min(seg(q, vec2(.24, .5), vec2(.42, .15), .016, .014), seg(q, vec2(-.2, .3), vec2(-.42, .15), .018, .016)));
  body_ = min(body_, seg(q, vec2(.22, .53), vec2(.3, .56), .012, .01));
  body_ = min(body_, seg(q, vec2(-.02, .15), vec2(-.5, .19), .024, .034));
  c = over(c, ink(body_, .018, mix(paint * .5, paint, smoothstep(.2, .5, q.y))));
  for (float s = -1.; s < 2.; s += 2.) {
    vec2 w = p - vec2(s * .42, .15); float r = length(w);
    c = over(c, flat_(vec3(.035), on(abs(r - .13) - .024)));
    c = over(c, flat_(mix(vec3(.2), c2, .3), on(abs(r - .1) - .007)));
    c = over(c, flat_(mix(vec3(.2), c2, .3) * .7, on(abs(sin(atan(w.y, w.x) * 3. - t * 9.)) * r - .008) * step(r, .1) * .6));
  }
  c = over(c, ink(person, .02, dark));
  vec2 h = q - vec2(.27, .47);
  c = over(c, flat_(vec3(1., .95, .8), on(length(h) - .038)));
  c += light(vec3(1., .9, .68), exp(-length(h) * 9.) * .9 + smoothstep(0., .03, h.x) * exp(-h.x * 1.4) * smoothstep(.04 + h.x * .26, 0., abs(h.y + h.x * .12)) * .4);
  c += light(vec3(1., .12, .08), exp(-length(q - vec2(-.4, .4)) * 16.) * .8);
  return c;
}`,
  kites: `
vec4 prop(vec2 p) {
  vec4 c = vec4(0.);
  for (float i = 0.; i < 8.; i++) {
    float r = h1(i), z = .5 + .7 * h1(i + 9.);
    vec2 at_ = vec2((h1(i + 20.) - .5) * 1.9 * aspect + .14 * sin(t * (.5 + .3 * r) + i * 2.), .18 + .62 * h1(i + 31.) + .1 * sin(t * (.8 + r) + i));
    float live = smoothstep(0., .8, age - r * .7), tilt = .5 * sin(t * (.9 + r) + i) + (h1(i + 5.) - .5) * .6;
    at_ = mix(vec2(at_.x * .3, -1.3), at_, live);
    vec2 q = rot(tilt) * (p - at_) / (z * .2);
    vec2 from = at_ + rot(-tilt) * vec2(0., -.14 * z), to = vec2(at_.x * .25 + (r - .5) * .4, -1.4);
    float u = clamp((from.y - p.y) / (from.y - to.y), 0., 1.), x = mix(from.x, to.x, u) + .12 * sin(u * 3.14) * sin(t * .6 + i);
    c = over(c, flat_(mix(c2, vec3(1.), .4), smoothstep(.0035, .001, abs(p.x - x)) * .4 * step(p.y, from.y)));
    if (dot(q, q) > 5.) continue;
    float d = abs(q.x) * .92 + abs(q.y) - .68;
    vec3 a = i < 3. ? vec3(.95, .25, .28) : i < 5. ? vec3(1., .72, .18) : mix(c1, c2, r), b = i < 4. ? vec3(1., .93, .8) : mix(c2, vec3(1.), .3);
    vec3 k = mix(a, b, step(.0, q.x * q.y)) * (.8 + .25 * dot(normalize(q + .01), lit));
    float tail = max(abs(q.x) - (-q.y - .62) * .9, max(q.y + .62, -q.y - .92));
    c = over(c, flat_(a * .85, on(tail)));
    c = over(c, flat_(mix(k, k * .5, on(min(abs(q.x), abs(q.y + .1 - q.x * q.x * .4)) - .014)), on(d)));
  }
  return c;
}`,
  candles: `
vec4 prop(vec2 p) {
  vec4 c = vec4(0.);
  for (float i = 0.; i < 13.; i++) {
    float r = h1(i), k = abs(i - 6.) / 6., x = (i - 6.) * .145 + (r - .5) * .06, y = .05 * k + .02 * r, tall = .06 + .13 * h1(i + 4.) * (1. - .4 * k);
    vec2 q = p - vec2(x, y);
    float live = smoothstep(0., .5, age - k * .9 - r * .3);
    vec3 wax = mix(mix(vec3(.9, .82, .7), c2, .35) * .55, vec3(1., .86, .62), smoothstep(0., tall, q.y));
    c = over(c, flat_(wax * (.7 + .3 * smoothstep(-.03, .03, q.x * lit.x)), on(max(abs(q.x) - .027, max(-q.y, q.y - tall)))));
    vec2 f = q - vec2(.006 * sin(t * 7. + i * 3.) * live, tall + .035);
    float fl = length(f * vec2(2.3, 1. + .5 * step(0., f.y))) - .026 * live;
    c = over(c, flat_(mix(vec3(1., .62, .2), vec3(1., .97, .8), smoothstep(.02, -.02, fl)), on(fl) * live));
    c += light(vec3(1., .55, .2), exp(-length(f) * 9.) * .32 * live * (.92 + .08 * sin(t * 11. + i * 5.)));
  }
  return c + light(vec3(1., .5, .2), exp(-length(p * vec2(.8, 2.2)) * 2.6) * .22);
}`,
  train: `
vec4 prop(vec2 p) {
  float x = p.x + 1.25 * aspect + .2 - age * .95, len = 4.6;
  vec4 c = flat_(shade(), on(abs(p.y + .005) - .006) * .8);
  if (x > 0. || x < -len) return c + light(vec3(1., .9, .7), step(0., x) * exp(-x * 1.6) * smoothstep(.03 + x * .12, 0., abs(p.y - .07 + x * .02)) * .4);
  float car_ = fract(x / .92), i = floor(x / .92);
  float nose = i > -1.5 ? smoothstep(0., -.32, x) : 1.;
  float d = max(abs(p.y - .1) - .085 * mix(.35, 1., sqrt(nose)), .012 - min(car_, 1. - car_) * .92);
  vec3 b = mix(shade(), mix(c1, c3, .5), smoothstep(.02, .18, p.y));
  c = over(c, ink(d, .012, b));
  vec2 w = vec2(fract(car_ * 7.) - .5, p.y - .118);
  float win = max(abs(w.x) - .33, abs(w.y) * 9. - .25) ;
  float in_ = step(.08, car_) * step(car_, .92) * step(x, -.3);
  c = over(c, flat_(mix(vec3(1., .82, .5), c2, .3) * (.8 + .2 * h21(vec2(floor(car_ * 7.), i))), on(win * .1) * in_));
  c += light(vec3(1., .75, .4), in_ * exp(-abs(p.y - .06) * 14.) * .1);
  return c;
}`,
  plane: `
vec4 prop(vec2 p) {
  float wingtip = seg(p, vec2(-.02, .0), vec2(-.16, -.13), .03, .008);
  float d = min(seg(p, vec2(-.26, .012), vec2(.24, 0.), .028, .03), wingtip);
  d = smin(d, seg(p, vec2(.24, 0.), vec2(.3, -.008), .03, .012), .03);
  d = min(d, max(seg(p, vec2(-.23, .02), vec2(-.31, .13), .03, .014), -p.x - .33));
  d = min(d, seg(p, vec2(0., .02), vec2(-.1, .075), .014, .005));
  vec4 c = vec4(0.);
  float x = -p.x - .28;
  if (x > 0.) {
    float w = .012 + x * .022;
    float y = p.y + .012 + (noise(vec2(p.x * 3., seed)) - .5) * .04 * x;
    float puff = smoothstep(w, 0., abs(y)) * exp(-x * .38) * (.55 + .5 * noise(vec2(p.x * 8., p.y * 20.)));
    c = flat_(mix(c2, vec3(1.), .55), puff * .75 * smoothstep(0., .1, x));
  }
  c = over(c, ink(d, .02, sil));
  float dots = max(abs(fract(p.x * 24.) - .5) * .04 - .006, max(abs(p.y - .012) - .005, abs(p.x) - .2));
  c = over(c, flat_(mix(vec3(1., .85, .55), c2, .4), on(dots)));
  c += light(vec3(1., .2, .15), exp(-length(p - vec2(-.16, -.13)) * 40.) * step(.6, fract(t * .9)) * (1. - calm));
  return c;
}`,
  rocket: `
vec4 prop(vec2 p) {
  vec4 c = vec4(0.);
  float below = -p.y - .02;
  if (below > 0.) {
    float w = .05 + below * .11;
    float n = fbm(vec2(p.x * 5., p.y * 3.2 + t * 1.8)), s = smoothstep(w * 1.5, w * .4, abs(p.x) + (n - .5) * .16 * min(1., below * 3.));
    c = flat_(mix(mix(c1, vec3(.9), .4), mix(c2, vec3(1.), .5), smoothstep(-.1, .12, p.x * lit.x + n * .2)), s * exp(-below * .42) * .9);
    float fl = smoothstep(.055 * (1. - below * 2.2), 0., abs(p.x) + .012 * sin(t * 40. + p.y * 60.)) * step(below, .44);
    c = over(c, flat_(mix(vec3(1., .55, .15), vec3(1., .97, .8), fl), fl));
    c += light(vec3(1., .55, .2), exp(-length(p * vec2(1., .6)) * 6.) * .8);
  }
  float r = .075 * sqrt(max(0., 1. - pow(max(0., p.y - .2) / .32, 2.)));
  float d = max(abs(p.x) - r, max(-p.y, p.y - .52)) ;
  float fin = max(max(abs(p.x) - .15 + p.y * .55, .05 - abs(p.x)), max(-p.y - .03, p.y - .2));
  vec3 b = mix(vec3(.96, .95, .93), c1, .25) * (.55 + .45 * smoothstep(-.08, .08, p.x * sign(lit.x + .01)));
  c = over(c, ink(fin, .012, mix(vec3(.85, .25, .2), c1, .2) * .8));
  c = over(c, ink(d, .016, mix(b, vec3(.85, .25, .2) * b, step(.4, p.y))));
  c = over(c, flat_(c3, on(length(p - vec2(0., .29)) - .034)));
  return over(c, flat_(mix(c2, vec3(.6, .85, 1.), .5), on(length(p - vec2(0., .29)) - .024)));
}`,
  birds: `
vec4 prop(vec2 p) {
  vec4 c = vec4(0.);
  float dir = h1(1.) < .5 ? -1. : 1.;
  for (float i = 0.; i < 15.; i++) {
    float r = h1(i + 5.), row = floor(i * .5 + .5), wing = mod(i, 2.) < 1. ? 1. : -1.;
    float lead = -1.45 + age * .3 - row * .13 - r * .05;
    vec2 at_ = vec2(lead * aspect * .85 * dir, .42 + wing * row * .062 + .03 * sin(t * .9 + i) - .1 * lead);
    float s = (.055 + .025 * r) * 1.15;
    vec2 q = (p - at_) / s;
    if (abs(q.x) > 1.6 || abs(q.y) > 1.6) continue;
    float f = sin(t * (7. + r * 2.) + i * 1.9), x = abs(q.x);
    float y = q.y - (x * (.95 - .42 * x) * f * .9 + .1 * f * f);
    float d = max(abs(y) - .13 * (1.25 - x) , x - 1.2);
    d = min(d, seg(q, vec2(-.28 * dir, -.02), vec2(.34 * dir, .03), .06, .1));
    c = over(c, ink(d * s, .006, sil));
  }
  return c;
}`,
  boat: `
float hull(vec2 p, out float cloth, out float glass) {
  float b = max(abs(p.x) - .34 - p.y * .55, max(p.y - .02 - .12 * p.x * p.x, -p.y - .1 + .1 * smoothstep(.2, .36, abs(p.x))));
  float mast = seg(p, vec2(.01, 0.), vec2(.01, .92), .009, .006);
  float bulge = .035 * sin(t * 1.1);
  float s1 = max(max(.035 - p.x, .1 - p.y), p.x - .035 - (.86 - p.y) * (.42 + bulge) * (1.05 - .3 * p.y));
  float s2 = max(max(p.x + .02, .12 - p.y), -p.x - .02 - (.74 - p.y) * (.4 + bulge));
  cloth = min(s1, s2);
  glass = length(p - vec2(-.2, .13)) - .016;
  return min(b, mast);
}
vec4 whole(vec2 p) {
  float cloth, glass, d = hull(p, cloth, glass);
  vec3 sail = mix(mix(c1, c2, .55), mix(c2, vec3(1.), .45), smoothstep(.1, .8, p.y)) * (.72 + .28 * smoothstep(-.1, .3, p.x * sign(lit.x + .01)));
  sail *= 1. - .1 * smoothstep(.008, 0., abs(fract(p.y * 6.) - .5) * .16);
  vec4 c = ink(cloth, .012, sail);
  c = over(c, ink(d, .016, shade()));
  return over(c, flat_(vec3(1., .85, .5), on(glass))) + light(vec3(1., .7, .3), exp(-max(0., glass) * 13.) * .55);
}
vec4 prop(vec2 p) {
  float roll = .045 * sin(t * .9);
  vec2 a = rot(roll) * (p - vec2(0., .012 * sin(t * 1.3)));
  if (p.y > -.075) return whole(a);
  float deep = -p.y - .075;
  vec2 m = vec2(p.x + (noise(vec2(p.x * 5., p.y * 34. + t * 1.5)) - .5) * .13 * (.4 + deep * 2.), -.15 - p.y);
  vec4 c = whole(rot(roll) * m) * .42 * exp(-deep * 2.6);
  c += light(mix(c2, vec3(1.), .4), smoothstep(.62, .1, abs(p.x)) * smoothstep(.55, .8, noise(vec2(p.x * 9., p.y * 60. + t * 2.))) * exp(-deep * 22.) * .7);
  return c;
}`,
  house: `
vec4 prop(vec2 p) {
  float wall = rbox(p - vec2(0., .2), vec2(.27, .2), .004);
  float roof = max(p.y - .68 + abs(p.x) * .84, .385 - p.y);
  float stack = rbox(p - vec2(.17, .6), vec2(.036, .11), .004);
  vec4 c = vec4(0.);
  vec2 s = p - vec2(.17 + .16 * pow(max(0., p.y - .7), 1.2) + .03 * sin(p.y * 7. - t), .7);
  if (s.y > 0.) c = flat_(mix(c1, vec3(1.), .35), smoothstep(.03 + s.y * .13, 0., abs(s.x)) * fbm(vec2(s.x * 9., s.y * 5. - t * .8)) * exp(-s.y * 1.6) * smoothstep(0., .1, s.y) * .75);
  c = over(c, ink(min(min(wall, roof), stack), .014, shade() * 1.1));
  float glowed = 0.;
  for (float i = -1.; i < 2.; i += 2.) {
    vec2 q = p - vec2(i * .14, .24);
    float w = rbox(q, vec2(.056, .066), .004);
    c = over(c, flat_(mix(vec3(1., .78, .4), vec3(1., .93, .7), smoothstep(-.06, .06, q.y)), on(w) * smoothstep(.003, .008, min(abs(q.x), abs(q.y)))));
    glowed += exp(-max(0., w) * 9.);
  }
  float door = rbox(p - vec2(0., .1), vec2(.045, .1), .004);
  c = over(c, flat_(shade() * .5, on(door)));
  return c + light(vec3(1., .68, .3), glowed * .24 * (.94 + .06 * sin(t * 5.)));
}`,
  door: `
vec4 prop(vec2 p) {
  float open = smoothstep(.1, 1.6, age);
  vec2 q = p - vec2(0., .5);
  float hole = rbox(q, vec2(.21, .5), .004), frame = rbox(q, vec2(.25, .54), .006);
  vec3 bright = mix(c2, vec3(1.), .65);
  vec4 c = light(bright, exp(-max(0., hole) * 3.4) * .5 * open + exp(-length(q * vec2(1.1, .8)) * 2.2) * .28 * open);
  float a = atan(q.x, q.y + .1);
  c += light(bright, smoothstep(.5, .9, noise(vec2(a * 9. + t * .1, seed))) * exp(-length(q) * 1.6) * .4 * open);
  if (p.y < 0.) {
    float k = -p.y, w = .21 + k * 1.1;
    c += light(bright, smoothstep(w, w * .55, abs(p.x)) * exp(-k * 2.6) * .75 * open);
  }
  c = over(c, ink(max(frame, -p.y), .02, shade()) * step(0., p.y));
  c = over(c, flat_(bright, on(hole) * step(0., p.y)));
  float wd = .42 * (1. - .62 * open);
  vec2 l = vec2(p.x + .21, p.y);
  float skew = l.x / .42 * open * .1;
  float leaf = max(max(-l.x, l.x - wd), max(-l.y + skew * .4, l.y - 1. - skew));
  vec4 wood = ink(leaf, .012, shade() * 1.5);
  float panel = min(abs(rbox(vec2((l.x / wd - .5) * .42, l.y - .72), vec2(.13, .17), .01)), abs(rbox(vec2((l.x / wd - .5) * .42, l.y - .28), vec2(.13, .17), .01))) - .004;
  wood.rgb = mix(wood.rgb, wood.rgb * .5, on(panel));
  c = over(c, wood * step(0., p.y));
  return over(c, flat_(vec3(1., .8, .4), on(length(l - vec2(wd * .86, .48)) - .014)));
}`,
  lanterns: `
vec4 prop(vec2 p) {
  vec4 c = vec4(0.);
  for (float i = 0.; i < 19.; i++) {
    float z = .3 + .9 * pow(i / 18., 1.6), r = h1(i);
    float u = fract(h1(i + 30.) + t * .028 * (1. + z));
    float rise = smoothstep(0., 2.2, age - r * .8);
    vec2 at_ = vec2((h1(i + 60.) - .5) * 2.3 * aspect + .06 * sin(t * .5 + i * 2.), mix(-1.5, 1.35, u) - (1. - rise) * 1.2);
    vec2 q = rot(.09 * sin(t * .8 + i)) * (p - at_) / (z * .23);
    if (dot(q, q) > 16.) continue;
    float w = .36 + .12 * q.y, d = max(abs(q.x) - w * sqrt(max(0., 1. - pow(max(0., q.y - .1) / .47, 4.))), max(-q.y - .5, q.y - .57));
    float fl = .9 + .1 * sin(t * 9. + i * 4.);
    vec3 paper = mix(vec3(1., .93, .62), vec3(.98, .42, .12), smoothstep(-.5, .55, q.y)) * fl;
    paper *= 1. - .16 * smoothstep(.05, .0, abs(abs(q.x) - w * .5));
    float haze = mix(.45, 1., z);
    c = over(c, flat_(paper, on(d) * haze * rise));
    c += light(vec3(1., .5, .16), (exp(-max(0., length(q * vec2(1., .8)) - .3) * 1.7) * .34 + exp(-length(q - vec2(0., -.44)) * 9.) * .5) * haze * rise * fl);
  }
  return c;
}`,
  balloons: `
vec4 prop(vec2 p) {
  vec4 c = vec4(0.);
  for (float i = 0.; i < 11.; i++) {
    float z = .5 + .7 * i / 10., r = h1(i);
    float u = fract(h1(i + 9.) + t * .045 * (1. + .4 * z));
    vec2 at_ = vec2((h1(i + 31.) - .5) * 2.2 * aspect + .07 * sin(t * .7 + i * 2.), mix(-1.6, 1.7, u));
    vec2 q = (p - at_) / (z * .2);
    float live = smoothstep(0., .5, age - r * .5);
    vec3 col = mix(mix(c1, c2, r), h1(i + 70.) < .5 ? vec3(.95, .25, .32) : vec3(.98, .72, .2), .62);
    float s = seg(q, vec2(0., -.62), vec2(.12 * sin(t + i), -2.6), .008, .008) + .03 * sin(q.y * 5. + t * 2. + i) * 0.;
    c = over(c, flat_(mix(c2, vec3(1.), .3) * .8, on(s) * .6 * live));
    float d = length(q * vec2(1.12, .92 + .12 * step(q.y, 0.))) - .55;
    vec3 n = vec3(q / .56, 0.); n.z = sqrt(max(0., 1. - dot(n.xy, n.xy)));
    float dif = clamp(dot(n, normalize(vec3(lit, .6))), 0., 1.);
    vec3 b = col * (.28 + .8 * dif) + pow(clamp(dot(n, normalize(vec3(lit * .7, 1.))), 0., 1.), 26.) * .65 + c2 * pow(1. - n.z, 3.) * .35;
    c = over(c, flat_(b, on(min(d, max(abs(q.x) - .06 + (q.y + .6) * .4, abs(q.y + .62) - .05)) * z * .2) * .94 * live));
  }
  return c;
}`,
  fireworks: `
vec4 prop(vec2 p) {
  vec4 c = vec4(0.);
  for (float i = 0.; i < 5.; i++) {
    float len = 2.1, k = age / len + i * .37 - .02, n = floor(k), a = fract(k) * len;
    if (k < 0. || (n < 1. && i > .5 && k < i * .37)) continue;
    vec2 at_ = vec2((h1(i + n * 7.) - .5) * 1.5 * aspect, .12 + .62 * h1(i + n * 7. + 3.));
    float up = .55;
    if (a < up) {
      vec2 q = p - vec2(at_.x, mix(-1.1, at_.y, sqrt(a / up)));
      c += light(vec3(1., .85, .6), exp(-abs(q.x) * 220.) * smoothstep(-.22, 0., q.y) * step(q.y, 0.) * .8);
      continue;
    }
    float b = a - up, r = .5 * (1. - exp(-b * 3.4)) * (.75 + .5 * h1(i + n));
    vec2 q = p - at_ + vec2(0., .13 * b * b);
    float ang = atan(q.y, q.x), len_ = length(q);
    vec3 hue = mix(mix(c1, c2, h1(i + n * 3.)), h1(i + n * 5.) < .5 ? vec3(1., .75, .35) : vec3(.6, .8, 1.), .55);
    for (float s = 0.; s < 2.; s++) {
      float spokes = 30. - s * 11., id = floor(ang / 6.2832 * spokes + s * .5), w = (fract(ang / 6.2832 * spokes + s * .5) - .5) / spokes * 6.2832;
      float rr = r * (1. - s * .42) * (.86 + .28 * h21(vec2(id, i + n)));
      float tail = smoothstep(rr * .35, rr, len_) * step(len_, rr);
      float dotted = exp(-abs(w * len_) * 190.) * tail * .8 + exp(-length(vec2(w * len_, len_ - rr)) * 95.) * 1.5;
      float tw = .65 + .35 * sin(t * 24. + id * 9.);
      c += light(mix(hue, vec3(1.), .4 * exp(-b * 3.)), dotted * exp(-b * 1.25) * tw * 1.7);
    }
    c += light(hue, exp(-len_ * 5.) * exp(-b * 5.) * .35 * (1. - .7 * calm));
  }
  return c;
}`,
  flowers: `
vec4 prop(vec2 p) {
  vec4 c = vec4(0.);
  for (float i = 0.; i < 13.; i++) {
    float z = .5 + .5 * i / 12., r = h1(i), side = h1(i + 50.);
    float grow = 1. - pow(1. - clamp((age - r * .7) / 1.7, 0., 1.), 3.);
    if (grow <= 0.) continue;
    float x0 = (fract(i * .618 + r * .1) - .5) * 2.15 * aspect, tall = (.38 + .4 * r) * z * grow;
    vec2 q = p - vec2(x0, -1.06);
    float sway = (.05 * sin(t * 1.1 + i * 1.7) + .05 * (side - .5)) ;
    float y = clamp(q.y / tall, 0., 1.);
    vec3 green = mix(vec3(.12, .34, .16), c3, .4);
    c = over(c, ink(length(vec2(q.x - sway * y * y * 2., q.y - y * tall)) - .0085 * z, .008, green));
    for (float s = -1.; s < 2.; s += 2.) {
      vec2 l = q - vec2(sway * .18, tall * (.34 + .16 * s));
      l = rot(-s * .75) * l; l.x *= s;
      float leaf = max(length(l - vec2(.07, .045) * z), length(l - vec2(.07, -.045) * z)) - .086 * z * grow;
      c = over(c, ink(leaf, .008, green * 1.25));
    }
    vec2 b = (q - vec2(sway * 2., tall)) / (z * .15 * (.25 + .75 * smoothstep(.45, 1., grow)));
    b = rot(sway * 2. + .1 * sin(t + i)) * b;
    if (dot(b, b) > 2.2) continue;
    vec3 hue = mix(mix(vec3(.93, .28, .42), vec3(1., .72, .35), h1(i + 7.)), mix(c1, c2, r), .3);
    for (float k = 0.; k < 3.; k++) {
      float n = 7. - k, ang = atan(b.y, b.x) + k * .6 + r * 6., len = length(b);
      float petal = len - (1. - k * .27) * (.72 + .28 * abs(cos(ang * n * .5)));
      c = over(c, flat_(mix(hue * .5, mix(hue, vec3(1.), .12 + .16 * k), smoothstep(.1, 1., len)) * (.78 + .3 * dot(b, lit)), on(petal)));
    }
    c = over(c, flat_(mix(vec3(1., .82, .3), c2, .3), on(length(b) - .19)));
  }
  return c;
}`,
  butterflies: `
vec4 prop(vec2 p) {
  vec4 c = vec4(0.);
  for (float i = 0.; i < 9.; i++) {
    float r = h1(i), z = .55 + .65 * h1(i + 12.), dir = h1(i + 40.) < .5 ? -1. : 1.;
    float u = fract(r + t * .045 * (1. + r));
    vec2 at_ = vec2(dir * mix(-1.25, 1.25, u) * aspect, -.1 + 1.0 * (h1(i + 20.) - .4) + .13 * sin(t * 1.3 + i * 3.) + .04 * sin(t * 4. + i));
    vec2 q = rot(dir * .35 + .25 * sin(t * 1.3 + i)) * (p - at_) / (z * .11);
    if (dot(q, q) > 3.) continue;
    float f = .22 + .78 * abs(sin(t * (6. + 2. * r) + i));
    vec2 w = vec2(abs(q.x) / f, q.y);
    float top = length((rot(-.55) * (w - vec2(.5, .36))) * vec2(.82, 1.35)) - .52;
    float low = length((rot(.5) * (w - vec2(.36, -.42))) * vec2(1.05, 1.3)) - .4;
    float d = smin(top, low, .12);
    vec3 hue = mix(mix(c1, c2, .35 + .4 * r), mix(vec3(1., .56, .16), vec3(.3, .55, 1.), step(.5, h1(i + 3.))), .72);
    vec3 b = mix(hue * 1.15, hue * .4, smoothstep(-.32, -.06, d)) * (.85 + .35 * f);
    b = mix(b, vec3(.05, .03, .07), max(smoothstep(-.075, -.045, d), smoothstep(.02, 0., abs(fract(atan(w.y, w.x) * 2.2) - .5) * .35 * length(w)) * .35));
    b = mix(b, vec3(1.), on(length(w - vec2(.86, .62)) - .06) * .85);
    c = over(c, flat_(b, on(d) * smoothstep(0., .5, age - r * .4)));
    c = over(c, flat_(vec3(.06, .04, .07), on(seg(q, vec2(0., -.4), vec2(0., .4), .035, .05))));
  }
  return c;
}`,
  fish: `
vec4 prop(vec2 p) {
  vec4 c = vec4(0.);
  float dir = h1(1.) < .5 ? -1. : 1.;
  for (float i = 0.; i < 17.; i++) {
    float r = h1(i + 3.), z = .4 + .8 * h1(i + 20.) * h1(i + 22.);
    float u = fract(h1(i + 50.) * .55 + t * .05 * (.8 + .4 * r));
    vec2 at_ = vec2(dir * mix(-1.35, 1.35, u) * aspect, .1 + .8 * (h1(i + 70.) - .5) + .06 * sin(t * .8 + u * 9. + i * .3));
    vec2 q = (p - at_) * vec2(dir, 1.) / (z * .2);
    if (dot(q, q) > 2.4) continue;
    q.y += .1 * sin(q.x * 3.2 - t * 7. + i) * smoothstep(.4, -1., q.x);
    float u_ = clamp((q.x + .55) / 1.2, 0., 1.);
    float d = abs(q.y) - .3 * pow(u_, .8) * sqrt(1. - u_ * u_) * 1.25 - .02 * step(-.55, q.x);
    d = max(d, max(q.x - .66, -.56 - q.x));
    float tail = max(abs(q.y) - (-q.x - .42) * .78, -q.x - .92 + .26 * (1. - smoothstep(0., .3, abs(q.y))));
    d = min(d, max(tail, q.x + .42));
    d = min(d, max(max(q.y - .36 + (.2 - q.x) * .28, .1 - q.y), abs(q.x - .02) - .24));
    vec3 warm = mix(vec3(1., .55, .22), mix(c1, c2, r), step(.6, h1(i + 90.)) * .7);
    vec3 b = warm * (.45 + .75 * smoothstep(-.28, .3, q.y));
    b = mix(b, vec3(1., .96, .9), smoothstep(.035, .015, abs(q.x - .2 - q.y * q.y * .5)) * .75 + smoothstep(.03, .012, abs(q.x + .14)) * .6);
    b = mix(b, c0, .45 * (1.2 - z));
    b = mix(b, vec3(.02), on(length(q - vec2(.42, .06)) - .038));
    c = over(c, flat_(b, on(d) * smoothstep(0., .8, age + .3 - r * .5)));
  }
  return c;
}`,
  tree: `
vec4 prop(vec2 p) {
  float s = .012 * sin(t * 1.1 + p.y * 2.) * p.y;
  p.x -= s;
  float d = seg(p, vec2(0., -.03), vec2(.02, .5), .055 + .03 * smoothstep(.1, 0., p.y), .035);
  d = smin(d, seg(p, vec2(.01, .4), vec2(-.2, .72), .032, .014), .04);
  d = smin(d, seg(p, vec2(.02, .45), vec2(.24, .76), .03, .013), .04);
  d = smin(d, seg(p, vec2(.02, .5), vec2(.03, .9), .032, .012), .04);
  vec4 c = ink(d, .016, shade());
  float crown = length((p - vec2(0., .86)) * vec2(.95, 1.25)) - .34;
  crown = smin(crown, length((p - vec2(-.26, .74)) * vec2(1., 1.2)) - .22, .12);
  crown = smin(crown, length((p - vec2(.28, .76)) * vec2(1., 1.2)) - .22, .12);
  float leafy = fbm(p * 8. + seed + vec2(sin(t * .8 + p.y * 5.) * .06, 0.));
  crown += (leafy - .42) * .26 + (noise(p * 42. + sin(t * 1.7 + p.x * 9.) * .3) - .5) * .06;
  vec3 g = mix(mix(c3, vec3(.13, .3, .17), .35) * .8, mix(c2, c1, .3), smoothstep(.0, .75, leafy * .75 + dot(normalize(p - vec2(0., .8)), lit) * .32) * .55);
  return over(c, flat_(g, smoothstep(.012, -.012, crown) * .985));
}`,
  disco: `
vec4 prop(vec2 p) {
  vec2 at_ = vec2(0., .62);
  vec4 c = flat_(shade(), on(seg(p, vec2(0., 1.3), vec2(0., .8), .004, .004)));
  vec2 q = (p - at_) / .27;
  float r2 = dot(q, q);
  float drop = smoothstep(0., .6, age);
  for (float i = 0.; i < 3.; i++) {
    vec2 u = rot(t * (.12 + .05 * i) * (mod(i, 2.) < 1. ? 1. : -1.)) * (p - at_);
    vec2 g = vec2(atan(u.y, u.x) * 5.1 + i * 2., log(length(u) + .02) * 4.4 - i);
    float n = h21(floor(g) + i * 5.);
    vec2 f = fract(g) - .5;
    c += light(mix(mix(c1, c2, n), vec3(1.), .3), smoothstep(.3, .08, length(f * vec2(1., 1.2))) * step(.6, n) * smoothstep(.3, .5, length(u)) * (.2 + .16 * beat) * drop);
  }
  if (r2 < 1.02) {
    vec3 n = vec3(q, sqrt(max(0., 1. - r2)));
    float lat = asin(clamp(n.y, -1., 1.)), lon = atan(n.x, n.z) + t * .7;
    vec2 cell = vec2(lon * 6.2 * max(.25, floor(cos(lat) * 6.) / 6.), lat * 6.2), id = floor(cell), f = abs(fract(cell) - .5);
    float k = h21(id + 3.), flash = pow(.5 + .5 * sin(t * (1. + 2.5 * k) + k * 40.), 10.);
    vec3 b = mix(c0 * .6, mix(c1, c2, k), .25 + .5 * k) * (.35 + .75 * clamp(dot(n, normalize(vec3(-.4, .7, .6))), 0., 1.)) + mix(c2, vec3(1.), .7) * flash * .9;
    b *= .35 + .65 * smoothstep(.5, .42, max(f.x, f.y));
    c = over(c, flat_(b, on(sqrt(r2) - 1.)));
  }
  return c + light(mix(c2, vec3(1.), .3), exp(-max(0., sqrt(r2) - 1.) * 5.) * .22);
}`,
  clock: `
vec4 prop(vec2 p) {
  float r = length(p), a = atan(p.x, p.y);
  vec3 face = mix(c2, vec3(1.), .45);
  vec4 c = light(c2, exp(-max(0., r - .5) * 5.) * .42 + exp(-r * 1.3) * .1);
  c = over(c, ink(r - .53, .02, shade() * 1.2));
  c = over(c, flat_(face * (.96 - .2 * r * r) * (1. - .07 * fbm(p * 9.)), on(r - .485)));
  vec3 dark = shade() * .55;
  float h = a / 6.2832 * 12., m = a / 6.2832 * 60.;
  float tick = max(abs(fract(h + .5) - .5) * r * .52 - .013, abs(r - .4) - .042);
  float small = max(abs(fract(m + .5) - .5) * r * .105 - .0025, abs(r - .445) - .012);
  c = over(c, flat_(dark, on(min(tick, small))));
  float go = t * 1.1 + seed;
  vec2 q = rot(-go) * p, k = rot(-go / 12.) * p;
  c = over(c, flat_(dark, on(min(seg(k, vec2(0., -.05), vec2(0., .24), .017, .011), seg(q, vec2(0., -.07), vec2(0., .38), .011, .006)))));
  return over(c, flat_(dark, on(r - .027)));
}`,
  phone: `
vec4 prop(vec2 p) {
  float ring = step(.35, fract(t * .55)) * (1. - calm * .7);
  vec2 q = rot(.17 + .012 * sin(t * 46.) * ring) * p;
  float d = rbox(q, vec2(.21, .42), .055), s = rbox(q, vec2(.19, .4), .042);
  vec4 c = light(mix(c1, c2, .6), exp(-max(0., d) * 3.4) * .5);
  c = over(c, ink(d, .012, vec3(.05)));
  vec3 g = mix(mix(c0, c1, .55), mix(c1, c2, .75), smoothstep(-.4, .4, q.y + .2 * sin(q.x * 6. + t * .5)));
  vec2 f = q - vec2(0., .13);
  for (float i = 0.; i < 3.; i++) {
    float u = fract(t * .55 + i / 3.);
    g += vec3(1.) * smoothstep(.007, 0., abs(length(f) - .08 - u * .16)) * (1. - u) * .55;
  }
  g = mix(g, mix(c2, vec3(1.), .55), on(length(f) - .078));
  float bust = min(length(f - vec2(0., .02)) - .026, max(length(f - vec2(0., -.066)) - .052, length(f) - .072));
  g = mix(g, mix(c0, c1, .4), on(bust));
  g = mix(g, vec3(.93, .27, .27), on(length(q - vec2(-.095, -.27)) - .042));
  g = mix(g, vec3(.25, .8, .42), on(length(q - vec2(.095, -.27)) - .042));
  c = over(c, flat_(g, on(s)));
  return c;
}`,
  eye: `
vec4 prop(vec2 p) {
  float blink = 1. - smoothstep(.0, .07, .07 - abs(fract(t * .19 + seed) - .5)) ;
  float open = smoothstep(.05, 1.1, age) * mix(.06, 1., blink);
  float x = p.x / .74, lid = (1. - x * x);
  float top = lid * .4 * open + .02 * lid, bot = -lid * .25 * open - .02 * lid;
  float d = max(p.y - top, bot - p.y);
  float shadow = exp(-max(0., d) * 5.5) * step(abs(x), 1.5) * exp(-x * x * .6);
  vec4 c = flat_(shade(), shadow * .72);
  vec2 q = p - vec2(.07 * sin(t * .55), .055 + .02 * sin(t * .8));
  float r = length(q), a = atan(q.y, q.x);
  vec3 white_ = mix(mix(c2, vec3(1.), .55), c1, .25 + .5 * abs(x)) * (.55 + .45 * smoothstep(top, top - .2, p.y));
  float fibre = noise(vec2(a * 14., r * 7.)) * .6 + noise(vec2(a * 37., r * 15.)) * .4;
  vec3 deep = mix(c0, vec3(.1, .34, .62), .45), pale = mix(c1, vec3(.3, .75, .85), .45);
  vec3 iris = mix(pale, deep, smoothstep(.09, .22, r)) * (.45 + 1.1 * fibre);
  iris = mix(iris, vec3(1., .72, .32), exp(-abs(r - .112 - .02 * beat) * 40.) * .55) * smoothstep(.245, .2, r);
  vec3 e = mix(white_, iris, on(r - .235));
  e = mix(e, vec3(.015), on(r - .085 - .016 * beat));
  e += vec3(1.) * (on(length((q - vec2(-.075, .085)) * vec2(1., 1.25)) - .036) * .9 + on(length(q - vec2(.07, -.07)) - .014) * .5);
  e *= .5 + .5 * smoothstep(0., .11, top - p.y);
  c = over(c, flat_(e, on(d) * step(abs(x), 1.)));
  float lash = abs(p.y - top) - .012 * lid - .008;
  c = over(c, flat_(shade() * .35, on(lash) * step(abs(x), 1.)));
  float f = x * 12., id = floor(f);
  float up = p.y - top;
  float hair = max(abs(fract(f - up * x * 6.) - .5) * .06 - .008 * (1. - up / .13), max(-up, up - .1 * lid - .03 * h21(vec2(id, 2.))));
  c = over(c, flat_(shade() * .35, on(hair) * step(abs(x), .93)));
  float glow = exp(-abs(d) * 26.) * .16;
  return c + light(c2, glow * step(abs(x), 1.));
}`,
  smoke: `
vec4 prop(vec2 p) {
  float k = 0.;
  for (float i = 0.; i < 3.; i++) {
    float y = p.y + 1.;
    float x = p.x + .14 * sin(y * (2.6 + i) - t * (.7 + .2 * i) + i * 2. + seed) * y + (i - 1.) * .05 * y;
    float w = .02 + .13 * y;
    k += smoothstep(w, 0., abs(x)) * fbm(vec2(x * 7., y * 2.4 - t * .8 + i * 5.)) * exp(-y * .5) * 2.1;
  }
  return flat_(mix(mix(c1, c2, .35), vec3(1.), .35), clamp(k, 0., .8) * smoothstep(0., .8, age));
}`,
  campfire: `
vec4 prop(vec2 p) {
  vec4 c = light(vec3(1., .42, .12), exp(-length((p - vec2(0., .2)) * vec2(.7, 1.)) * 2.6) * (.5 + .05 * sin(t * 11.) + .05 * sin(t * 7.3)));
  c = over(c, ink(min(seg(p, vec2(-.26, .0), vec2(.2, .1), .036, .03), seg(p, vec2(.26, .0), vec2(-.2, .1), .036, .03)), .02, shade()));
  float n = fbm(vec2(p.x * 5. + seed, p.y * 3.2 - t * 2.1)), y = p.y - .03;
  float w = .19 * (1. - y / .78) * smoothstep(-.06, .12, y);
  float f = w - abs(p.x + (n - .5) * .3 * y) + (n - .5) * .2;
  float in_ = smoothstep(0., .035, f) * step(0., y);
  vec3 h = mix(vec3(.95, .25, .06), vec3(1., .68, .18), smoothstep(.02, .13, f));
  h = mix(h, vec3(1., .96, .75), smoothstep(.12, .22, f));
  c = over(c, flat_(h, in_ * .96));
  for (float i = 0.; i < 14.; i++) {
    float u = fract(h1(i) + t * (.25 + .2 * h1(i + 9.)));
    vec2 q = p - vec2((h1(i + 20.) - .5) * .34 + .09 * sin(u * 8. + i), .1 + u * 1.25);
    c += light(vec3(1., .6, .2), exp(-length(q) * 150.) * (1. - u) * 2.2);
  }
  return c;
}`,
  bolt: `
vec4 prop(vec2 p) {
  float k = floor(age / 2.6), a = mod(age, 2.6), x0 = (h1(k + 2.) - .5) * 1.1 * aspect;
  float f = exp(-a * 3.6) * (1. - .75 * calm) * (.75 + .25 * sin(a * 34.) * (1. - calm));
  float x = x0 + (noise(vec2(p.y * 2.6, k)) - .5) * .62 + (noise(vec2(p.y * 9., k + 5.)) - .5) * .19 + (noise(vec2(p.y * 30., k + 8.)) - .5) * .05;
  float reach = smoothstep(0., .07, a) * 2.2, d = abs(p.x - x);
  float main_ = (smoothstep(.013, .003, d) + exp(-d * 26.) * .5) * step(1.2 - reach, p.y) * step(-.55, p.y);
  float fork = 0.;
  for (float i = 0.; i < 3.; i++) {
    float y0 = .65 - i * .34, s = h1(k * 3. + i) < .5 ? -1. : 1., down = y0 - p.y;
    float xs = x0 + (noise(vec2(y0 * 2.6, k)) - .5) * .62;
    float bx = xs + s * down * (.7 + .5 * h1(i + k)) + (noise(vec2(p.y * 14., i + k)) - .5) * .12;
    float e = abs(p.x - bx);
    fork += (smoothstep(.007, .001, e) + exp(-e * 46.) * .28) * step(0., down) * smoothstep(.42, .1, down);
  }
  return light(mix(c2, vec3(.86, .9, 1.), .65), (main_ + fork * .8) * f);
}`,
  /** The picture itself breaks, like glass that has been hit. */
  crack: `
vec4 prop(vec2 p) {
  vec2 q = p - vec2((h1(1.) - .5) * .5, .08);
  float r = length(q), a = atan(q.y, q.x) / 6.2832;
  float reach = 2.6 * (1. - exp(-age * 7.));
  float n = 13., wob = (h21(vec2(floor(a * n), seed)) - .5) * .7 + (noise(vec2(r * 2.2, floor(a * n) + seed)) - .5) * .35;
  float f = a * n + wob * smoothstep(0., .3, r), id = mod(floor(f), n), g = min(fract(f), 1. - fract(f));
  float line = g / n * 6.2832 * r;
  // Short slanted breaks join some of the long ones, mostly near the blow.
  float slope = (h21(vec2(id, 7.)) - .5) * 2.6;
  float ring = log(r * 3.2 + .35) * 2.3 + (fract(f) - .5) * slope - h21(vec2(id, 3.));
  float rg = floor(ring), web = min(fract(ring), 1. - fract(ring)) * (r + .11) / 2.3;
  float has = step(h21(vec2(id, rg + 11.)), .62 - .34 * smoothstep(.2, 1.3, r));
  float d = min(line, mix(9., web, has));
  float in_ = smoothstep(reach, reach - .06, r);
  float edge = smoothstep(.0045, .001, d) + .3 * exp(-d * 95.);
  float tone = h21(vec2(id, rg * has + 2.));
  vec4 c = flat_(vec3(.02, .02, .05), step(.62, tone) * .24 * in_);
  c += light(mix(c2, vec3(1.), .6), step(tone, .24) * .1 * in_);
  return c + light(mix(c2, vec3(1.), .75), edge * in_ * .85 + exp(-r * 13.) * .35 * exp(-age * 2.));
}`,
  meteors: `
vec4 prop(vec2 p) {
  vec4 c = vec4(0.);
  float dir = h1(1.) < .5 ? -1. : 1.;
  for (float i = 0.; i < 9.; i++) {
    float len = 1.5 + h1(i) * 1.6, k = (age + h1(i + 9.) * (i < 1. ? 0. : len)) / len, n = floor(k), a = fract(k) * len;
    vec2 from = vec2((h1(i + n * 11.) * 1.9 - .55) * aspect * -dir, 1.15 - .35 * h1(i + n * 5.));
    vec2 go = normalize(vec2(dir, -.42 - .2 * h1(i)));
    vec2 q = p - from - go * a * 1.7;
    float along = -dot(q, go), off = abs(q.x * go.y - q.y * go.x), f = smoothstep(0., .1, a) * smoothstep(1.15, .5, a) * (.45 + .55 * h1(i + 3.));
    c += light(mix(c2, vec3(1.), .55), (smoothstep(.013, .0, off) * step(0., along) * exp(-along * 2.6) + exp(-length(q) * 34.) * 1.3) * f * 1.25);
  }
  return c;
}`,
};
export type PropId = keyof typeof PROPS_;
export const propSource = (id: PropId) => HEAD + PROPS_[id] + TAIL;
export const PROP_IDS = Object.keys(PROPS_) as PropId[];
