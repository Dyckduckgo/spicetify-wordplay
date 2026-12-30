import { lch } from "../engine/color.ts";
import { Xf, clamp, outBack, outExpo, prog, rand, smooth, wobble } from "../engine/math.ts";
import type { Scene, Word } from "../engine/types.ts";
import { type Style, acted, show, warmWords, wide } from "./common.ts";

const cache = new WeakMap<Scene, Word[]>();
const flat = (s: Scene) => {
  let w = cache.get(s);
  if (!w) cache.set(s, (w = s.shots.flatMap((x) => x.words)));
  return w;
};

/** Fractional position in the word list. Whole numbers mean a word is sitting centre stage. */
function where(words: Word[], t: number): number {
  let i = -1;
  while (i + 1 < words.length && words[i + 1]!.start - 0.07 <= t) i++;
  if (i < 0) return -1;
  const w = words[i]!;
  return i - 1 + outExpo(prog(t, w.start - 0.07, clamp((words[i + 1]?.start ?? 1e9) - w.start, 0.16, 0.42)));
}

/** Words queue in the distance, then rush past you one at a time. */
export const tunnel: Style = {
  id: "tunnel",
  name: "Depth tunnel",
  warm: (r, s) => warmWords(r, s, ["wide"]),
  draw(f) {
    const { r, t, pal, scene } = f;
    const c = 0.09 + 0.13 * pal.vivid;
    r.background("mesh", [lch(0.15, 0.05, pal.h1), lch(0.52, c, pal.h1), lch(0.68, c * 0.85, pal.h1 + 22), lch(0.88, 0.07, pal.h1 + 45)], {
      t, beat: f.beat, loud: f.loud, seed: scene.seed,
    });
    const half = wide(r);
    r.camera(Xf.id.t(wobble(scene.seed, t * 0.4) * 0.05, wobble(scene.seed + 1, t * 0.33) * 0.04, 0.04 * f.beat * f.motion).rz(wobble(scene.seed + 2, t * 0.2) * 0.025));
    const words = flat(scene);
    const p = where(words, t);
    const speed = clamp((p - where(words, t - 0.02)) / 0.02 / 14);

    // Dust that streaks when the words move.
    for (let i = 0; i < 46; i++) {
      const u = (rand(scene.seed, i) + t * 0.035 + p * 0.09) % 1;
      const z = -7 + u * 9.6;
      const a = rand(scene.seed, i + 100) * 6.283;
      const d = 0.5 + rand(scene.seed, i + 200) * 1.7;
      const at = Xf.id.t(Math.cos(a) * d * half * 0.8, Math.sin(a) * d, z);
      const len = 0.012 + speed * 0.5;
      const w = 0.005;
      const col = lch(0.95, 0.03, pal.h1 + 40, smooth(clamp(u * 3)) * clamp((1 - u) * 5) * 0.5);
      r.poly([[-w, 0], [w, 0], [w, 0.01], [-w, 0.01]], at.rx(-Math.PI / 2).s(1, len * 60, 1), col);
    }

    const from = Math.max(0, Math.floor(p) - 1);
    const to = Math.min(words.length - 1, Math.floor(p) + 5);
    for (let j = to; j >= from; j--) {
      const w = words[j]!;
      const u = j - p;
      // Do not show words that are still far off in time.
      const soon = 1 - smooth(prog(w.start - t, 1.6, 0.9));
      if (soon <= 0) continue;
      const text = show(w);
      const cap = Math.min(0.3 + 0.14 * w.weight, (half * 1.62) / r.ratio(text, "wide"));
      const side = (rand(scene.seed, j) - 0.5) * 2;
      let at: Xf;
      let alpha: number;
      let by = 0;
      if (u >= 0) {
        const far = Math.min(u, 4.5);
        at = Xf.id.t(side * 0.3 * Math.min(1, far) * half, -0.14 + far * 0.6, -far * 2.1).s(1 - Math.min(0.35, far * 0.2));
        alpha = far < 0.02 ? 1 : clamp(1.05 - far * 0.25);
        by = speed * 1.1 * Math.min(1, far * 2);
      } else {
        const v = -u;
        at = Xf.id.t(0, -0.14 - v * 0.75, v * v * 1.9).rx(-v * 0.7);
        alpha = (1 - v) ** 1.6;
        by = 0.4 + v * 2.6;
      }
      const near = u < 0.5;
      r.text(text, "wide", at, cap, {
        color: near ? lch(0.86, 0.06, pal.h1 + 20) : lch(0.8, 0.07, pal.h1),
        top: near ? lch(0.98, 0.015, pal.h1 + 40) : lch(0.9, 0.05, pal.h1),
        alpha: alpha * soon * (w.echo ? 0.65 : 1),
        by,
        each: near ? acted(f, w) : undefined,
        shadow: { color: lch(0.2, 0.09, pal.h1, 0.35), dx: 0, dy: -0.1, soft: 1, grow: 0.3 },
      });
      if (w.icon && u < 0.5 && u > -0.5) {
        const pop = outBack(prog(t, w.start + 0.06, 0.3));
        const width = r.ratio(text, "wide") * cap;
        const size = cap * 0.95;
        if (pop > 0) {
          const x = Math.min(width / 2 + size * 0.7, half - size * 0.6);
          r.icon(w.icon, at.t(x, cap * 0.62).rz(-0.2).s(pop), size, { color: lch(0.97, 0.03, pal.h1 + 40), alpha: alpha * 0.95, by: by * 0.4 });
        }
      }
    }
  },
};
