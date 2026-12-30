import { lch, night } from "../engine/color.ts";
import { Xf, inOut, outCubic, prog, rand, range } from "../engine/math.ts";
import type { Shot } from "../engine/types.ts";
import { acted, type Frame, type Style, letterAt, live, row, rows, show, warmWords, wide } from "./common.ts";

const WHITE = [1, 1, 1, 1] as const;

/** Words written with a finger on a fogged-up window, with the city outside. They run, then mist over. */
export const rain: Style = {
  id: "rain",
  name: "Rain window",
  warm: (r, s) => warmWords(r, s, ["foggy"]),
  draw(f) {
    const { r, t, pal, scene } = f;
    r.mask(() => {
      for (const l of live(scene, t, 0.5)) write(f, l.shot, l.out);
    });
    const h = night(pal.h1);
    const c = 0.05 + 0.05 * pal.vivid;
    r.background("rain", [lch(0.12, 0.03, h), lch(0.24, c, h), lch(0.8, 0.14, 62), lch(0.71, 0.03, h)], {
      t, beat: f.beat, loud: f.loud, seed: scene.seed,
    });
  },
};

function write(f: Frame, s: Shot, out: number) {
  const { r, t } = f;
  const half = wide(r);
  const lines = rows(s.words, half < 1 ? 4 : 3);
  const set = lines.map((ws) => row(r, ws, "foggy", half * 1.66, 0.5 / Math.sqrt(lines.length * 0.75), { gap: 0.55 }));
  const cap = Math.min(...set.map((q) => q.cap)) * 1.05;
  const lead = cap * 1.62;
  // Fog creeps back over a finished phrase from the edges of each stroke.
  const mist = outCubic(out);
  set.forEach((q, i) => {
    const y = ((set.length - 1) / 2 - i) * lead + 0.06;
    const k = cap / q.cap;
    q.items.forEach((it, wi) => {
      const w = it.word;
      if (t < w.start - 0.05) return;
      const text = show(w);
      const at = Xf.id.t(it.x * k, y).rz(range(s.seed, i * 7 + wi, -0.035, 0.035));
      r.text(text, "foggy", at, cap, {
        color: WHITE,
        alpha: (1 - mist) * (w.echo ? 0.6 : 1),
        grow: 0.17 - mist * 0.4,
        soft: 0.03 + mist * 0.3,
        each: acted(f, w, (j, n) => {
          const p = prog(t, letterAt(w, j, n, 0.8, 0.5), 0.16);
          return p <= 0 ? null : { alpha: p, y: (1 - outCubic(p)) * 0.12 };
        }),
      });
      // Water gathers at the foot of a letter and runs.
      const runs = w.weight > 0.5 ? 2 : rand(s.seed, wi + i * 5) < 0.5 ? 1 : 0;
      for (let d = 0; d < runs; d++) {
        const seed = i * 40 + wi * 5 + d;
        const age = t - w.end - range(s.seed, seed, 0.05, 0.5);
        if (age <= 0) continue;
        const long = range(s.seed, seed + 1, 0.12, 0.42) * inOut(prog(age, 0, 2.4)) + 0.02;
        const x = it.x * k + range(s.seed, seed + 2, -0.42, 0.42) * it.width * k;
        const top = y - cap * 0.42;
        const a = (1 - mist) * 0.9;
        const wdt = cap * 0.022;
        r.poly([[-wdt * 0.5, 0], [wdt * 0.5, 0], [wdt, -long], [-wdt, -long]], Xf.id.t(x, top), [1, 1, 1, a * 0.8]);
        r.disc(Xf.id.t(x, top - long).s(1, 1.35), wdt * 1.7, [1, 1, 1, a], 14);
      }
    });
  });
}
