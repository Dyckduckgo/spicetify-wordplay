import type { IconName } from "../generated/icons.ts";
import { type RGBA, lch } from "../engine/color.ts";
import { TAU, Xf, clamp, inCubic, lerp, outBack, outCubic, outExpo, prog, rand, range, smooth } from "../engine/math.ts";
import type { Shot } from "../engine/types.ts";
import { acted, type Frame, type Placed, type Row, type Style, letterAt, live, row, rows, show, warmWords, wide } from "./common.ts";

/** Things people expect in a certain colour. Everything else follows the cover. */
const ICON_HUE: Partial<Record<IconName, number>> = {
  star: 88, "shooting-star": 88, sun: 80, moon: 95, crown: 85, "coin-vertical": 85, lightning: 95, trophy: 85, heart: 18, "heart-break": 18, cherries: 20,
  fire: 45, money: 150, leaf: 140, tree: 145, "cloud-rain": 240, drop: 240, snowflake: 220, waves: 230, "flower-tulip": 5, diamond: 210, smiley: 90,
};

interface Ink {
  ink: RGBA;
  pop: RGBA;
  soft: RGBA;
}

/** Someone types the lyric on paper and scribbles what it means around it. */
export const doodle: Style = {
  id: "doodle",
  name: "Doodle",
  warm: (r, s) => warmWords(r, s, ["slant"]),
  draw(f) {
    const { r, t, pal, scene } = f;
    const board = scene.kind === "chorus";
    const paper = board ? lch(0.19, 0.022, pal.h1) : lch(0.95, 0.03, 84);
    const blot = board ? lch(0.25, 0.05, pal.h2) : lch(0.92, 0.045, lerp(84, pal.h2 > 250 ? pal.h2 - 360 : pal.h2, 0.35));
    r.background("paper", [paper, blot, paper, blot], { t: 0, beat: 0, loud: 0, seed: scene.seed });
    const ink: Ink = board
      ? { ink: lch(0.95, 0.03, pal.h1), pop: lch(0.83, 0.15, pal.h2), soft: lch(0.7, 0.12, pal.h1) }
      : { ink: lch(0.27, 0.075, pal.h1), pop: lch(0.58, 0.2, pal.h2), soft: lch(0.7, 0.1, pal.h1) };
    r.camera(Xf.id.t(0, 0, 0.03 * f.beat * f.motion));
    for (const l of live(scene, t)) shot(f, l.shot, l.age, l.out, ink);
  },
};

function shot(f: Frame, s: Shot, age: number, out: number, c: Ink) {
  const { r, t } = f;
  const half = wide(r);
  const lines = rows(s.words, half < 1.1 ? 3 : 2);
  const set = lines.map((ws) => row(r, ws, "slant", half * 1.24, lines.length > 1 ? 0.22 : 0.26, { gap: 0.4 }));
  const cap = Math.min(...set.map((q) => q.cap));
  const lead = cap * 1.75;
  // Hand-drawn lines are redrawn a few times a second, so they shimmer like animation on paper.
  const boil = s.seed + Math.floor(t * 7) * 31;
  // The page is cleared quickly, before the next phrase is typed on top of it.
  const leave = prog(out, 0, 0.4);
  const alpha = 1 - leave;

  const spots: { p: Placed; y: number; row: Row }[] = [];
  set.forEach((q, i) => {
    const y = ((set.length - 1) / 2 - i) * lead;
    for (const p of q.items) spots.push({ p, y, row: { ...q, cap } });
  });
  // Re-centre each row at the shared size.
  set.forEach((q) => q.items.forEach((p) => ((p.x *= cap / q.cap), (p.width *= cap / q.cap))));

  const pictured = s.words.filter((w) => w.icon).sort((a, b) => b.weight - a.weight)[0];
  const star = spots.reduce((a, b) => (b.p.word.weight > a.p.word.weight ? b : a));
  const wideText = Math.max(...set.map((q) => (q.width * cap) / q.cap));
  if (pictured) ring(f, s, pictured.icon!, pictured.start, wideText, set.length * lead, age, out, c);
  else if (rand(s.seed, 1) < 0.62) echoes(f, star, out, c);
  else sparkle(f, s, half, out, c);

  const current = [...s.words].reverse().find((w) => w.start - 0.05 <= t);
  let pen: [number, number] | null = null;
  for (const { p, y } of spots) {
    const w = p.word;
    if (t < w.start - 0.05) continue;
    const text = show(w);
    const n = [...text].length;
    const now = w === current && out === 0;
    let typed = 0;
    r.text(text, "slant", Xf.id.t(p.x, y - leave * 0.12), cap, {
      color: now ? c.pop : c.ink,
      alpha: alpha * (w.echo ? 0.6 : 1),
      each: acted(f, w, (i) => {
        const q = prog(t, letterAt(w, i, n, 0.75, 0.42), 0.1);
        if (q <= 0) return null;
        typed = i + 1;
        return { y: (1 - outCubic(q)) * 0.22, scale: 0.8 + 0.2 * outBack(q) };
      }),
    });
    if (now) pen = [p.x - p.width / 2 + (p.width * typed) / n + cap * 0.14, y];
  }
  if (pen && current) {
    const typing = t < current.start + Math.min(0.42, (current.end - current.start) * 0.75);
    if (typing) r.poly([[0, -0.62], [0.62, -0.62], [0.62, 0.66], [0, 0.66]], Xf.id.t(pen[0], pen[1]).s(cap), c.ink);
    else if (Math.floor((t - current.start) * 3) % 2 === 0) r.poly([[0, -0.7], [0.07, -0.7], [0.07, 0.75], [0, 0.75]], Xf.id.t(pen[0], pen[1]).s(cap), c.ink);
  }

  // Once the key word lands, circle or underline it by hand.
  if (star.p.word.weight > 0.42 && !star.p.word.echo) {
    const draw = smooth(prog(t, star.p.word.start + Math.min(0.4, (star.p.word.end - star.p.word.start) * 0.8), 0.45));
    if (draw > 0) {
      const at = Xf.id.t(star.p.x, star.y - leave * 0.12);
      const col: RGBA = [c.pop[0], c.pop[1], c.pop[2], 0.95 * alpha];
      const w = star.p.width / 2 + cap * 0.42;
      if (rand(s.seed, 2) < 0.55) r.stroke(loop(boil, w, cap * 0.98), at, cap * 0.075, col, 0, draw);
      else r.stroke(squiggle(boil, w), at.t(0, -cap * 0.95).s(1, cap, 1), cap * 0.11, col, 0, draw);
    }
  }
}

/** Dots gather in a ring, then turn into the thing being sung about. */
function ring(f: Frame, s: Shot, icon: IconName, when: number, w: number, h: number, age: number, out: number, c: Ink) {
  const { r, t, pal } = f;
  const half = wide(r);
  const n = 14;
  const rx = Math.min(half * 0.84, Math.max(w / 2 + 0.36, half * 0.62));
  const ry = Math.min(0.78, h / 2 + 0.5);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.12 * t + range(s.seed, i, -0.05, 0.05);
    const born = outBack(prog(age, i * 0.018, 0.3));
    const turn = prog(t, when - 0.04 + ((i * 5) % n) * 0.014, 0.34);
    const push = 1 + 0.5 * inCubic(out);
    const depth = Math.sin(a);
    const at = Xf.id.t(Math.cos(a) * rx * push, depth * ry * push, 0);
    const alpha = 1 - out;
    const near = lerp(1.2, 0.72, (depth + 1) / 2) * Math.min(1, half / 1.05);
    if (turn < 0.5) r.disc(at.s(born * (1 - turn * 1.6) * near), 0.028, [c.ink[0], c.ink[1], c.ink[2], alpha]);
    if (turn > 0) {
      const pop = outBack(turn, 2.4) * near * (1 + 0.1 * f.beat * f.motion);
      const spin = (1 - outExpo(turn)) * -2.4 + Math.sin(t * 2 + i) * 0.12;
      const sun = ICON_HUE[icon] ?? pal.h2;
      r.icon(icon, at.s(pop).rz(spin).ry(Math.sin(t * 1.4 + i * 0.7) * 0.45), 0.25, {
        color: lch(0.7, 0.18, sun),
        top: lch(0.9, 0.14, sun + 14),
        alpha,
        by: out * 0.3,
        depth: { amount: 0.16, near: lch(0.5, 0.15, sun), far: lch(0.42, 0.13, sun), dx: 0.1, dy: -0.35, steps: 7 },
      });
    }
  }
}

/** The key word repeats above and below in flowing script. */
function echoes(f: Frame, star: { p: Placed; y: number }, out: number, c: Ink) {
  const { r, t } = f;
  const w = star.p.word;
  const text = show(w).toLocaleLowerCase();
  const half = wide(r);
  for (const side of [1, -1]) {
    const p = prog(t, w.start + (side > 0 ? 0.04 : 0.14), 0.5);
    if (p <= 0) continue;
    const cap = Math.min(side > 0 ? 0.34 : 0.24, (half * 1.5) / r.ratio(text, "script"));
    const age = t - w.start;
    r.text(text, "script", Xf.id.t(star.p.x * 0.5 + side * 0.05 + age * 0.015 * side, side * (0.6 + 0.02 * age) + (side < 0 ? 0.04 : 0)), cap, {
      color: side > 0 ? c.soft : c.ink,
      alpha: smooth(p) * (side > 0 ? 0.62 : 0.85) * (1 - out) * (1 - prog(age, 1.5, 1.2) * 0.8),
      each: (i, n) => {
        const q = prog(p, (i / n) * 0.55, 0.45);
        return q <= 0 ? null : { alpha: q, y: (1 - outCubic(q)) * -0.3 };
      },
    });
  }
}

/** Little ticks fly out from the words, and a four-point star folds in from one side. */
function sparkle(f: Frame, s: Shot, half: number, out: number, c: Ink) {
  const { r, t } = f;
  const p = outExpo(prog(t, s.start, 0.7));
  const side = rand(s.seed, 3) < 0.5 ? -1 : 1;
  const size = p * (0.62 + 0.06 * Math.sin(t * 1.3)) * (1 - inCubic(out));
  const at = Xf.id.t(side * half * 0.98, range(s.seed, 5, -0.25, 0.25)).rz((1 - p) * 1.2 + Math.sin(t * 0.7) * 0.06);
  const star = Array.from({ length: 65 }, (_, i): [number, number] => {
    const a = (i / 64) * TAU;
    return [Math.cos(a) ** 3 * 0.8, Math.sin(a) ** 3 * 1.5];
  });
  r.poly([[0, 0], ...star], at.s(size), c.pop, c.soft);
  s.words.forEach((w, k) => {
    const q = prog(t, w.start, 0.5);
    if (q <= 0 || q >= 1) return;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + k;
      const d0 = lerp(0.62, 0.95, outExpo(q));
      const d1 = lerp(0.66, 0.98, outExpo(clamp(q * 1.7)));
      r.stroke([[Math.cos(a) * d0 * half * 0.85, Math.sin(a) * d0 * 0.8], [Math.cos(a + 0.03) * d1 * half * 0.85, Math.sin(a + 0.03) * d1 * 0.8]], Xf.id, 0.012, c.ink);
    }
  });
}

function loop(seed: number, rx: number, ry: number): [number, number][] {
  const start = range(seed, 50, 2.2, 2.8);
  return Array.from({ length: 52 }, (_, i) => {
    const u = i / 51;
    const a = start - u * TAU * 1.72;
    const wob = 1 + range(seed, Math.floor(i / 6), -0.025, 0.025) + u * 0.07;
    return [Math.cos(a) * rx * wob, Math.sin(a) * ry * wob * (1 + u * 0.06)];
  });
}
function squiggle(seed: number, rx: number): [number, number][] {
  return Array.from({ length: 30 }, (_, i) => {
    const u = i / 29;
    return [(u * 2 - 1) * rx, Math.sin(u * 19) * 0.13 * (1 - u * 0.5) + range(seed, i, -0.02, 0.02)];
  });
}
