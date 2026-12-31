import type { Palette } from "../engine/color.ts";
import type { FontId } from "../engine/glyphs.ts";
import { joinsUp } from "../engine/lyrics.ts";
import { TAU, clamp, inCubic, outCubic, prog, wobble } from "../engine/math.ts";
import type { Pose, Renderer } from "../engine/renderer.ts";
import type { Analysis, Edit, Scene, Shot, StyleId, Track, Word } from "../engine/types.ts";

export interface Frame {
  r: Renderer;
  /** Position in the lyrics. Same as the song position unless the timing was nudged. */
  t: number;
  /** Position in the sound. */
  song: number;
  edit: Edit;
  scene: Scene;
  track: Track;
  pal: Palette;
  analysis: Analysis;
  /** 1 on a beat, falling to 0. */
  beat: number;
  /** 0..1 loudness right now. */
  loud: number;
  /** How much shake and punch: 0.3 calm, 1 normal, 1.8 wild. */
  motion: number;
  /** Avoid sudden brightness changes. */
  steady: boolean;
  /** How much of a place's natural colour this song's grade keeps. */
  insist: number;
}
/** Every style is a pure function of the song position, so pausing and seeking always look right. */
export interface Style {
  id: StyleId;
  name: string;
  draw(f: Frame): void;
  /** Prepares this shot's letters one piece at a time, ahead of when they are needed. */
  warm(r: Renderer, shot: Shot, edit: Edit): Iterable<unknown>;
}
export function* warmWords(r: Renderer, shot: Shot, fonts: FontId[], upper = false) {
  for (const w of shot.words) {
    for (const font of fonts) yield r.measure(show(w, upper), font);
  }
}

/** How long a finished shot takes to leave. It overlaps the next one. */
export const EXIT = 0.32;
export function live(scene: Scene, t: number, exit = EXIT): { shot: Shot; age: number; out: number }[] {
  const res = [];
  for (const shot of scene.shots) {
    if (shot.start > t || shot.end + exit <= t) continue;
    res.push({ shot, age: t - shot.start, out: prog(t, shot.end, exit) });
  }
  return res;
}

/** Text as shown: trailing commas and full stops look like dirt at poster size. */
export const show = (w: Word, upper = false) => {
  const s = w.text.replace(/[,.;:]+$/u, "") || w.text;
  return upper ? s.toLocaleUpperCase() : s;
};

export interface Placed {
  word: Word;
  text: string;
  /** Centre of the word, relative to the centre of the row. */
  x: number;
  width: number;
}
export interface Row {
  items: Placed[];
  cap: number;
  width: number;
}
/** Sets words on one line at the largest size that fits. */
export function row(r: Renderer, words: Word[], font: FontId, maxW: number, maxCap: number, o: { upper?: boolean; gap?: number; track?: number } = {}): Row {
  const gap = o.gap ?? 0.42;
  const texts = words.map((w) => show(w, o.upper));
  const ratios = texts.map((s) => r.ratio(s, font, o.track));
  const total = ratios.reduce((a, b) => a + b, 0) + gap * (words.length - 1);
  const cap = Math.min(maxCap, maxW / total);
  let x = (-total * cap) / 2;
  const items = words.map((word, i) => {
    const width = ratios[i]! * cap;
    const item = { word, text: texts[i]!, x: x + width / 2, width };
    x += width + gap * cap;
    return item;
  });
  return { items, cap, width: total * cap };
}

/** Splits words into rows of similar length, giving a heavy word its own row when it can. */
export function rows(words: Word[], max: number): Word[][] {
  if (words.length <= 1 || max <= 1) return [words];
  const len = (ws: Word[]) => ws.reduce((a, w) => a + w.text.length + 1, 0);
  let best: Word[][] = [words];
  let bestScore = Infinity;
  const go = (from: number, acc: Word[][]) => {
    if (from === words.length) {
      const lens = acc.map(len);
      const spread = Math.max(...lens) - Math.min(...lens);
      const solo = acc.some((a) => a.length === 1 && a[0]!.weight > 0.6) ? 3 : 0;
      // A lone "a" or "I" on its own row looks like a mistake.
      const stray = acc.length > 1 && acc.some((a) => len(a) <= 3) ? 6 : 0;
      const score = Math.max(...lens) * 1.4 + spread * 0.25 + acc.length * 1.5 - solo + stray;
      if (score < bestScore) [best, bestScore] = [acc, score];
      return;
    }
    if (acc.length === max) return;
    for (let to = from + 1; to <= words.length; to++) go(to, [...acc, words.slice(from, to)]);
  };
  go(0, []);
  return best;
}

/** When letter `i` of `n` should appear, spread over the first part of the word. */
export function letterAt(w: Word, i: number, n: number, share = 0.6, cap = 0.3): number {
  return w.start - 0.05 + (Math.min(cap, (w.end - w.start) * share) * i) / Math.max(1, n);
}
/** Where a letter goes while its word acts out its meaning. Offsets are in cap-heights. */
function acting(w: Word, t: number, i: number, n: number, k: number): Pose {
  const age = t - w.start;
  const mid = i - (n - 1) / 2;
  // Give people time to read a word before it falls apart.
  const after = Math.max(w.end, w.start + 0.45) + i * 0.035;
  switch (w.act) {
    case "slam":
      return { scale: 1 + 0.9 * (1 - outCubic(prog(age, 0, 0.2))) * Math.min(1.2, k) };
    case "fall": {
      const p = prog(t, after, 0.9);
      return { y: -4.2 * inCubic(p), rot: (i % 2 ? 1 : -1) * p * 0.9, alpha: 1 - prog(p, 0.6, 0.4) };
    }
    case "rise":
      return { y: 0.5 * outCubic(prog(t, w.start + 0.1 + i * 0.05, 1.3)) };
    case "shake": {
      const a = 0.075 * k * (1 - 0.6 * prog(age, 0.4, 1.4));
      return { x: wobble(i * 3 + 1, t * 26) * a, y: wobble(i * 3 + 2, t * 26) * a, rot: wobble(i * 3, t * 20) * a * 0.8 };
    }
    case "grow":
      return { scale: 1 + 0.15 * outCubic(prog(age, 0, Math.max(0.5, w.end - w.start))), x: mid * 0.07 * outCubic(prog(age, 0, 0.6)) };
    case "scatter": {
      const p = outCubic(prog(t, after - i * 0.035, 0.8));
      return { x: mid * 0.55 * p, y: wobble(i + 11, 0.5) * 0.9 * p, rot: wobble(i + 5, 0.5) * 1.1 * p };
    }
    case "wave":
      return { y: Math.sin(age * 5.5 - i * 0.8) * 0.16 * prog(age, 0, 0.3) };
    case "spin":
      return { ry: (1 - outCubic(prog(t, w.start + i * 0.03, 0.75))) * TAU };
    case "whisper":
      return { scale: 0.8, alpha: 0.62, x: -mid * 0.1 };
    default:
      return {};
  }
}
/** Adds a word's acting to the way a style already moves its letters. */
export function acted(f: Frame, w: Word, base: (i: number, n: number) => Pose | null = () => ({})): (i: number, n: number) => Pose | null {
  if (!w.act) return base;
  return (i, n) => {
    const p = base(i, n);
    if (!p) return p;
    const a = acting(w, f.t, i, n, f.steady ? 0.15 : f.motion);
    const add = (k: "x" | "y" | "z" | "rot" | "rx" | "ry" | "bx" | "by") => (p[k] ?? 0) + (a[k] ?? 0);
    return {
      x: add("x"), y: add("y"), z: add("z"), rot: add("rot"), rx: add("rx"), ry: add("ry"), bx: add("bx"), by: add("by"),
      scale: (p.scale ?? 1) * (a.scale ?? 1),
      alpha: (p.alpha ?? 1) * (a.alpha ?? 1),
    };
  };
}
export const actPose = (f: Frame, w: Word, i: number, n: number): Pose => acted(f, w)(i, n) ?? {};
export const splits = (s: string) => !joinsUp(s);
export const wide = (r: Renderer) => clamp(r.aspect, 0.6, 2.4);
