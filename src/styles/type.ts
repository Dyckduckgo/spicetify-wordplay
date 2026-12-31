import { type RGBA, fade, lch, mix, toward } from "../engine/color.ts";
import type { FontId } from "../engine/glyphs.ts";
import { type Entrance, type Voice, WORLDS } from "../engine/identity.ts";
import { Xf, clamp, inCubic, outBack, outCubic, outExpo, prog, rand, range } from "../engine/math.ts";
import type { Pose, Renderer } from "../engine/renderer.ts";
import type { Shot, Word } from "../engine/types.ts";
import { type Frame, acted, letterAt, rows, show } from "./common.ts";

interface Face {
  font: FontId;
  upper?: boolean;
  /** Between words, and between rows, in cap-heights. */
  gap: number;
  lead: number;
  track?: number;
  /** Size next to the poster face, so all of them look equally large. */
  size: number;
  grow?: number;
  /** A second face for the words that matter. */
  key?: { font: FontId; size: number; upper?: boolean };
}
const FACES: Record<Voice, Face> = {
  poster: { font: "tall", upper: true, gap: 0.3, lead: 0.24, track: 0.03, size: 1 },
  wide: { font: "wide", gap: 0.5, lead: 0.5, size: 0.72 },
  serif: { font: "poster", gap: 0.36, lead: 0.48, size: 0.9 },
  block: { font: "block", upper: true, gap: 0.36, lead: 0.26, track: -0.015, size: 0.86 },
  hand: { font: "foggy", gap: 0.55, lead: 0.42, size: 1.2, grow: 0.17 },
  duet: { font: "tall", upper: true, gap: 0.4, lead: 0.62, track: 0.09, size: 0.56, key: { font: "vow", size: 1.7 } },
  typewriter: { font: "typed", gap: 0.6, lead: 0.7, size: 0.8 },
  gothic: { font: "gothic", gap: 0.34, lead: 0.36, size: 1.04 },
  filmi: { font: "filmi", gap: 0.34, lead: 0.4, size: 0.84 },
  retro: { font: "retro", upper: true, gap: 0.42, lead: 0.42, size: 0.8 },
};
/** Words worth the second face: heavy ones, but never small words. */
const isKey = (w: Word) => w.weight > 0.55 && w.mean !== "-";
const faceOf = (v: Voice, w: Word, solo: boolean) => {
  const f = FACES[v];
  return f.key && (isKey(w) || solo) ? { font: f.key.font, size: f.key.size, upper: !!f.key.upper } : { font: f.font, size: 1, upper: !!f.upper };
};

/** The song's own lettering: one voice for verses, another for hooks. */
export function voiceOf(f: Frame): Voice {
  const v = f.edit.voices;
  return v[f.scene.kind === "chorus" && v.length > 1 ? 1 : 0] ?? "poster";
}
export function* warmType(r: Renderer, s: Shot, voices: readonly Voice[]) {
  for (const v of voices) for (const w of s.words) {
    const a = faceOf(v, w, s.words.length === 1);
    yield r.measure(show(w, a.upper), a.font);
  }
}

/** Movements in which words leave the way they came, or the way that answers it. */
const EXIT: Record<Entrance, "up" | "down" | "side" | "shrink" | "blur" | "apart"> = { rise: "up", drop: "down", slam: "shrink", type: "blur", cascade: "up", flip: "up", slide: "side", focus: "blur", swing: "down", stretch: "side", gather: "apart", wave: "blur" };
/** Fast, heavy music gets the hard ones; quiet songs the soft ones. */
const HARD = new Set<Entrance>(["slam", "drop", "slide", "swing", "flip"]);
export function entranceOf(f: Frame, s: Shot): Entrance {
  const set = WORLDS[f.edit.identity.world].entrances as readonly Entrance[];
  const push = (f.scene.energy ?? f.edit.identity.energy) * 0.7 + s.intensity * 0.3;
  const fitting = set.filter((e) => (push > 0.62 ? HARD.has(e) : push < 0.35 ? !HARD.has(e) : true));
  // The same movement never comes twice in a row.
  const list = fitting.length > 1 ? fitting : set;
  return list[(s.index + Math.floor(rand(f.scene.seed, 21) * list.length)) % list.length]!;
}

interface Move {
  at: Xf;
  alpha: number;
  soft?: number;
  stretch?: number;
  track?: number;
  bx?: number;
  by?: number;
  each?: (i: number, n: number) => Pose | null;
}
/** Where a word is `age` seconds after it is due. Distances are in cap-heights. */
function move(e: Entrance, at: Xf, h: number, age: number, w: Word, t: number, seed: number, dir: number, k: number): Move {
  const q = (d: number, from = 0) => prog(age, from, d);
  const shown = q(0.12);
  switch (e) {
    case "rise": {
      const p = outExpo(q(0.42));
      return { at: at.t(0, (1 - p) * -h * 0.6).rx((1 - p) * -0.7), alpha: shown, by: (1 - p) * 0.5 };
    }
    case "drop": {
      const p = q(0.5);
      const b = p < 1 ? 1 - Math.abs(Math.cos(p * 7.5)) * (1 - p) ** 1.6 : 1;
      return { at: at.t(0, (1 - b) * h * 1.7).rz((1 - b) * 0.16 * dir), alpha: shown, by: (1 - outCubic(p)) * 0.45 };
    }
    case "slam": {
      const p = outExpo(q(0.26));
      return { at: at.s(1 + (1 - p) * 1.7 * k).rz((1 - p) * 0.1 * dir), alpha: shown, soft: (1 - p) * 0.4 };
    }
    case "type":
      return { at, alpha: 1, each: (i, n) => (t < letterAt(w, i, n, 0.75, 0.4) ? null : {}) };
    case "cascade":
      return { at, alpha: 1, each: (i, n) => { const p = prog(t, letterAt(w, i, n, 0.6, 0.32), 0.36); return p <= 0 ? null : { y: (1 - outBack(p, 1.6)) * -0.85, alpha: Math.min(1, p * 3), rot: (1 - outCubic(p)) * 0.25 }; } };
    case "flip":
      return { at, alpha: 1, each: (i, n) => { const p = prog(t, letterAt(w, i, n, 0.5, 0.26), 0.42); return p <= 0 ? null : { rx: (1 - outBack(p, 1.3)) * -1.65, y: (1 - outCubic(p)) * 0.35, alpha: Math.min(1, p * 4) }; } };
    case "slide": {
      const p = outExpo(q(0.46));
      return { at: at.t((1 - p) * dir * -h * 3.2, 0), alpha: shown, bx: (1 - p) * 1.5 };
    }
    case "focus": {
      const p = outCubic(q(0.7));
      return { at: at.s(1 + (1 - p) * 0.16), alpha: Math.min(1, q(0.4) * 1.1), soft: (1 - p) * 0.9, track: (1 - p) * 0.22 };
    }
    case "swing": {
      const p = q(1.5);
      const a = Math.cos(age * 8.5) * Math.exp(-age * 4.2) * 0.62 * dir * k;
      return { at: at.t(0, h * 0.75).rz(a).t(0, -h * 0.75 + (1 - outCubic(prog(p, 0, 0.2))) * h * 0.5), alpha: shown };
    }
    case "stretch": {
      const p = outExpo(q(0.5));
      return { at, alpha: q(0.2), stretch: 1 + (1 - p) * 1.4, bx: (1 - p) * 0.9 };
    }
    case "gather":
      return { at, alpha: 1, each: (i) => { const p = q(0.6, i * 0.018); const o = 1 - outExpo(p); return { x: range(seed, i, -1.6, 1.6) * o, y: range(seed, i + 40, -1.3, 1.3) * o, z: range(seed, i + 80, -0.5, 1.5) * o, rot: range(seed, i + 60, -2, 2) * o, alpha: Math.min(1, p * 2.2) }; } };
    case "wave":
      return { at, alpha: q(0.25), each: (i) => ({ y: Math.sin(age * 5 - i * 0.7) * (0.05 + 0.32 * Math.exp(-age * 2.6)) }) };
  }
}

export interface Spot {
  /** Middle of the block, or its edge when `from` says so. */
  x: number;
  y: number;
  from?: "middle" | "top" | "bottom";
  w: number;
  h: number;
  rows: number;
  /** Largest letters, in screen halves. */
  cap: number;
}
/** The dark colour of the scene, for shadows, and whether the scene is bright. */
export interface Ground {
  ink: RGBA;
  bright: boolean;
  /** Skip the soft shade behind the block. */
  bare?: boolean;
}

/** Sets a phrase in the song's lettering and moves it the way this kind of music moves. */
export function letter(f: Frame, s: Shot, out: number, spot: Spot, g: Ground, voice = voiceOf(f)) {
  const { r, t } = f;
  const face = FACES[voice];
  const enter = entranceOf(f, s);
  const lines = rows(s.words, spot.rows);
  const solo = s.words.length === 1;
  // Hindi, Punjabi and their relatives hang signs above and below the line, so their rows need air.
  const lead = face.lead + (s.words.some((w) => /[\u0900-\u0dff]/.test(w.text)) ? 0.5 : 0);
  // A word or two on their own can be larger than a full line.
  const few = s.words.reduce((a, w) => a + w.text.length + 1, 0);
  const base = spot.cap * face.size * (few < 8 ? 1.4 : few < 13 ? 1.15 : 1);
  const set = lines.map((ws) => {
    const parts = ws.map((w) => {
      const a = faceOf(voice, w, solo);
      return { w, a, text: show(w, a.upper), ratio: r.ratio(show(w, a.upper), a.font, a.size === 1 ? face.track : 0) * a.size };
    });
    const total = parts.reduce((x, p) => x + p.ratio, 0) + face.gap * (parts.length - 1);
    return { parts, total, tall: Math.max(...parts.map((p) => p.a.size)), cap: Math.min(base, spot.w / total) };
  });
  const least = Math.min(...set.map((q) => q.cap));
  const caps = set.map((q) => Math.min(q.cap, least * 1.45));
  const high = set.map((q, i) => caps[i]! * (1 + (q.tall - 1) * 0.55));
  const sum = high.reduce((a, b) => a + b, 0) + least * lead * (set.length - 1);
  const fit = Math.min(1, spot.h / sum);
  const block = sum * fit;
  let y = spot.from === "top" ? spot.y : spot.from === "bottom" ? spot.y + block : spot.y + block / 2;
  const exit = EXIT[enter];
  const gone = inCubic(out);
  const hue = s.words.find((w) => w.hue !== undefined && w.start <= t)?.hue ?? toward(f.pal.h2, 78, 0.25);
  const tint = f.pal.mono && !s.words.some((w) => w.hue !== undefined) ? lch(0.92, 0.05, hue) : lch(0.87, 0.16, hue);
  const second = lch(0.68, 0.21, toward(f.pal.h1, hue, 0.35));
  const white: RGBA = [1, 1, 1, 1];
  if (!g.bare) r.glow(Xf.id.t(spot.x, y - block / 2, -0.02).s(spot.w * 0.72, block * 0.95 + 0.15), 1, fade(g.ink, (g.bright ? 0.5 : 0.34) * (1 - gone) * prog(t, s.start, 0.3)));
  const k = Math.min(1.3, f.steady ? 0.4 : f.motion);
  set.forEach((q, i) => {
    const cap = caps[i]! * fit;
    const rowH = high[i]! * fit;
    const mid = y - rowH / 2;
    y -= rowH + least * lead * fit;
    let x = spot.x - (q.total * cap) / 2;
    q.parts.forEach(({ w, a, text, ratio }, j) => {
      const width = ratio * cap;
      const cx = x + width / 2;
      x += width + face.gap * cap;
      if (t < w.start - 0.08) return;
      const size = cap * a.size;
      const age = t - w.start + 0.07;
      const seed = s.seed + i * 13 + j;
      const dir = (i + (enter === "slide" ? 0 : j)) % 2 ? -1 : 1;
      const key = isKey(w);
      let at = Xf.id.t(cx, mid).s(1 + 0.04 * w.weight * f.beat * k);
      let soft = 0;
      if (gone > 0) {
        if (exit === "up") at = at.t(0, gone * size * 0.6);
        else if (exit === "down") at = at.t(0, -gone * size * 1.6).rz(gone * 0.2 * dir);
        else if (exit === "side") at = at.t(gone * dir * size * 2.4, 0);
        else if (exit === "shrink") at = at.s(1 - 0.35 * gone);
        else soft = gone * 0.8;
      }
      const m = move(enter, at, size, age, w, t, seed, dir, k);
      const scattered = exit === "apart" && gone > 0;
      const own = (n: number, total: number): Pose | null => {
        const p = m.each ? m.each(n, total) : {};
        return p && scattered ? { ...p, x: (p.x ?? 0) + range(seed, n + 7, -1, 1) * gone, y: (p.y ?? 0) + range(seed, n + 47, -0.8, 0.8) * gone, rot: (p.rot ?? 0) + range(seed, n + 67, -1, 1) * gone } : p;
      };
      const look = dress(voice, key, tint, second, white, g);
      r.text(text, a.font, m.at, size, {
        ...look,
        alpha: m.alpha * (1 - gone) * (w.echo ? 0.72 : 1),
        track: (a.size === 1 ? (face.track ?? 0) : 0) + (m.track ?? 0),
        grow: (look.grow ?? 0) + (a.size === 1 ? (face.grow ?? 0) : 0.03),
        soft: (m.soft ?? 0) + soft,
        stretch: m.stretch,
        bx: (m.bx ?? 0) + (exit === "side" ? gone * 1.2 : 0),
        by: (m.by ?? 0) + (exit === "up" || exit === "down" ? gone * 0.4 : 0),
        each: acted(f, w, own),
      });
      if (enter === "type" && w === [...s.words].reverse().find((z) => z.start <= t) && Math.sin(t * 9) > -0.2 && !gone) {
        const n = [...text].length;
        const seen = clamp((t - letterAt(w, 0, n, 0.75, 0.4)) / Math.max(0.05, Math.min(0.4, (w.end - w.start) * 0.75)));
        r.poly([[0, -0.6], [0.09, -0.6], [0.09, 0.6], [0, 0.6]], Xf.id.t(cx - width / 2 + width * seen + size * 0.12, mid).s(size), tint);
      }
    });
  });
}

/** Colour, edges and depth of a voice. */
function dress(v: Voice, key: boolean, tint: RGBA, second: RGBA, white: RGBA, g: Ground) {
  const shadow = { color: fade(g.ink, g.bright ? 0.95 : 0.7), dx: 0.015, dy: -0.05, soft: 0.5, grow: g.bright ? 0.34 : 0.22 };
  const plain = { color: key ? tint : white, top: key ? mix(tint, white, 0.2) : white, shadow, grow: 0 };
  const dark: RGBA = [g.ink[0] * 0.7, g.ink[1] * 0.7, g.ink[2] * 0.7, 1];
  switch (v) {
    // Hand-painted film posters and truck art: a warm fade, a dark edge and a solid drop.
    case "filmi":
      return { color: key ? second : mix(tint, white, 0.35), top: key ? tint : white, outline: { color: dark, width: 0.26 }, depth: { amount: 0.13, near: mix(second, dark, 0.45), far: mix(second, dark, 0.7), dx: 0.5, dy: -0.75, steps: 7 }, shadow: { ...shadow, soft: 0.6 }, grow: 0 };
    // Three stripes behind every letter.
    case "retro":
      return { color: key ? tint : white, top: key ? mix(tint, white, 0.4) : white, outline: { color: dark, width: 0.2 }, depth: { amount: 0.26, near: second, far: tint, dx: 0.55, dy: -0.7, steps: 5 }, shadow, grow: 0 };
    case "gothic":
      return { ...plain, color: key ? second : mix(white, second, 0.12), top: white, shadow: { ...shadow, color: fade(second, 0.35), soft: 0.7, grow: 0.3 } };
    case "block":
      return { ...plain, depth: { amount: 0.1, near: mix(key ? tint : white, dark, 0.55), far: dark, dx: 0.45, dy: -0.7, steps: 6 } };
    case "duet":
      return { ...plain, color: key ? mix(tint, white, 0.15) : mix(white, tint, 0.2), top: white, shadow: { ...shadow, color: fade(key ? mix(g.ink, second, 0.3) : g.ink, 0.75) } };
    default:
      return plain;
  }
}
