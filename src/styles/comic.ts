import { type RGBA, lch, loud, luma, toward } from "../engine/color.ts";
import { TAU, Xf, clamp, inCubic, outBack, outExpo, pick, prog, rand, range, wobble } from "../engine/math.ts";
import type { Shot } from "../engine/types.ts";
import { type Frame, type Style, acted, live, row, rows, show, warmWords } from "./common.ts";
import { still } from "./story.ts";

type Pt = readonly [number, number];
const INK: RGBA = [0.07, 0.05, 0.1, 1];
const PAPER: RGBA = [0.985, 0.965, 0.92, 1];
/** Colours handed to the painted figures: dark clothes, a little warm light on their edges. */
const INKS: RGBA[] = [INK, [0.95, 0.35, 0.25, 1], [1, 0.82, 0.35, 1], INK];

/** Panels, speech balloons and action bursts, a new page layout for every phrase. */
export const comic: Style = {
  id: "comic",
  name: "Comic",
  *warm(r, s) {
    for (const a of s.tableau?.cast ?? []) {
      const p = still(a.thing);
      if (p) r.prepareProp(p[0]);
    }
    yield* warmWords(r, s, ["comic"], true);
  },
  draw(f) {
    const { r, t, scene } = f;
    r.background("wash", [PAPER, PAPER, PAPER, PAPER], { t: 0, beat: 0, loud: 0, seed: scene.seed });
    const step = Math.floor(t * 8);
    const jolt = 0.006 * f.beat * f.motion;
    r.camera(Xf.id.t(wobble(step, 0.5) * jolt, wobble(step + 9, 0.5) * jolt, 0.02 * f.beat * f.motion));
    const shots = live(scene, t, 0.2);
    if (!shots.length) page(f, null, 0);
    for (const l of shots) page(f, l.shot, l.out);
  },
};

const box = (x0: number, y0: number, x1: number, y1: number, lean = 0, side: -1 | 0 | 1 = 0): Pt[] => {
  // A leaning edge runs between two panels, so both share the same slant.
  const l = side === 1 ? lean : 0;
  const q = side === -1 ? lean : 0;
  return [[x0 + l, y1], [x1 + q, y1], [x1 - q, y0], [x0 - l, y0]];
};

function page(f: Frame, s: Shot | null, out: number) {
  const { r, t, pal } = f;
  const half = r.aspect;
  const m = 0.045;
  const seed = s?.seed ?? f.scene.seed;
  const from = s?.start ?? f.scene.start;
  const slam = outExpo(prog(t, from, 0.32));
  const way = seed % 2 ? 1 : -1;
  const off = Xf.id.t((1 - slam) * way * half * 0.35 - inCubic(out) * way * half * 2.1, 0, (1 - slam) * 0.3).rz((1 - slam) * 0.05 * way);
  const hues = [pal.h1, pal.h2, toward(pal.h1, pal.h2, 0.5) + 180, 88];
  const main = loud(pick(hues, seed, 1));
  const second = loud(pick(hues.slice(1), seed, 2));
  const actor = s?.tableau?.cast.find((a) => still(a.thing) && a.at > s.start - 1.5);
  const pic = actor && s && { drawn: still(actor.thing)!, start: Math.max(s.start, actor.at) };
  const wideEnough = half > 1.15;
  const x0 = -half + m;
  const x1 = half - m;
  const y0 = -1 + m;
  const y1 = 1 - m;
  const lean = range(seed, 4, 0.05, 0.13) * way;
  if (pic && s && t > pic.start - 0.12) {
    // Two panels: the picture gets its own, sliding in when its word is sung.
    const p = outExpo(prog(t, pic.start - 0.12, 0.35));
    const left = seed % 3 === 0;
    const cut = wideEnough ? (left ? -0.24 : 0.24) * half : left ? -0.12 : 0.12;
    const [a, b] = wideEnough
      ? left ? [box(cut + 0.03, y0, x1, y1, lean, 1), box(x0, y0, cut - 0.03, y1, lean, -1)] : [box(x0, y0, cut - 0.03, y1, lean, -1), box(cut + 0.03, y0, x1, y1, lean, 1)]
      : left ? [box(x0, y0, x1, cut - 0.03), box(x0, cut + 0.03, x1, y1)] : [box(x0, cut + 0.03, x1, y1), box(x0, y0, x1, cut - 0.03)];
    panel(f, a!, off, main, seed, false);
    const slide = off.t(wideEnough ? (left ? -1 : 1) * (1 - p) * half : 0, wideEnough ? 0 : (left ? 1 : -1) * (1 - p) * 1.4);
    panel(f, b!, slide, second, seed + 5, true);
    const [cx, cy, bw, bh] = middle(b!);
    const q = outBack(prog(t, pic.start, 0.4), 1.6);
    const [id, mode, frame] = pic.drawn;
    // Black ink on a bright burst, like a printed panel.
    const big = Math.min((bw * 0.86) / frame[2], (bh * 0.86) / frame[3]);
    if (q > 0) {
      burst(f, slide.t(cx, cy).rz(range(seed, 8, -0.1, 0.1)).s(q * (1 + 0.05 * f.beat * f.motion)), Math.min(bw, bh) * 0.6, PAPER, seed);
      const at = slide.t(cx - (frame[0] + frame[2] / 2) * big, cy - (frame[1] + frame[3] / 2) * big).s(big);
      r.prop(id, at, [frame[0] - 0.5, frame[1] - 0.5, frame[2] + 1, frame[3] + 1], INKS, { t: Math.floor(t * 12) / 12, age: Math.max(0, t - pic.start), beat: f.beat, seed, mode, alpha: clamp(q) * (1 - out), lit: [0.4, 1], sil: INK });
    }
    lettering(f, s, off, a!, out, main);
  } else {
    const all = box(x0, y0, x1, y1);
    panel(f, all, off, main, seed, (s?.words.some((w) => w.weight > 0.6) ?? false) || seed % 2 === 0);
    if (s) lettering(f, s, off, all, out, main);
  }
}

const middle = (p: Pt[]): [number, number, number, number] => {
  const xs = p.map((q) => q[0]);
  const ys = p.map((q) => q[1]);
  const w = (Math.abs(p[1]![0] - p[0]![0]) + Math.abs(p[2]![0] - p[3]![0])) / 2;
  return [xs.reduce((a, b) => a + b) / 4, ys.reduce((a, b) => a + b) / 4, w, Math.max(...ys) - Math.min(...ys)];
};
/** Cuts a shape down to a panel, one edge at a time. */
function clip(shape: Pt[], to: Pt[]): Pt[] {
  let out = shape;
  for (let i = 0; i < to.length && out.length; i++) {
    const [ax, ay] = to[i]!;
    const [bx, by] = to[(i + 1) % to.length]!;
    const side = ([x, y]: Pt) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    const next: Pt[] = [];
    out.forEach((p, j) => {
      const q = out[(j + 1) % out.length]!;
      const sp = side(p);
      const sq = side(q);
      if (sp <= 0) next.push(p);
      if (sp < 0 !== sq < 0 && sp !== sq) {
        const k = sp / (sp - sq);
        next.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]);
      }
    });
    out = next;
  }
  return out;
}

function panel(f: Frame, p: Pt[], xf: Xf, paint: RGBA, seed: number, rays: boolean) {
  const { r, t } = f;
  const [cx, cy, w, h] = middle(p);
  const grow = (d: number) => p.map(([x, y]) => [x + Math.sign(x - cx) * d, y + Math.sign(y - cy) * d] as const);
  r.poly(grow(0.02), xf, INK);
  r.poly(p, xf, paint);
  const dark: RGBA = [paint[0] * 0.8, paint[1] * 0.66, paint[2] * 0.78, 1];
  if (rays) {
    const turn = Math.floor(t * 6) * 0.05;
    const n = 26;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + range(seed, i, -0.06, 0.06) + turn * 0.2;
      const wd = range(seed, i + 40, 0.035, 0.09);
      const tri: Pt[] = [[cx + Math.cos(a) * w * 0.3, cy + Math.sin(a) * h * 0.3], [cx + Math.cos(a + wd) * 5, cy + Math.sin(a + wd) * 5], [cx + Math.cos(a - wd) * 5, cy + Math.sin(a - wd) * 5]];
      const cut = clip(tri, p);
      if (cut.length > 2) r.poly(cut, xf, dark);
    }
    return;
  }
  // Printed dots, large at the foot of the panel and fading out upwards.
  const g = 0.078;
  for (let y = cy - h / 2; y < cy + h * 0.32; y += g * 0.87) {
    const row_ = Math.round((y - cy) / (g * 0.87));
    const k = clamp(1 - (y - (cy - h / 2)) / (h * 0.82));
    for (let x = cx - w * 0.62 + (row_ % 2 ? g / 2 : 0); x < cx + w * 0.62; x += g) {
      const dot: Pt[] = Array.from({ length: 10 }, (_, i) => [x + Math.cos((i / 10) * TAU) * g * 0.56 * k, y + Math.sin((i / 10) * TAU) * g * 0.56 * k]);
      const near = x < cx - w * 0.42 || x > cx + w * 0.42 || y < cy - h / 2 + g || y > cy + h / 2 - g;
      const cut = near ? clip(dot, p) : dot;
      if (cut.length > 2) r.poly(cut, xf, dark);
    }
  }
}

/** The jagged cloud behind a loud word. */
function burst(f: Frame, at: Xf, size: number, fill: RGBA, seed: number, flat = 1) {
  const n = 15;
  const beat = 1 + 0.05 * f.beat * f.motion;
  const shape = (k: number): Pt[] =>
    Array.from({ length: n * 2 + 1 }, (_, i) => {
      const a = ((i % (n * 2)) / (n * 2)) * TAU;
      const d = (i % 2 ? 0.66 : range(seed, i % (n * 2), 0.86, 1.12)) * size * k * beat;
      return [Math.cos(a) * d, Math.sin(a) * d * flat] as const;
    });
  f.r.poly([[0, 0], ...shape(1.09)], at.t(0.02, -0.035), INK);
  f.r.poly([[0, 0], ...shape(1.05)], at, INK);
  f.r.poly([[0, 0], ...shape(0.98)], at, fill);
}

function lettering(f: Frame, s: Shot, off: Xf, p: Pt[], out: number, paint: RGBA) {
  const { r, t, pal } = f;
  const [cx, cy, w, h] = middle(p);
  const lines = rows(s.words, w > 1.9 ? 3 : 4);
  const set = lines.map((ws) => row(r, ws, "comic", w * 0.84, 0.56, { upper: true, gap: 0.34, track: 0.05 }));
  const cap = Math.min(...set.map((q) => q.cap));
  const caps = set.map((q) => Math.min(q.cap, cap * 1.6));
  const sum = caps.reduce((a, b) => a + b * 1.32, 0);
  const fit = Math.min(1, (h * 0.86) / sum);
  let y = cy + (sum * fit) / 2 - (caps[0]! * fit * 0.32) / 2;
  const slant = range(s.seed, 12, -0.05, 0.05);
  const light = luma(paint) > 0.32;
  const loudest = s.words.reduce((a, b) => (b.weight > a.weight ? b : a));
  const top = y;
  set.forEach((q, i) => {
    const c = caps[i]! * fit;
    const only = q.items.length === 1 && q.items[0]!.word === loudest && loudest.weight > 0.55 ? q.items[0]! : null;
    if (only && t > only.word.start - 0.06) {
      const wide = Math.max(only.width * (c / q.cap) * 0.66, c * 0.9);
      const hit = outBack(prog(t, only.word.start - 0.06, 0.24), 2.6) * (1 - out);
      if (hit > 0) burst(f, off.t(cx, y - c / 2).rz(slant).s(hit), wide, loud(toward(pal.h2, 90, 0.5)), s.seed + i, clamp((c * 1.05) / wide, 0.3, 1));
    }
    y -= c * 1.32;
  });
  y = top;
  set.forEach((q, i) => {
    const c = caps[i]! * fit;
    const k = c / q.cap;
    const mid = y - c / 2;
    y -= c * 1.32;
    for (const it of q.items) {
      const word = it.word;
      if (t < word.start - 0.06) continue;
      const hit = outBack(prog(t, word.start - 0.06, 0.24), 2.6);
      const shout = word === loudest && word.weight > 0.55;
      const at = off.t(cx + it.x * k, mid + it.x * k * slant).rz(slant + (rand(s.seed, i * 9 + 3) - 0.5) * 0.05).s(hit * (1 + 0.05 * f.beat * f.motion * word.weight));
      r.text(show(word, true), "comic", at, c, {
        color: shout ? lch(0.6, 0.24, 28) : light ? PAPER : [1, 1, 1, 1],
        top: shout ? lch(0.8, 0.18, 62) : [1, 1, 1, 1],
        alpha: (1 - out) * (word.echo ? 0.85 : 1),
        track: 0.05,
        outline: { color: INK, width: 0.46 },
        depth: { amount: shout ? 0.2 : 0.13, near: INK, far: INK, dx: 0.7, dy: -0.7, steps: 7 },
        each: acted(f, word),
      });
    }
  });
}
