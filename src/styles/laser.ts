import { type RGBA, fade, lch, night } from "../engine/color.ts";
import { Xf, inCubic, outBack, outExpo, prog, rand, range, wobble } from "../engine/math.ts";
import type { Shot } from "../engine/types.ts";
import { acted, type Frame, type Style, letterAt, live, row, rows, show, warmWords, wide } from "./common.ts";

/** Hollow neon-edged letters with trailing copies, over an endless grid, under sweeping lasers. */
export const laser: Style = {
  id: "laser",
  name: "Laser grid",
  warm: (r, s) => warmWords(r, s, ["wide"], true),
  draw(f) {
    const { r, t, pal, scene } = f;
    const a = night(pal.h1);
    const b = a + 150;
    r.background("grid", [lch(0.09, 0.05, a), lch(0.26, 0.13, a), lch(0.62, 0.24, a + 20), lch(0.82, 0.16, b)], {
      // Each floor line rolling past is a small flash of its own, so the steady floor crawls.
      t: f.steady ? f.song * 0.2 : f.song, beat: f.beat, loud: f.loud, seed: scene.seed,
    });
    const half = wide(r);
    r.camera(Xf.id.t(0, 0, 0.07 * f.beat * f.motion).rz(wobble(scene.seed, t * 0.3) * 0.02 * f.motion));

    r.additive(true);
    const beams = scene.kind === "chorus" ? 7 : 4;
    const lit = f.steady ? 0.55 : 0.32 + 0.5 * f.beat;
    for (let i = 0; i < beams; i++) {
      const left = i % 2 ? 1 : -1;
      const from = Xf.id.t(left * half * range(scene.seed, i, 0.3, 1.05), 1.05, -0.4);
      const swing = Math.sin(t * range(scene.seed, i + 9, 0.35, 0.8) + i * 1.9) * 0.6;
      const at = from.rz(Math.PI + swing + left * -0.25);
      const col = lch(0.75, 0.24, i % 3 ? b : a + 20, lit * (0.35 + 0.5 * f.loud) * (f.steady ? 0.7 : 1));
      const off: RGBA = [col[0], col[1], col[2], 0];
      for (const w of [0.012, 0.05]) r.poly([[0, 0], [-w, 0], [-w * 1.8, 3.4], [w * 1.8, 3.4], [w, 0]], at, w < 0.02 ? col : fade(col, 0.4), off);
    }
    for (const l of live(scene, t)) shot(f, l.shot, l.out, a, b);
    r.additive(false);
  },
};

function shot(f: Frame, s: Shot, out: number, a: number, b: number) {
  const { r, t } = f;
  const half = wide(r);
  const lines = rows(s.words, half < 1 ? 4 : 2);
  const set = lines.map((ws) => row(r, ws, "wide", half * 1.68, 0.44, { upper: true, gap: 0.5, track: 0.05 }));
  const lead = 0.17;
  const height = set.reduce((x, q) => x + q.cap, 0) + lead * (set.length - 1);
  let y = height / 2 + 0.17;
  const gone = inCubic(out);
  const wild = Math.min(1.4, f.motion);
  set.forEach((q, i) => {
    y -= q.cap / 2;
    const flip = (i + s.index) % 2;
    const hue = flip ? b : a + 20;
    for (const it of q.items) {
      const w = it.word;
      if (t < w.start - 0.05) continue;
      const text = show(w, true);
      const n = [...text].length;
      const age = t - w.start;
      const land = outExpo(prog(age, -0.05, 0.4));
      const at = Xf.id.t(it.x, y, gone * (f.steady ? 0.2 : 2.6));
      const each = (delay: number) =>
        acted(f, w, (j) => {
          const p = prog(t, letterAt(w, j, n, 0.4, 0.16) + delay, 0.2);
          return p <= 0 ? null : { scale: outBack(p, 1.6), alpha: Math.min(1, p * 3) };
        });
      // Copies trail off towards the horizon and spread apart on the beat.
      const copies = 6;
      for (let e = copies; e >= 1; e--) {
        const u = e / copies;
        const deep = u * (0.55 + 0.5 * f.beat * wild) * land;
        r.text(text, "wide", at.t(0, -deep * 0.24, -deep * 1.5), q.cap, {
          color: lch(0.7, 0.22, hue + u * 70), alpha: (1 - u) ** 1.3 * 0.55 * (1 - gone), ring: 0.07, soft: 0.02, track: 0.05, each: each(e * 0.018),
        });
      }
      const hot = f.steady ? 0.12 : Math.max(0.18, 1 - prog(age, 0, 0.5)) * 0.8;
      const heavy = w.weight > 0.5;
      r.text(text, "wide", at, q.cap, { color: lch(0.62, 0.24, hue), top: lch(0.78, 0.18, hue + 40), alpha: (heavy ? hot + 0.25 : hot * 0.6) * (1 - gone), track: 0.05, each: each(0) });
      r.text(text, "wide", at, q.cap, { color: lch(0.75, 0.22, hue), alpha: 0.5 * (1 - gone), ring: 0.22, soft: 0.42, track: 0.05, each: each(0) });
      r.text(text, "wide", at, q.cap, { color: lch(0.97, 0.05, hue), alpha: (w.echo ? 0.6 : 1) * (1 - gone), ring: 0.085, soft: 0.01, track: 0.05, by: gone * 0.6, each: each(0) });
      if (w.icon && age > 0) {
        const x = half * 0.86 * (rand(s.seed, 11) < 0.5 ? -1 : 1) * (it === q.items[0] ? 1 : -1);
        r.icon(w.icon, Xf.id.t(x, 0.78).rz(Math.sin(t * 2) * 0.12).s(outBack(prog(age, 0, 0.35), 2.4)), 0.26, { color: lch(0.95, 0.08, b), ring: 0.09, alpha: 1 - gone });
      }
    }
    y -= q.cap / 2 + lead;
  });
  // A shock ring rolls out from every heavy word.
  for (const w of s.words) {
    const p = prog(t, w.start, 0.7);
    if (w.weight < 0.55 || p <= 0 || p >= 1) continue;
    const rad = 0.3 + outExpo(p) * 1.9 * half * 0.6;
    const pts = Array.from({ length: 49 }, (_, i): [number, number] => [Math.cos((i / 48) * 6.2832) * rad, Math.sin((i / 48) * 6.2832) * rad * 0.55]);
    r.stroke(pts, Xf.id.t(0, 0.1).rz(rand(s.seed, 3) * 0.2), 0.02 * (1 - p), lch(0.8, 0.2, b, (1 - p) * 0.7));
  }
}
