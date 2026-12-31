import { clamp, hash, rand } from "./math.ts";

/** sRGB plus alpha, each 0..1. */
export type RGBA = readonly [number, number, number, number];

const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGam = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

function oklabToLin(L: number, a: number, b: number): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** Perceptual colour: lightness 0..1, chroma 0..~0.37, hue in degrees. Chroma is reduced until the screen can show it. */
export function lch(L: number, C: number, h: number, alpha = 1): RGBA {
  const r = (h * Math.PI) / 180;
  let c = C;
  let rgb = oklabToLin(L, c * Math.cos(r), c * Math.sin(r));
  for (let i = 0; i < 24 && rgb.some((v) => v < -0.0005 || v > 1.0005); i++) {
    c *= 0.93;
    rgb = oklabToLin(L, c * Math.cos(r), c * Math.sin(r));
  }
  return [toGam(clamp(rgb[0])), toGam(clamp(rgb[1])), toGam(clamp(rgb[2])), alpha];
}
/** The brightest, most saturated version of a hue that still reads as a light surface. */
export function loud(h: number): RGBA {
  let best = lch(0.88, 0.3, h);
  let score = -1;
  for (let L = 0.9; L >= 0.68; L -= 0.02) {
    const r = (h * Math.PI) / 180;
    let c = 0.3;
    while (c > 0.02 && oklabToLin(L, c * Math.cos(r), c * Math.sin(r)).some((v) => v < -0.0005 || v > 1.0005)) c -= 0.005;
    const s = c - (0.9 - L) * 0.16;
    if (s > score) [score, best] = [s, lch(L, c, h)];
  }
  return best;
}
/** Dark yellows look like mud, so night scenes move them to the nearest hue that stays clean. */
export function night(h: number): number {
  const x = ((h % 360) + 360) % 360;
  if (x < 62 || x > 142) return x;
  return x < 96 ? 48 : 158;
}
export const luma = (c: RGBA) => 0.2126 * toLin(c[0]) + 0.7152 * toLin(c[1]) + 0.0722 * toLin(c[2]);
export const fade = (c: RGBA, a: number): RGBA => [c[0], c[1], c[2], c[3] * a];
export const mix = (a: RGBA, b: RGBA, t: number): RGBA => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
  a[3] + (b[3] - a[3]) * t,
];

export interface Palette {
  /** Main and second hue of the cover, in degrees. */
  h1: number;
  h2: number;
  /** A third colour, for skies and horizons. */
  h3?: number;
  /** 0..1: how colourful the cover is. */
  vivid: number;
  /** Average lightness of the cover. */
  light: number;
  /** The cover is black and white, or close to it. */
  mono?: boolean;
}

export function paletteFromPixels(px: Uint8ClampedArray, seed: number): Palette {
  const bins = new Float64Array(36);
  let sumL = 0;
  let sumC = 0;
  let n = 0;
  for (let i = 0; i < px.length; i += 4) {
    const r = toLin(px[i]! / 255);
    const g = toLin(px[i + 1]! / 255);
    const b = toLin(px[i + 2]! / 255);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
    const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
    const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    const C = Math.hypot(A, B);
    sumL += L;
    sumC += C;
    n++;
    // Near-black and near-white pixels carry colour nobody can see.
    const seen = clamp((L - 0.18) * 5) * clamp((0.98 - L) * 8);
    bins[Math.floor((((Math.atan2(B, A) * 180) / Math.PI + 360) % 360) / 10)]! += C * C * seen;
  }
  const soft = Array.from(bins, (v, i) => v + 0.6 * (bins[(i + 1) % 36]! + bins[(i + 35) % 36]!));
  const total = bins.reduce((a, b) => a + b, 0);
  // A black and white cover gets a hue to lean on, but almost no colour.
  if (!n || total / n < 0.0004) return { ...fallbackPalette(seed, n ? sumL / n : 0.4, 0.16), mono: n > 0 };
  const i1 = soft.indexOf(Math.max(...soft));
  const h1 = i1 * 10 + 5;
  const far = soft.map((v, i) => {
    const d = Math.min(Math.abs(i - i1), 36 - Math.abs(i - i1)) * 10;
    return d >= 45 ? v : 0;
  });
  const top2 = Math.max(...far);
  // One-colour covers stay in their family instead of borrowing a colour that is not there.
  const own = top2 > soft[i1]! * 0.05;
  const h2 = own ? far.indexOf(top2) * 10 + 5 : (h1 + (rand(seed, 7) < 0.5 ? 34 : 326)) % 360;
  const apart = (a: number, b: number) => Math.abs((((a - b) % 360) + 540) % 360 - 180);
  const rest = soft.map((v, i) => (apart(i * 10 + 5, h1) >= 25 && apart(i * 10 + 5, h2) >= 25 ? v : 0));
  const top3 = Math.max(...rest);
  const h3 = top3 > soft[i1]! * 0.03 ? rest.indexOf(top3) * 10 + 5 : toward(h1, h2, own ? 0.5 : -1);
  return { h1, h2, h3, vivid: clamp((sumC / n) * 9, 0.3, 1), light: sumL / n };
}

/** Used when there is no cover, or it is black and white. */
export function fallbackPalette(seed: number, light = 0.4, vivid = 0.8): Palette {
  const h1 = Math.floor(rand(seed, 3) * 360);
  return { h1, h2: (h1 + 130 + rand(seed, 4) * 100) % 360, h3: (h1 + 40) % 360, vivid, light };
}
/** The hue `k` of the way from one to another, the short way round. */
export const toward = (from: number, to: number, k: number) => (((turn(from, to, k) % 360) + 360) % 360);
const turn = (from: number, to: number, k: number) => from + ((((to - from) % 360) + 540) % 360 - 180) * k;
/** Moves a palette towards a hue, by `k` from 0 to 1. The second colour follows at a distance. */
export function steer(p: Palette, hue: number, k: number, second = hue + 150): Palette {
  if (k <= 0) return p;
  const wrap = (h: number) => ((h % 360) + 360) % 360;
  return { ...p, h1: wrap(turn(p.h1, hue, k)), h2: wrap(turn(p.h2, second, k)), h3: wrap(turn(p.h3 ?? p.h1, hue + 30, k)), vivid: p.vivid + (Math.max(p.vivid, 0.85) - p.vivid) * k };
}
export const paletteFor = (id: string) => fallbackPalette(hash(id));

/** The same three colours in other roles, so a chorus is not lit like its verse and a bridge like neither. */
export function recast(p: Palette, role: number): Palette {
  const h3 = p.h3 ?? toward(p.h1, p.h2, 0.5);
  if (role === 1) return { ...p, h1: p.h2, h2: p.h1, h3 };
  if (role === 2) return { ...p, h1: h3, h2: p.h2, h3: p.h1 };
  return p;
}
