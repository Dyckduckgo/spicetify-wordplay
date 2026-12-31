import type { ICONS } from "../generated/icons.ts";
import type { RGBA } from "./color.ts";
import { ATLAS, type FontId, type Glyph, GlyphAtlas, REACH, type Run } from "./glyphs.ts";
import { Xf } from "./math.ts";
import { PROP_VS, type PropId, propSource } from "./props.ts";
import { type BackgroundId, BG_VS, COVER_FS, COVER_VS, GLYPH_FS, GLYPH_VS, SOLID_FS, SOLID_VS, backgroundSource } from "./shaders.ts";

const FLOATS = 29;
const MAX = 6000;
const MAX_SOLID = 24000;
/** Camera distance. The z=0 plane is exactly 2 units tall. */
export const DIST = 3.2;

export interface PropLook {
  t: number;
  /** Seconds since it came on. */
  age: number;
  beat: number;
  loud?: number;
  seed: number;
  /** Which of the prop's versions, such as walking or dancing. */
  mode?: number;
  alpha?: number;
  /** 0..1: how far it has crumbled away. */
  gone?: number;
  /** Direction towards the light. */
  lit: readonly [number, number];
  /** The colour of far-off shapes against this sky. */
  sil: RGBA;
  steady?: boolean;
}

const SPECK = [[0, 1.2], [-1, 0], [1, 0], [1, 0], [-1, 0], [0, -1.2]] as const;

export interface Pose {
  x?: number;
  y?: number;
  z?: number;
  rot?: number;
  ry?: number;
  rx?: number;
  scale?: number;
  alpha?: number;
  /** Motion blur streak, in cap-heights of the text. */
  bx?: number;
  by?: number;
}
export interface TextLook {
  /** Colour at the foot of the letters, and at the top. */
  color: RGBA;
  top?: RGBA;
  alpha?: number;
  /** Stretch letters sideways. */
  stretch?: number;
  /** Extra gap between letters, in cap-heights. */
  track?: number;
  /** Solid 3D depth, in cap-heights. */
  depth?: { amount: number; near: RGBA; far: RGBA; dx?: number; dy?: number; steps?: number };
  shadow?: { color: RGBA; dx: number; dy: number; soft: number; grow?: number };
  outline?: { color: RGBA; width: number };
  /** Moves individual letters. Offsets are in cap-heights. */
  each?: (i: number, n: number) => Pose | null;
  bx?: number;
  by?: number;
  /** Hollow letters: line half-width, 0..1. */
  ring?: number;
  /** Extra softness, 0..1. */
  soft?: number;
  /** Thicker (or thinner) letters, -1..1. */
  grow?: number;
  /** Blocky pixels, in cap-heights. */
  pix?: number;
}

interface Program {
  p: WebGLProgram;
  u: Record<string, WebGLUniformLocation | null>;
}

export class Renderer {
  readonly gl: WebGL2RenderingContext;
  readonly canvas: HTMLCanvasElement;
  readonly glyphs: GlyphAtlas;
  aspect = 1.6;
  private readonly glyphProg: Program;
  private readonly solidProg: Program;
  private readonly coverProg: Program;
  private readonly bgs = new Map<BackgroundId, Program>();
  private readonly data = new Float32Array(FLOATS * MAX);
  private count = 0;
  private readonly solid = new Float32Array(7 * MAX_SOLID);
  private solidCount = 0;
  private readonly glyphVao: WebGLVertexArrayObject;
  private readonly solidVao: WebGLVertexArrayObject;
  private readonly bgVao: WebGLVertexArrayObject;
  private readonly glyphBuf: WebGLBuffer;
  private readonly solidBuf: WebGLBuffer;
  private readonly coverTex: WebGLTexture;
  private readonly maskTex: WebGLTexture;
  private readonly maskFbo: WebGLFramebuffer;
  private maskSize = "";
  private readonly photoTex: WebGLTexture;
  private photoWide = 1;
  private view = Xf.id;
  hasCover = false;
  /** 0..1: how much brightness may jump on the beat. */
  flash = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("WebGL2 is not available");
    this.gl = gl;
    this.glyphs = new GlyphAtlas(gl);
    this.glyphProg = this.program(GLYPH_VS, GLYPH_FS, ["view", "dist", "aspect", "atlas", "size", "reach"]);
    this.solidProg = this.program(SOLID_VS, SOLID_FS, ["view", "dist", "aspect"]);
    this.coverProg = this.program(COVER_VS, COVER_FS, ["view", "dist", "aspect", "cover", "pix"]);

    const corners = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const useCorners = () => {
      gl.bindBuffer(gl.ARRAY_BUFFER, corners);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    };
    this.bgVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.bgVao);
    useCorners();

    this.glyphVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.glyphVao);
    useCorners();
    this.glyphBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.glyphBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    let off = 0;
    [3, 3, 3, 4, 2, 4, 4, 4, 2].forEach((n, i) => {
      gl.enableVertexAttribArray(i + 1);
      gl.vertexAttribPointer(i + 1, n, gl.FLOAT, false, FLOATS * 4, off * 4);
      gl.vertexAttribDivisor(i + 1, 1);
      off += n;
    });

    this.solidVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.solidVao);
    this.solidBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.solidBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.solid.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
    gl.bindVertexArray(null);

    this.coverTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.coverTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([40, 40, 40, 255]));
    this.photoTex = gl.createTexture()!;
    this.maskTex = gl.createTexture()!;
    this.maskFbo = gl.createFramebuffer()!;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.maskTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);
    this.setPhoto(null);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  /** Draws into a hidden layer that backgrounds can read as `mask`. Call it before `background`. */
  mask(draw: () => void) {
    this.flush();
    const gl = this.gl;
    const w = Math.max(2, this.canvas.width >> 1);
    const h = Math.max(2, this.canvas.height >> 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.maskFbo);
    if (this.maskSize !== `${w}x${h}`) {
      this.maskSize = `${w}x${h}`;
      gl.activeTexture(gl.TEXTURE1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.maskTex, 0);
      gl.activeTexture(gl.TEXTURE0);
    }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    draw();
    this.flush();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.out);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  /** One triangle strip over the whole target, with whatever program is active. */
  fullscreen() {
    this.gl.bindVertexArray(this.bgVao);
    this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4);
  }

  /** While on, everything drawn adds light instead of covering what is behind it. */
  additive(on: boolean) {
    this.flush();
    this.gl.blendFunc(this.gl.ONE, on ? this.gl.ONE : this.gl.ONE_MINUS_SRC_ALPHA);
  }

  compile(vs: string, fs: string): WebGLProgram {
    return this.program(vs, fs, []).p;
  }
  private program(vs: string, fs: string, names: string[]): Program {
    return this.locate(this.start(vs, fs)(), names);
  }
  private locate(p: WebGLProgram, names: string[]): Program {
    return { p, u: Object.fromEntries(names.map((n) => [n, this.gl.getUniformLocation(p, n)])) };
  }
  /** Hands the work to the driver, which may do it in the background. The returned function waits for the result. */
  private start(vs: string, fs: string): () => WebGLProgram {
    const gl = this.gl;
    const p = gl.createProgram()!;
    const parts = ([[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const).map(([type, src]) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
      return s;
    });
    gl.bindAttribLocation(p, 0, "corner");
    gl.linkProgram(p);
    return () => {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`Shader: ${parts.map((s) => gl.getShaderInfoLog(s)).join(" ")} ${gl.getProgramInfoLog(p)}`);
      for (const s of parts) gl.deleteShader(s);
      return p;
    };
  }

  /** The artist's picture. Without one, the album cover stands in. */
  setPhoto(img: TexImageSource | null, wide = 1) {
    const gl = this.gl;
    this.photoWide = wide;
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, this.photoTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    if (img) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([90, 90, 90, 255]));
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);
  }

  setCover(img: TexImageSource | null) {
    const gl = this.gl;
    this.hasCover = !!img;
    if (!img) return;
    gl.bindTexture(gl.TEXTURE_2D, this.coverTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
  }

  resize(w: number, h: number) {
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.aspect = w / h;
  }

  /** Where drawing goes. The mask layer borrows it for a moment and hands it back. */
  private out: WebGLFramebuffer | null = null;
  /** Called once per frame, before any scene, because clearing the letters mid-frame would break words. */
  frame() {
    if (this.glyphs.full) this.glyphs.reset();
  }
  begin(out: WebGLFramebuffer | null = null) {
    this.out = out;
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, out);
    this.gl.enable(this.gl.BLEND);
    this.gl.blendFunc(this.gl.ONE, this.gl.ONE_MINUS_SRC_ALPHA);
    this.count = this.solidCount = 0;
    this.view = Xf.id;
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }
  end() {
    this.flush();
  }

  camera(v: Xf) {
    this.flush();
    this.view = v;
  }

  /** Starts building a background without waiting for it, so its first use does not stutter. */
  prepare(id: BackgroundId) {
    if (this.bgs.has(id) || this.building.has(id)) return;
    this.building.set(id, this.start(BG_VS, backgroundSource(id)));
  }
  private readonly building = new Map<BackgroundId | PropId, () => WebGLProgram>();
  private readonly props = new Map<PropId, Program>();
  prepareProp(id: PropId) {
    if (this.props.has(id) || this.building.has(id)) return;
    this.building.set(id, this.start(PROP_VS, propSource(id)));
  }

  /** Draws one thing of story mode. `box` is its x, y, width and height around the origin of `xf`. */
  prop(id: PropId, xf: Xf, box: readonly [number, number, number, number], c: readonly RGBA[], o: PropLook) {
    if (o.alpha !== undefined && o.alpha <= 0.004) return;
    this.flush();
    const gl = this.gl;
    let b = this.props.get(id);
    if (!b) {
      this.prepareProp(id);
      b = this.locate(this.building.get(id)!(), ["view", "at", "box", "dist", "aspect", "t", "age", "beat", "loud", "seed", "mode", "alpha", "gone", "calm", "lit", "sil", "c0", "c1", "c2", "c3"]);
      this.building.delete(id);
      this.props.set(id, b);
    }
    this.use(b);
    const m = xf.m;
    gl.uniformMatrix4fv(b.u.at!, false, [m[0]!, m[1]!, m[2]!, 0, m[3]!, m[4]!, m[5]!, 0, m[6]!, m[7]!, m[8]!, 0, m[9]!, m[10]!, m[11]!, 1]);
    gl.uniform4f(b.u.box!, box[0], box[1], box[2], box[3]);
    gl.uniform1f(b.u.t!, o.t);
    gl.uniform1f(b.u.age!, o.age);
    gl.uniform1f(b.u.beat!, o.beat * this.flash);
    gl.uniform1f(b.u.loud!, o.loud ?? 0.5);
    gl.uniform1f(b.u.seed!, (o.seed % 1000) / 10);
    gl.uniform1f(b.u.mode!, o.mode ?? 0);
    gl.uniform1f(b.u.alpha!, o.alpha ?? 1);
    gl.uniform1f(b.u.gone!, o.gone ?? 0);
    gl.uniform1f(b.u.calm!, o.steady ? 1 : 0);
    const len = Math.hypot(o.lit[0], o.lit[1]) || 1;
    gl.uniform2f(b.u.lit!, o.lit[0] / len, o.lit[1] / len);
    gl.uniform3f(b.u.sil!, o.sil[0], o.sil[1], o.sil[2]);
    c.forEach((k, i) => gl.uniform3f(b.u[`c${i}`]!, k[0], k[1], k[2]));
    this.fullscreen();
  }

  background(id: BackgroundId, c: [RGBA, RGBA, RGBA, RGBA], o: { t: number; beat: number; loud: number; seed: number; cam?: readonly [number, number, number]; lamp?: boolean; steady?: boolean; side?: number; sun?: number; kind?: number }) {
    this.flush();
    const gl = this.gl;
    let b = this.bgs.get(id);
    if (!b) {
      this.prepare(id);
      b = this.locate(this.building.get(id)!(), ["t", "beat", "loud", "aspect", "seed", "hasCover", "c0", "c1", "c2", "c3", "cover", "mask", "cam", "lamp", "calm", "side", "sunx", "photo", "photoWide", "kind"]);
      this.building.delete(id);
      this.bgs.set(id, b);
    }
    gl.useProgram(b.p);
    gl.bindTexture(gl.TEXTURE_2D, this.coverTex);
    gl.uniform1i(b.u.cover!, 0);
    gl.uniform1i(b.u.mask!, 1);
    gl.uniform1f(b.u.t!, o.t);
    gl.uniform1f(b.u.beat!, o.beat * this.flash);
    gl.uniform1f(b.u.loud!, o.loud);
    gl.uniform1f(b.u.aspect!, this.aspect);
    gl.uniform1f(b.u.seed!, (o.seed % 1000) / 10);
    gl.uniform1f(b.u.hasCover!, this.hasCover ? 1 : 0);
    c.forEach((k, i) => gl.uniform3f(b.u[`c${i}`]!, k[0], k[1], k[2]));
    const cam = o.cam ?? [0, 0, 0];
    gl.uniform3f(b.u.cam!, cam[0], cam[1], cam[2]);
    gl.uniform1f(b.u.lamp!, o.lamp === false ? 0 : 1);
    gl.uniform1f(b.u.calm!, o.steady ? 1 : 0);
    gl.uniform1f(b.u.side!, o.side ?? 1);
    gl.uniform1f(b.u.sunx!, o.sun ?? 0);
    gl.uniform1f(b.u.kind!, o.kind ?? 0);
    gl.uniform1f(b.u.photoWide!, this.photoWide);
    gl.uniform1i(b.u.photo!, 5);
    if (b.u.photo) {
      gl.activeTexture(gl.TEXTURE5);
      gl.bindTexture(gl.TEXTURE_2D, this.photoTex);
      gl.activeTexture(gl.TEXTURE0);
    }
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.bgVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.BLEND);
  }

  private use(p: Program) {
    const gl = this.gl;
    const m = this.view.m;
    gl.useProgram(p.p);
    gl.uniformMatrix4fv(p.u.view!, false, [m[0]!, m[1]!, m[2]!, 0, m[3]!, m[4]!, m[5]!, 0, m[6]!, m[7]!, m[8]!, 0, m[9]!, m[10]!, m[11]!, 1]);
    gl.uniform1f(p.u.dist!, DIST);
    gl.uniform1f(p.u.aspect!, this.aspect);
  }
  private flush() {
    this.flushGlyphs();
    this.flushSolid();
  }
  private flushGlyphs() {
    if (!this.count) return;
    const gl = this.gl;
    this.use(this.glyphProg);
    gl.bindTexture(gl.TEXTURE_2D, this.glyphs.texture);
    gl.uniform1i(this.glyphProg.u.atlas!, 0);
    gl.uniform1f(this.glyphProg.u.size!, ATLAS);
    gl.uniform1f(this.glyphProg.u.reach!, REACH);
    gl.bindVertexArray(this.glyphVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.glyphBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data.subarray(0, this.count * FLOATS));
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
    this.count = 0;
  }
  private flushSolid(p = this.solidProg) {
    if (!this.solidCount) return;
    const gl = this.gl;
    this.use(p);
    if (p === this.coverProg) {
      gl.bindTexture(gl.TEXTURE_2D, this.coverTex);
      gl.uniform1i(p.u.cover!, 0);
      gl.uniform1f(p.u.pix!, this.coverPix);
    }
    gl.bindVertexArray(this.solidVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.solidBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.solid.byteLength, gl.DYNAMIC_DRAW);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.solid.subarray(0, this.solidCount * 7));
    gl.drawArrays(gl.TRIANGLES, 0, this.solidCount);
    this.solidCount = 0;
  }

  /** One letter or picture. `k` is world units per texel; colours run from foot to top. */
  private quad(g: Glyph, xf: Xf, k: number, c0: RGBA, c1: RGBA, alpha: number, bx = 0, by = 0, soft = 0, grow = 0, ring = 0, pix = 0) {
    if (!g.w || alpha <= 0.003) return;
    if (this.solidCount) this.flushSolid();
    if (this.count >= MAX) this.flushGlyphs();
    const m = xf.m;
    const d = this.data;
    let i = this.count++ * FLOATS;
    d[i++] = m[9]!;
    d[i++] = m[10]!;
    d[i++] = m[11]!;
    d[i++] = m[0]! * k;
    d[i++] = m[1]! * k;
    d[i++] = m[2]! * k;
    d[i++] = m[3]! * k;
    d[i++] = m[4]! * k;
    d[i++] = m[5]! * k;
    d[i++] = g.x0;
    d[i++] = g.y0;
    d[i++] = g.w;
    d[i++] = g.h;
    d[i++] = g.u;
    d[i++] = g.v;
    d[i++] = c0[0];
    d[i++] = c0[1];
    d[i++] = c0[2];
    d[i++] = c0[3] * alpha;
    d[i++] = c1[0];
    d[i++] = c1[1];
    d[i++] = c1[2];
    d[i++] = c1[3] * alpha;
    d[i++] = bx;
    d[i++] = by;
    d[i++] = soft;
    d[i++] = grow;
    d[i++] = ring;
    d[i++] = pix;
  }

  measure(text: string, font: FontId): Run {
    return this.glyphs.run(text, font);
  }
  /** Width of `text` when its capitals are 1 unit tall. */
  ratio(text: string, font: FontId, track = 0): number {
    const r = this.measure(text, font);
    return r.width / r.cap + track * Math.max(0, r.glyphs.length - 1);
  }

  /** Draws text centred on `xf`, with capitals `cap` units tall. */
  text(text: string, font: FontId, xf: Xf, cap: number, look: TextLook) {
    const run = this.measure(text, font);
    const k = cap / run.cap;
    const sx = look.stretch ?? 1;
    const n = run.glyphs.length;
    const track = (look.track ?? 0) * cap;
    const total = run.width * k * sx + track * (n - 1);
    const alpha = look.alpha ?? 1;
    const placed: { g: Glyph; at: Xf; a: number; bx: number; by: number }[] = [];
    run.glyphs.forEach(({ g, x, adv }, i) => {
      const p = look.each?.(i, n);
      if (p === null) return;
      const cx = -total / 2 + (x + adv / 2) * k * sx + track * i;
      let at = xf.t(cx + (p?.x ?? 0) * cap, (p?.y ?? 0) * cap, (p?.z ?? 0) * cap);
      if (p?.ry) at = at.ry(p.ry);
      if (p?.rx) at = at.rx(p.rx);
      if (p?.rot) at = at.rz(p.rot);
      const s = p?.scale ?? 1;
      at = at.s(s * sx, s, s).t((-adv / 2) * k, -cap / 2);
      placed.push({ g, at, a: alpha * (p?.alpha ?? 1), bx: ((p?.bx ?? 0) + (look.bx ?? 0)) * run.cap, by: ((p?.by ?? 0) + (look.by ?? 0)) * run.cap });
    });
    const { shadow, depth, outline } = look;
    const soft = (look.soft ?? 0) * REACH;
    const grow = (look.grow ?? 0) * REACH;
    const ring = (look.ring ?? 0) * REACH;
    const pix = (look.pix ?? 0) * run.cap;
    if (shadow) {
      for (const q of placed) {
        this.quad(q.g, q.at.t(shadow.dx * cap, shadow.dy * cap, -0.01), k, shadow.color, shadow.color, q.a, q.bx, q.by, shadow.soft * REACH, (shadow.grow ?? 0) * REACH);
      }
    }
    if (depth) {
      const steps = depth.steps ?? 12;
      for (let s = steps; s >= 1; s--) {
        const u = s / steps;
        const c: RGBA = [0, 1, 2, 3].map((j) => depth.near[j]! + (depth.far[j]! - depth.near[j]!) * u) as unknown as RGBA;
        const o = depth.amount * cap * u;
        for (const q of placed) this.quad(q.g, q.at.t(o * (depth.dx ?? 0), o * (depth.dy ?? 0), -o), k, c, c, q.a, q.bx, q.by, 0, grow, 0, pix);
      }
    }
    if (outline) for (const q of placed) this.quad(q.g, q.at, k, outline.color, outline.color, q.a, q.bx, q.by, 0, outline.width * REACH);
    for (const q of placed) this.quad(q.g, q.at, k, look.color, look.top ?? look.color, q.a, q.bx, q.by, soft, grow, ring, pix);
  }

  /** Draws a picture centred on `xf`, `size` units tall. */
  icon(name: keyof typeof ICONS, xf: Xf, size: number, look: Omit<TextLook, "each" | "track" | "stretch">) {
    const g = this.glyphs.icon(name);
    const k = size / g.adv;
    const at = xf.t(-size / 2, -size / 2);
    const a = look.alpha ?? 1;
    const bx = (look.bx ?? 0) * g.adv;
    const by = (look.by ?? 0) * g.adv;
    const { shadow, depth, outline } = look;
    if (shadow) this.quad(g, at.t(shadow.dx * size, shadow.dy * size), k, shadow.color, shadow.color, a, bx, by, shadow.soft * REACH, (shadow.grow ?? 0) * REACH);
    if (depth) {
      const steps = depth.steps ?? 8;
      for (let s = steps; s >= 1; s--) {
        const o = (depth.amount * size * s) / steps;
        this.quad(g, at.t(o * (depth.dx ?? 0), o * (depth.dy ?? 0), -o), k, depth.far, depth.near, a, bx, by, 0, outline ? outline.width * REACH : 0);
      }
    }
    if (outline) this.quad(g, at, k, outline.color, outline.color, a, bx, by, 0, outline.width * REACH);
    this.quad(g, at, k, look.color, look.top ?? look.color, a, bx, by, (look.soft ?? 0) * REACH, (look.grow ?? 0) * REACH, (look.ring ?? 0) * REACH, (look.pix ?? 0) * g.adv);
  }

  /** A tiny diamond of light. Written straight into the buffer, because thousands are drawn per frame. */
  speck(x: number, y: number, z: number, s: number, c: RGBA) {
    if (this.count) this.flushGlyphs();
    if (this.solidCount + 6 > MAX_SOLID) this.flushSolid();
    const d = this.solid;
    let i = this.solidCount * 7;
    for (let k = 0; k < 6; k++) {
      const e = SPECK[k]!;
      d[i++] = x + e[0] * s;
      d[i++] = y + e[1] * s;
      d[i++] = z;
      d[i++] = c[0];
      d[i++] = c[1];
      d[i++] = c[2];
      d[i++] = c[3];
    }
    this.solidCount += 6;
  }

  /** A soft round light: full colour in the middle, nothing at the edge. */
  glow(xf: Xf, r: number, color: RGBA) {
    const pts: [number, number][] = [[0, 0]];
    for (let i = 0; i <= 30; i++) pts.push([Math.cos((i / 30) * 6.2832) * r, Math.sin((i / 30) * 6.2832) * r]);
    const edge: RGBA = [color[0], color[1], color[2], 0];
    const mid: RGBA = [color[0], color[1], color[2], color[3] * 0.36];
    const inner = pts.map(([x, y]) => [x * 0.42, y * 0.42] as const);
    this.poly(inner, xf, color, mid);
    const a = pts.map(([x, y]) => xf.point(x, y));
    const b = inner.map(([x, y]) => xf.point(x, y));
    for (let i = 1; i < a.length - 1; i++) for (const [p, c] of [[b[i]!, mid], [a[i]!, edge], [a[i + 1]!, edge], [b[i]!, mid], [a[i + 1]!, edge], [b[i + 1]!, mid]] as const) this.vert(p, c);
  }

  private vert(p: readonly number[], c: readonly number[]) {
    if (this.count) this.flushGlyphs();
    if (this.solidCount >= MAX_SOLID) this.flushSolid();
    const i = this.solidCount++ * 7;
    this.solid[i] = p[0]!;
    this.solid[i + 1] = p[1]!;
    this.solid[i + 2] = p[2]!;
    for (let j = 0; j < 4; j++) this.solid[i + 3 + j] = c[j]!;
  }
  /** Filled shape, fanned from its first point. `rim` colours every other point, for a gradient outwards. */
  poly(points: readonly (readonly [number, number])[], xf: Xf, color: RGBA, rim: RGBA = color) {
    const w = points.map(([x, y]) => xf.point(x, y));
    for (let i = 1; i < w.length - 1; i++) {
      this.vert(w[0]!, color);
      this.vert(w[i]!, rim);
      this.vert(w[i + 1]!, rim);
    }
  }
  disc(xf: Xf, r: number, color: RGBA, sides = 28) {
    this.poly(Array.from({ length: sides }, (_, i) => [Math.cos((i / sides) * 6.2832) * r, Math.sin((i / sides) * 6.2832) * r] as const), xf, color);
  }
  /** A pen stroke along `pts`, drawn from fraction `a` to `b`, thinner at both ends. */
  stroke(pts: readonly (readonly [number, number])[], xf: Xf, width: number, color: RGBA, a = 0, b = 1) {
    const n = pts.length - 1;
    if (b <= a || n < 1) return;
    const at = (u: number): [number, number] => {
      const f = Math.min(n - 1e-6, Math.max(0, u * n));
      const i = Math.floor(f);
      const p = pts[i]!;
      const q = pts[i + 1]!;
      return [p[0] + (q[0] - p[0]) * (f - i), p[1] + (q[1] - p[1]) * (f - i)];
    };
    const steps = Math.max(2, Math.ceil(n * (b - a)) * 2);
    let prev: [number[], number[]] | null = null;
    for (let i = 0; i <= steps; i++) {
      const u = a + ((b - a) * i) / steps;
      const p = at(u);
      const q = at(Math.min(1, u + 0.004));
      const o = at(Math.max(0, u - 0.004));
      const dx = q[0] - o[0];
      const dy = q[1] - o[1];
      const len = Math.hypot(dx, dy) || 1;
      const taper = 0.35 + 0.65 * Math.min(1, Math.min(i, steps - i) / (steps * 0.18));
      const wx = ((-dy / len) * width * taper) / 2;
      const wy = ((dx / len) * width * taper) / 2;
      const e: [number[], number[]] = [xf.point(p[0] + wx, p[1] + wy), xf.point(p[0] - wx, p[1] - wy)];
      if (prev) for (const v of [prev[0], prev[1], e[0], prev[1], e[1], e[0]]) this.vert(v, color);
      prev = e;
    }
  }
  /** The album cover as a flat square card. */
  coverCard(xf: Xf, size: number, alpha = 1, pixels = 0) {
    if (!this.hasCover) return;
    this.flush();
    const h = size / 2;
    const v = ([x, y]: readonly [number, number]) => this.vert(xf.point(x * h, y * h), [(x + 1) / 2, (y + 1) / 2, alpha, 0]);
    ([[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const).forEach(v);
    this.coverPix = pixels;
    this.flushSolid(this.coverProg);
  }
  private coverPix = 0;

  dispose() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
