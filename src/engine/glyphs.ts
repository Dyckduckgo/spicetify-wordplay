import { ICONS } from "../generated/icons.ts";
import { joinsUp } from "./lyrics.ts";

// Every letter is stored as a "distance to the edge" picture, which stays sharp at any size and
// gives outlines, glows and soft shadows for free.

export const EM = 168;
/** How far, in texels, the distance field reaches either side of an edge. */
export const REACH = 26;
const PAD = REACH + 3;
export const ATLAS = 4096;

export type FontId = "block" | "slant" | "script" | "tower" | "poster" | "wide" | "foggy" | "tube" | "sign" | "vow" | "pixel" | "tall" | "comic" | "typed" | "gothic" | "filmi" | "retro";
const SYSTEM = `"Segoe UI", "Helvetica Neue", "Noto Sans", "Nirmala UI", "Kohinoor Devanagari", "PingFang SC", "Microsoft YaHei", sans-serif`;
const FONTS: Record<FontId, string> = {
  block: `400 ${EM}px "WP Block", "Arial Black", ${SYSTEM}`,
  slant: `italic 900 ${EM}px "WP Slant", ${SYSTEM}`,
  script: `400 ${EM}px "WP Script", "Snell Roundhand", "Segoe Script", ${SYSTEM}`,
  tower: `400 ${EM}px "WP Tower", Didot, Georgia, ${SYSTEM}`,
  poster: `italic 400 ${EM}px "WP Poster", "WP Rozha", Georgia, ${SYSTEM}`,
  wide: `900 ${EM}px "WP Wide", "Arial Black", ${SYSTEM}`,
  foggy: `400 ${EM}px "WP Foggy", "Segoe Print", "Bradley Hand", ${SYSTEM}`,
  tube: `400 ${EM}px "WP Tube", ${SYSTEM}`,
  sign: `400 ${EM}px "WP Sign", "Snell Roundhand", ${SYSTEM}`,
  vow: `400 ${EM}px "WP Vow", "WP Yatra", "Snell Roundhand", ${SYSTEM}`,
  pixel: `600 ${EM}px "WP Pixel", monospace, ${SYSTEM}`,
  tall: `400 ${EM}px "WP Tall", "WP Rozha", Impact, "Arial Narrow", ${SYSTEM}`,
  typed: `400 ${EM}px "WP Typed", "Courier New", ${SYSTEM}`,
  gothic: `400 ${EM}px "WP Gothic", "WP Rozha", ${SYSTEM}`,
  filmi: `400 ${EM}px "WP Filmi", "WP Rozha", ${SYSTEM}`,
  retro: `400 ${EM}px "WP Retro", "WP Rozha", ${SYSTEM}`,
  comic: `400 ${EM}px "WP Comic", Impact, "Comic Sans MS", ${SYSTEM}`,
};
/** Light by design, so other scripts keep their normal weight in them. */
const LIGHT: ReadonlySet<FontId> = new Set(["foggy", "tube", "sign", "vow"]);
/** Letters our own fonts can draw. Anything else falls back to a heavy system font. */
const OURS = /^[\u0000-\u00ff\u2013-\u2026\u20ac]*$/;

export interface Glyph {
  /** Box relative to the pen, in texels, y up. */
  x0: number;
  y0: number;
  w: number;
  h: number;
  /** Atlas position. */
  u: number;
  v: number;
  adv: number;
  /** Evenly spaced points inside the letter, measured from the box's lower left corner. */
  dots?: [number, number][];
}
export interface Run {
  glyphs: { g: Glyph; x: number; adv: number }[];
  width: number;
  cap: number;
}

export class GlyphAtlas {
  private readonly gl: WebGL2RenderingContext;
  readonly texture: WebGLTexture;
  private readonly glyphs = new Map<string, Glyph>();
  private readonly runs = new Map<string, Run>();
  private readonly caps = new Map<FontId, number>();
  private readonly ctx: CanvasRenderingContext2D;
  private x = 1;
  private y = 1;
  private row = 0;
  /** Set when the sheet filled up. The renderer clears it between frames, never during one. */
  full = false;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, ATLAS, ATLAS);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    const c = document.createElement("canvas");
    this.ctx = c.getContext("2d", { willReadFrequently: true })!;
  }

  reset() {
    this.glyphs.clear();
    this.runs.clear();
    this.x = this.y = 1;
    this.row = 0;
    this.full = false;
  }

  run(text: string, font: FontId): Run {
    const key = `${font}|${text}`;
    let run = this.runs.get(key);
    if (run) return run;
    const ctx = this.ctx;
    ctx.font = FONTS[font];
    ctx.fontKerning = "normal";
    const cap = this.cap(font);
    if (joinsUp(text)) {
      const g = this.glyph(text, font);
      run = { glyphs: [{ g, x: 0, adv: g.adv }], width: g.adv, cap };
    } else {
      const chars = [...text.normalize("NFC")];
      const glyphs: Run["glyphs"] = [];
      let prefix = "";
      let x = 0;
      for (const ch of chars) {
        ctx.font = FONTS[font];
        prefix += ch;
        const end = ctx.measureText(prefix).width;
        glyphs.push({ g: this.glyph(ch, font), x, adv: end - x });
        x = end;
      }
      run = { glyphs, width: x, cap };
    }
    this.runs.set(key, run);
    return run;
  }

  icon(name: keyof typeof ICONS): Glyph {
    const key = `icon|${name}`;
    let g = this.glyphs.get(key);
    if (!g) {
      const size = EM * 1.5;
      g = this.raster(key, size, size, 0, size, size, (ctx) => {
        ctx.scale(size / 256, size / 256);
        ctx.translate(0, -256);
        ctx.fill(new Path2D(ICONS[name]));
      });
    }
    return g;
  }

  private cap(font: FontId): number {
    let c = this.caps.get(font);
    if (!c) {
      this.ctx.font = FONTS[font];
      c = this.ctx.measureText("H").actualBoundingBoxAscent || EM * 0.7;
      this.caps.set(font, c);
    }
    return c;
  }

  private glyph(ch: string, font: FontId): Glyph {
    const key = `${font}|${ch}`;
    const hit = this.glyphs.get(key);
    if (hit) return hit;
    const ctx = this.ctx;
    const style = OURS.test(ch) || LIGHT.has(font) ? FONTS[font] : FONTS[font].replace(/\b400\b/, "800");
    ctx.font = style;
    const m = ctx.measureText(ch);
    const left = Math.ceil(Math.max(0, m.actualBoundingBoxLeft));
    const right = Math.ceil(Math.max(1, m.actualBoundingBoxRight));
    const up = Math.ceil(Math.max(1, m.actualBoundingBoxAscent));
    const down = Math.ceil(Math.max(0, m.actualBoundingBoxDescent));
    return this.raster(key, left + right, up + down, left, up, m.width, (c) => {
      c.font = style;
      c.fillText(ch, 0, 0);
    });
  }

  private raster(key: string, iw: number, ih: number, left: number, up: number, adv: number, draw: (c: CanvasRenderingContext2D) => void): Glyph {
    const w = Math.min(ATLAS - 2, Math.ceil(iw) + PAD * 2);
    const h = Math.min(ATLAS - 2, Math.ceil(ih) + PAD * 2);
    const ctx = this.ctx;
    const cv = ctx.canvas;
    if (cv.width < w || cv.height < h) {
      cv.width = Math.max(cv.width, w);
      cv.height = Math.max(cv.height, h);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#fff";
    ctx.textBaseline = "alphabetic";
    ctx.translate(PAD + left, PAD + up);
    draw(ctx);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const field = distanceField(ctx.getImageData(0, 0, w, h).data, w, h);

    if (this.x + w + 1 > ATLAS) {
      this.x = 1;
      this.y += this.row + 1;
      this.row = 0;
    }
    if (this.y + h + 1 > ATLAS) {
      this.full = true;
      return { x0: 0, y0: 0, w: 0, h: 0, u: 0, v: 0, adv };
    }
    const g: Glyph = { x0: -PAD - left, y0: up + PAD - h, w, h, u: this.x, v: this.y, adv };
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, this.x, this.y, w, h, gl.RED, gl.UNSIGNED_BYTE, field);
    this.x += w + 1;
    this.row = Math.max(this.row, h);
    if (key.startsWith("wide|")) {
      g.dots = [];
      for (let y = 2; y < h; y += 5) for (let x = 2; x < w; x += 5) if (field[y * w + x]! > 140) g.dots.push([x, h - y]);
    }
    this.glyphs.set(key, g);
    return g;
  }
}

const INF = 1e20;
/** Exact Euclidean distance transform (Felzenszwalb and Huttenlocher), using edge softness for sub-pixel accuracy. */
export function distanceField(rgba: Uint8ClampedArray, w: number, h: number): Uint8Array {
  const n = w * h;
  const outer = new Float64Array(n);
  const inner = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = rgba[i * 4 + 3]! / 255;
    if (a === 0) outer[i] = INF;
    else if (a === 1) inner[i] = INF;
    else {
      const d = 0.5 - a;
      outer[i] = d > 0 ? d * d : 0;
      inner[i] = d < 0 ? d * d : 0;
    }
  }
  const size = Math.max(w, h);
  const f = new Float64Array(size);
  const z = new Float64Array(size + 1);
  const v = new Uint16Array(size);
  for (const grid of [outer, inner]) {
    for (let x = 0; x < w; x++) edt(grid, x, w, h, f, v, z);
    for (let y = 0; y < h; y++) edt(grid, y * w, 1, w, f, v, z);
  }
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const d = Math.sqrt(inner[i]!) - Math.sqrt(outer[i]!);
    out[i] = Math.max(0, Math.min(255, Math.round(127.5 + (d / REACH) * 127.5)));
  }
  return out;
}
function edt(grid: Float64Array, offset: number, stride: number, len: number, f: Float64Array, v: Uint16Array, z: Float64Array) {
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  f[0] = grid[offset]!;
  for (let q = 1, k = 0, s = 0; q < len; q++) {
    f[q] = grid[offset + q * stride]!;
    const q2 = q * q;
    do {
      const r = v[k]!;
      s = (f[q]! - f[r]! + q2 - r * r) / (q - r) / 2;
    } while (s <= z[k]! && --k > -1);
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  for (let q = 0, k = 0; q < len; q++) {
    while (z[k + 1]! < q) k++;
    const r = v[k]!;
    grid[offset + q * stride] = f[r]! + (q - r) * (q - r);
  }
}
