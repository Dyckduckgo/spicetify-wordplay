import type { Developed } from "./grade.ts";
import { BG_VS } from "./shaders.ts";
import type { Renderer } from "./renderer.ts";
import type { StyleId } from "./types.ts";

/** How one scene hands over to the next. The number is the branch in the shader below. */
export const CUTS = { none: 0, whip: 1, zoom: 2, ink: 3, slices: 4, iris: 5, glitch: 6, mosaic: 7, tear: 8, fade: 9 } as const;
export type Cut = keyof typeof CUTS;
const SECONDS: Record<Cut, number> = { none: 0, whip: 0.42, zoom: 0.5, ink: 0.7, slices: 0.5, iris: 0.55, glitch: 0.4, mosaic: 0.5, tear: 0.6, fade: 0.9 };

/** Transitions that suit the look being entered. */
const FITS: Record<StyleId, readonly Cut[]> = {
  blocks: ["zoom", "whip", "slices"], tower: ["slices", "whip", "zoom"], tunnel: ["zoom", "ink", "whip"], doodle: ["iris", "tear", "ink"], cutout: ["tear", "slices", "iris"],
  rain: ["ink", "zoom"], neon: ["glitch", "whip", "ink"], laser: ["glitch", "zoom", "slices"], torn: ["tear", "slices", "glitch"], petals: ["ink", "iris"], pixel: ["mosaic"], pulse: ["zoom", "ink", "iris"],
  story: ["ink", "whip", "iris", "zoom"], stardust: ["ink", "zoom"], comic: ["tear", "whip", "slices"], portrait: ["slices", "whip", "ink", "tear"],
};
/** `n` counts the scenes, so one song uses each fitting transition in turn. */
export const cutFor = (from: StyleId, to: StyleId, n: number, steady: boolean): { cut: Cut; seconds: number } => {
  const cut: Cut = steady ? "fade" : from === "pixel" && to !== "pixel" ? "mosaic" : FITS[to][n % FITS[to].length]!;
  return { cut, seconds: SECONDS[cut] };
};
/** How strongly bright parts bleed light. Paper does not glow. */
export const GLOW: Record<StyleId, number> = {
  blocks: 0.12, tower: 0.18, tunnel: 0.4, doodle: 0, cutout: 0, rain: 0.25, neon: 0.75, laser: 0.7, torn: 0, petals: 0.45, pixel: 0.22, pulse: 0.45, story: 0.55, stardust: 0.9, comic: 0, portrait: 0.22,
};

const POST_FS = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform sampler2D from, to, glow;
uniform float p, kind, hit, bloom, seed, aspect, t;
uniform vec3 edge, gShadow, gLight;
uniform vec4 g1, g2; // saturation, contrast, lift, tone; vignette, grain
float h21(vec2 q) { q = fract(q * vec2(123.34, 456.21)); q += dot(q, q + 45.32); return fract(q.x * q.y); }
float noise(vec2 q) {
  vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 q) { return noise(q) * .55 + noise(q * 2.1 + 7.) * .28 + noise(q * 4.3 + 3.) * .17; }
vec3 A(vec2 u) { return texture(from, u).rgb; }
vec3 B(vec2 u) { return texture(to, u).rgb; }
float ease(float x) { return x < .5 ? 8. * x * x * x * x : 1. - pow(-2. * x + 2., 4.) / 2.; }
/** Both pictures laid side by side and pulled past the window. */
vec3 pull(vec2 u, float at, float way) {
  float x = u.x + at * way;
  if (x < 0. || x > 1.) return B(vec2(x - way, u.y));
  return A(vec2(x, u.y));
}
void main() {
  vec2 u = (v - .5) * (1. - .022 * hit) + .5;
  vec3 c;
  float e = ease(p), mid = sin(3.14159 * p);
  float way = h21(vec2(seed, 3.)) < .5 ? 1. : -1.;
  if (kind < .5 || p >= 1.) {
    vec2 d = (u - .5) * .009 * hit;
    c = vec3(B(u + d).r, B(u).g, B(u - d).b);
  } else if (kind < 1.5) {
    c = vec3(0.);
    float j = h21(gl_FragCoord.xy) - .5;
    for (int i = 0; i < 16; i++) c += pull(u, clamp(e + ((float(i) + .5 + j) / 16. - .5) * .3 * mid, 0., 1.), way);
    c /= 16.;
  } else if (kind < 2.5) {
    vec3 a = vec3(0.), b = vec3(0.);
    float j = h21(gl_FragCoord.xy) - .5;
    for (int i = 0; i < 14; i++) {
      float s = ((float(i) + .5 + j) / 14. - .5) * .45 * mid;
      a += A((u - .5) / (1. + e * 3.2 + s * 2.) + .5);
      b += B((u - .5) / (.45 + .55 * e + s * .4) + .5);
    }
    c = mix(a, b, smoothstep(.38, .62, p)) / 14.;
  } else if (kind < 3.5) {
    float n = fbm(vec2(u.x * aspect, u.y) * 2.6 + seed) * .8 + .2 * length((u - .5) * vec2(aspect, 1.));
    float k = e * 1.25 - .12;
    float m = smoothstep(k - .05, k + .01, n);
    c = mix(B(u + (n - .5) * .05 * (1. - e)), A(u + (n - .5) * .07 * e), m);
    c = mix(c, edge, exp(-pow((n - k) * 26., 2.)) * .6 * mid);
  } else if (kind < 4.5) {
    float row = floor(u.y * 9.);
    float q = ease(clamp(p * 1.7 - h21(vec2(row, seed)) * .7, 0., 1.));
    c = pull(u, q, mod(row, 2.) < 1. ? 1. : -1.);
    c *= 1. - .25 * smoothstep(.9, 1., fract(u.y * 9.)) * mid;
  } else if (kind < 5.5) {
    float d = length((u - .5) * vec2(aspect, 1.)) + .02 * noise(u * 20. + seed);
    float k = e * (.5 * length(vec2(aspect, 1.)) + .12);
    c = d < k ? B((u - .5) * (1. + .3 * (1. - e)) + .5) : A((u - .5) * (1. - .12 * e) + .5);
    c = mix(c, edge, smoothstep(.022, .012, abs(d - k)) * step(.01, p));
  } else if (kind < 6.5) {
    vec2 g = vec2(9., 15.);
    vec2 cell = floor(u * g);
    float step_ = floor(p * 9.);
    float n = h21(cell + step_ * 3.1 + seed);
    vec2 off = vec2((n - .5) * .16 * mid, 0.) * step(.45, n);
    float show = step(h21(cell + seed), e);
    vec2 q = u + off;
    float s = .014 * mid;
    c = mix(vec3(A(q + vec2(s, 0.)).r, A(q).g, A(q - vec2(s, 0.)).b), vec3(B(q - vec2(s, 0.)).r, B(q).g, B(q + vec2(s, 0.)).b), show);
  } else if (kind < 7.5) {
    float n = mix(220., 15., smoothstep(0., 1., mid));
    vec2 g = vec2(n * aspect, n);
    vec2 q = (floor(u * g) + .5) / g;
    c = p < .5 ? A(q) : B(q);
  } else if (kind < 8.5) {
    // A sheet of paper is ripped away, ragged white edge first.
    float tilt = (u.y - .5) * .35 * way;
    float rag = (fbm(vec2(u.y * 9., seed)) - .5) * .12 + (noise(vec2(u.y * 70., seed)) - .5) * .02;
    float x = way > 0. ? u.x : 1. - u.x;
    float k = 1.25 - e * 1.5;
    float d = x + tilt + rag - k;
    vec2 slide = u - vec2(way * e * .16, -.03 * e);
    c = d < 0. ? A(slide) : B(u);
    c = mix(c, vec3(.96, .95, .92), smoothstep(-.032, -.028, d) * step(d, 0.));
    c *= 1. - .55 * exp(-d * 22.) * step(0., d) * (1. - e * .5);
  } else c = mix(A(u), B(u), smoothstep(0., 1., p));
  c += texture(glow, u).rgb * bloom;
  float L = dot(c, vec3(.2126, .7152, .0722));
  c = mix(vec3(L), c, g1.x);
  // Contrast bends around mid grey, and never clips hard.
  c = mix(c, smoothstep(-.02, 1.02, c), clamp((g1.y - 1.) * 2.4, 0., 1.));
  c = mix(c, .5 + (c - .5) * .72, clamp((1. - g1.y) * 2.4, 0., 1.));
  L = dot(max(c, 0.), vec3(.2126, .7152, .0722));
  vec3 toned = mix(gShadow, gLight, smoothstep(.08, .8, L)) * L;
  c = mix(c, mix(toned, sqrt(max(toned * max(c, 0.), 0.)), .35), g1.w);
  c = c * (1. - g1.z) + g1.z * mix(gShadow, vec3(1.), .5);
  c *= 1. - g2.x * pow(length((v - .5) * vec2(1.15, 1.2)), 2.2);
  c += (h21(gl_FragCoord.xy * .73 + fract(t * 7.3) * 61.) - .5) * g2.y;
  o = vec4(c, 1.);
}`;

const DOWN_FS = `#version 300 es
precision highp float;
in vec2 v; out vec4 o; uniform sampler2D from; uniform vec2 px;
void main() {
  vec3 c = vec3(0.);
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) c += texture(from, v + (vec2(x, y) - .5) * px * 2.).rgb;
  c *= .25;
  float l = max(c.r, max(c.g, c.b));
  o = vec4(c * smoothstep(.55, .95, l), 1.);
}`;
const BLUR_FS = `#version 300 es
precision highp float;
in vec2 v; out vec4 o; uniform sampler2D from; uniform vec2 px;
void main() {
  vec3 c = texture(from, v).rgb * .2;
  float w[5] = float[5](.17, .12, .07, .03, .01);
  for (int i = 0; i < 5; i++) {
    vec2 d = px * (float(i) * 1.8 + 1.4);
    c += (texture(from, v + d).rgb + texture(from, v - d).rgb) * w[i];
  }
  o = vec4(c, 1.);
}`;

interface Sheet {
  tex: WebGLTexture;
  fbo: WebGLFramebuffer;
  w: number;
  h: number;
}
interface Prog {
  p: WebGLProgram;
  at: (name: string) => WebGLUniformLocation | null;
}

/** Everything that happens after a scene is drawn: smooth edges, glow, camera hits and transitions. */
export class Post {
  private readonly r: Renderer;
  private readonly gl: WebGL2RenderingContext;
  private readonly post: Prog;
  private readonly down: Prog;
  private readonly blur: Prog;
  private readonly sheets: (Sheet | null)[] = [null, null, null, null];
  private msaa: { fbo: WebGLFramebuffer; rb: WebGLRenderbuffer; w: number; h: number } | null = null;
  private readonly samples: number;

  constructor(r: Renderer) {
    this.r = r;
    this.gl = r.gl;
    this.post = this.program(POST_FS);
    this.down = this.program(DOWN_FS);
    this.blur = this.program(BLUR_FS);
    this.samples = Math.min(4, this.gl.getParameter(this.gl.MAX_SAMPLES) as number);
  }
  private program(fs: string): Prog {
    const p = this.r.compile(BG_VS, fs);
    const seen = new Map<string, WebGLUniformLocation | null>();
    return {
      p,
      at: (n) => {
        if (!seen.has(n)) seen.set(n, this.gl.getUniformLocation(p, n));
        return seen.get(n)!;
      },
    };
  }

  private sheet(i: number, w: number, h: number): Sheet {
    const gl = this.gl;
    let s = this.sheets[i]!;
    if (s && s.w === w && s.h === h) return s;
    if (s) {
      gl.deleteTexture(s.tex);
      gl.deleteFramebuffer(s.fbo);
    }
    s = { tex: gl.createTexture()!, fbo: gl.createFramebuffer()!, w, h };
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, s.tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.MIRRORED_REPEAT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, s.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, s.tex, 0);
    gl.activeTexture(gl.TEXTURE0);
    this.sheets[i] = s;
    return s;
  }

  /** Draws a scene into sheet 0 (the one leaving) or 1 (the one arriving). */
  scene(i: 0 | 1, draw: () => void) {
    const { gl, r } = this;
    const { width: w, height: h } = r.canvas;
    const out = this.sheet(i, w, h);
    if (!this.msaa || this.msaa.w !== w || this.msaa.h !== h) {
      if (this.msaa) {
        gl.deleteRenderbuffer(this.msaa.rb);
        gl.deleteFramebuffer(this.msaa.fbo);
      }
      const rb = gl.createRenderbuffer()!;
      const fbo = gl.createFramebuffer()!;
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, gl.RGBA8, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb);
      this.msaa = { fbo, rb, w, h };
    }
    r.begin(this.msaa.fbo);
    draw();
    r.end();
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.msaa.fbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, out.fbo);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private pass(p: Prog, target: Sheet | null, source: Sheet, dx: number, dy: number) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.fbo ?? null);
    gl.viewport(0, 0, target?.w ?? this.r.canvas.width, target?.h ?? this.r.canvas.height);
    gl.useProgram(p.p);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, source.tex);
    gl.uniform1i(p.at("from"), 2);
    gl.uniform2f(p.at("px"), dx, dy);
    this.r.fullscreen();
  }

  present(o: { cut: Cut; p: number; hit: number; bloom: number; seed: number; t: number; edge: readonly number[]; look: Developed }) {
    const gl = this.gl;
    const now = this.sheets[1]!;
    const moving = o.cut !== "none" && o.p < 1 && !!this.sheets[0];
    gl.disable(gl.BLEND);
    const small = [this.sheet(2, Math.max(2, now.w >> 2), Math.max(2, now.h >> 2)), this.sheet(3, Math.max(2, now.w >> 2), Math.max(2, now.h >> 2))] as const;
    if (o.bloom > 0.01) {
      this.pass(this.down, small[0], now, 1 / now.w, 1 / now.h);
      for (const k of [1, 2.6]) {
        this.pass(this.blur, small[1], small[0], k / small[0].w, 0);
        this.pass(this.blur, small[0], small[1], 0, k / small[0].h);
      }
    }
    const { p, at } = this.post;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.r.canvas.width, this.r.canvas.height);
    gl.useProgram(p);
    [moving ? this.sheets[0]! : now, now, small[0]].forEach((s, i) => {
      gl.activeTexture(gl.TEXTURE2 + i);
      gl.bindTexture(gl.TEXTURE_2D, s.tex);
      gl.uniform1i(at(["from", "to", "glow"][i]!), 2 + i);
    });
    gl.uniform1f(at("p"), moving ? o.p : 1);
    gl.uniform1f(at("kind"), moving ? CUTS[o.cut] : 0);
    gl.uniform1f(at("hit"), o.hit);
    gl.uniform1f(at("bloom"), o.bloom > 0.01 ? o.bloom * (moving ? o.p : 1) : 0);
    gl.uniform1f(at("seed"), (o.seed % 977) / 9.7);
    gl.uniform1f(at("aspect"), this.r.aspect);
    gl.uniform1f(at("t"), o.t);
    gl.uniform3f(at("edge"), o.edge[0]!, o.edge[1]!, o.edge[2]!);
    const g = o.look;
    gl.uniform3f(at("gShadow"), ...g.shadow);
    gl.uniform3f(at("gLight"), ...g.light);
    gl.uniform4f(at("g1"), g.sat, g.contrast, g.lift, g.tone);
    gl.uniform4f(at("g2"), g.vignette, g.grain, 0, 0);
    this.r.fullscreen();
    gl.enable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0);
  }
}
