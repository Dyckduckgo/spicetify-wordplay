import { type RGBA, lch, mix } from "../engine/color.ts";
import { TAU, Xf, clamp, lerp, outBack, outCubic, outExpo, prog, rand, range, smooth, wobble } from "../engine/math.ts";
import type { Shot } from "../engine/types.ts";
import { acted, type Frame, type Style, letterAt, live, row, rows, show, warmWords, wide } from "./common.ts";

/** Pulls any cover colour towards rose, wine and saffron without losing it entirely. */
const warm = (h: number) => {
  const d = ((((h - 15) % 360) + 540) % 360) - 180;
  return 15 + d * 0.22;
};
const PETAL: [number, number][] = [
  [0, 0], [0, -0.5], [0.2, -0.3], [0.31, -0.02], [0.27, 0.26], [0.12, 0.45], [0.03, 0.5], [0, 0.43], [-0.03, 0.5], [-0.12, 0.45], [-0.27, 0.26], [-0.31, -0.02], [-0.2, -0.3], [0, -0.5],
];

/** Flowing gold script on silk, with petals drifting past and a flower opening behind the words. */
export const petals: Style = {
  id: "petals",
  name: "Petals",
  warm: (r, s) => warmWords(r, s, ["vow"]),
  draw(f) {
    const { r, t, pal, scene } = f;
    const h = warm(pal.h1);
    r.background("silk", [lch(0.2, 0.08, h - 8), lch(0.4, 0.14, h), lch(0.66, 0.14, h + 35), lch(0.72, 0.14, 65)], { t, beat: f.beat, loud: f.loud, seed: scene.seed });
    r.camera(Xf.id.t(wobble(scene.seed, t * 0.25) * 0.04, wobble(scene.seed + 1, t * 0.2) * 0.03, 0.025 * f.beat * f.motion));
    flower(f, h);
    drift(f, h, 0, 20);
    for (const l of live(scene, t, 0.3)) shot(f, l.shot, l.out);
    drift(f, h, 20, scene.kind === "chorus" ? 48 : 34);
  },
};

function flower(f: Frame, h: number) {
  const { r, t, scene } = f;
  const open = smooth(prog(t, scene.start, 2.5)) * (scene.kind === "chorus" ? 1.15 : 0.95) * (1 + 0.02 * f.beat * f.motion);
  const rings = [[16, 1.02, 0.52], [12, 0.74, 0.44], [8, 0.46, 0.34]] as const;
  rings.forEach(([n, dist, size], k) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + (k % 2 ? 1 : -1) * t * 0.035 + k * 0.2;
      const at = Xf.id.t(0, 0.02, -0.5).rz(a).t(0, dist * open).s(size * open);
      r.poly(PETAL, at, lch(0.62, 0.15, h + 25 + k * 12, 0.05), lch(0.85, 0.11, 70, 0.17));
    }
  });
}

function drift(f: Frame, h: number, from: number, to: number) {
  const { r, t, scene } = f;
  const half = wide(r);
  for (let i = from; i < to; i++) {
    const near = i >= 20;
    const speed = range(scene.seed, i, 0.1, 0.2) * (near ? 1.4 : 1) * (0.7 + 0.3 * Math.min(1.5, f.motion));
    const u = (rand(scene.seed, i + 100) + t * speed * 0.4) % 1;
    const z = near ? range(scene.seed, i + 200, 0.3, 1.5) : range(scene.seed, i + 200, -1.8, -0.2);
    const sway = Math.sin(t * range(scene.seed, i + 300, 0.5, 1.1) + i) * 0.2;
    const x = lerp(-1.35, 1.35, rand(scene.seed, i + 400)) * half + sway + (u - 0.5) * 0.7;
    // Keep the closest petals to the sides, off the words.
    const px = near && Math.abs(x) < half * 0.45 ? x + Math.sign(x || 1) * half * 0.5 : x;
    const at = Xf.id
      .t(px, lerp(1.5, -1.5, u), z)
      .rz(t * range(scene.seed, i + 500, -0.7, 0.7) + i)
      .rx(t * range(scene.seed, i + 600, 0.6, 1.5) + i * 2)
      .ry(Math.sin(t * 0.9 + i) * 0.7);
    const size = range(scene.seed, i + 700, 0.1, 0.18);
    const a = near ? 0.92 : 0.7;
    const hue = i % 5 === 0 ? 70 : h - 5 + (i % 3) * 9;
    const core: RGBA = lch(i % 5 === 0 ? 0.74 : 0.52, 0.17, hue, a);
    r.poly(PETAL, at.s(size), core, mix(core, lch(0.86, 0.1, hue + 10, a), 0.75));
  }
}

function shot(f: Frame, s: Shot, out: number) {
  const { r, t } = f;
  const half = wide(r);
  const lines = rows(s.words, half < 1 ? 4 : 2);
  const set = lines.map((ws) => row(r, ws, "vow", half * 1.66, 0.44, { gap: 0.42 }));
  const cap = Math.min(...set.map((q) => q.cap), 1.6 / (1.6 * set.length));
  const lead = cap * 1.6;
  const leave = outCubic(out);
  set.forEach((q, i) => {
    const k = cap / q.cap;
    const y = ((set.length - 1) / 2 - i) * lead;
    for (const it of q.items) {
      const w = it.word;
      if (t < w.start - 0.05) continue;
      const age = t - w.start;
      const n = [...show(w)].length;
      const swell = 1 + 0.05 * outCubic(prog(age, 0, 1.4)) * w.weight;
      const fresh = 1 - prog(age, 0.1, 1.1);
      r.text(show(w), "vow", Xf.id.t(it.x * k, y + leave * 0.15).s(swell), cap, {
        color: mix(lch(0.8, 0.13, 78), lch(0.98, 0.04, 90), fresh * 0.7),
        top: lch(0.98, 0.045, 92),
        alpha: (1 - leave) * (w.echo ? 0.7 : 1),
        grow: 0.035,
        soft: leave * 0.4,
        shadow: { color: [0.16, 0.02, 0.04, 0.55], dx: 0.02, dy: -0.07, soft: 0.45, grow: 0.12 },
        each: acted(f, w, (j) => {
          const p = prog(t, letterAt(w, j, n, 0.8, 0.55), 0.38);
          return p <= 0 ? null : { alpha: smooth(p), x: (1 - outCubic(p)) * -0.22, y: (1 - outCubic(p)) * 0.1, rot: (1 - outCubic(p)) * 0.18 };
        }),
      });
      // Gold dust follows the pen.
      for (let d = 0; d < 9; d++) {
        const q2 = prog(age, d * 0.035, 0.9);
        if (q2 <= 0 || q2 >= 1) continue;
        const x = it.x * k + (d / 8 - 0.5) * it.width * k + range(s.seed, d + i * 9, -0.05, 0.05);
        const yy = y + range(s.seed, d + 30, -0.4, 0.6) * cap + outCubic(q2) * range(s.seed, d + 50, -0.05, 0.16);
        r.icon("star-four", Xf.id.t(x, yy).rz(q2 * 1.5), 0.05 * Math.sin(q2 * Math.PI) * range(s.seed, d + 70, 0.5, 1.2) + 0.001, { color: lch(0.95, 0.09, 88), alpha: 1 - q2 });
      }
    }
  });
  const pic = s.words.find((w) => w.icon);
  if (pic && t > pic.start) {
    const p = prog(t, pic.start, 0.6);
    const y = (set.length / 2) * lead + 0.24;
    r.icon(pic.icon!, Xf.id.t(0, Math.min(0.8, y) + leave * 0.15).ry((1 - outExpo(p)) * 3.4 + Math.sin(t) * 0.25).s(outBack(p)), 0.24, {
      color: lch(0.78, 0.14, 75), top: lch(0.95, 0.07, 90), alpha: clamp(1 - leave),
      depth: { amount: 0.12, near: lch(0.6, 0.13, 65), far: lch(0.45, 0.11, 50), dy: -0.2 },
    });
  }
}
