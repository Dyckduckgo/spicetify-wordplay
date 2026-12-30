import { type RGBA, fade, lch } from "../engine/color.ts";
import { Xf, inCubic, outBack, outExpo, pick, prog, range, wobble } from "../engine/math.ts";
import type { Shot } from "../engine/types.ts";
import { acted, type Frame, type Style, letterAt, live, row, rows, show, warmWords, wide } from "./common.ts";

/** Album art fills the screen; huge tilted slabs of type slam in and get whipped away. */
export const blocks: Style = {
  id: "blocks",
  name: "Cover blocks",
  warm: (r, s) => warmWords(r, s, ["block"], true),
  draw(f) {
    const { r, t, pal, scene } = f;
    const c = 0.1 + 0.1 * pal.vivid;
    r.background("cover", [lch(0.2, c * 0.6, pal.h1), lch(0.5, c, pal.h1), lch(0.6, c, pal.h2), lch(0.7, c, pal.h2)], {
      t, beat: f.beat, loud: f.loud, seed: scene.seed,
    });
    const k = f.motion;
    r.camera(
      Xf.id
        .t(wobble(scene.seed, t * 0.35) * 0.05, wobble(scene.seed + 1, t * 0.3) * 0.04, 0.05 * f.beat * k)
        .ry(wobble(scene.seed + 2, t * 0.25) * 0.09)
        .rz(wobble(scene.seed + 3, t * 0.2) * 0.02),
    );
    for (const l of live(scene, t)) shot(f, l.shot, l.out);
  },
};

function shot(f: Frame, s: Shot, out: number) {
  const { r, t, pal } = f;
  const half = wide(r);
  const lines = rows(s.words, half < 1 ? 4 : 3);
  const room = 1.55;
  const maxCap = Math.min(0.62, (room / lines.length) * 0.7) * (0.9 + 0.15 * s.intensity);
  const set = lines.map((ws) => row(r, ws, "block", half * 2 * (half < 1 ? 0.76 : 0.84), maxCap, { upper: true, gap: 0.36 }));
  const lead = 0.17;
  const height = set.reduce((a, q) => a + q.cap, 0) + lead * (set.length - 1);
  let y = height / 2;
  const lean = pick([-1, 1], s.seed, 9);
  const flip = s.index % 2;

  set.forEach((line, i) => {
    y -= line.cap / 2;
    const dir = (i + flip) % 2 ? 1 : -1;
    // The two colours sit away from the cover's main hue so the words always lift off it.
    const hue = (i + flip) % 2 ? pal.h1 + 165 : pal.h1 + 75;
    const face: RGBA = lch(0.8, 0.17, hue);
    const top: RGBA = lch(0.93, 0.08, hue);
    const side: RGBA = lch(0.5, 0.15, hue);
    const deep: RGBA = lch(0.2, 0.07, hue);
    const gone = inCubic(out);
    const base = Xf.id
      .t(range(s.seed, i, -0.05, 0.05) * half + dir * gone * half * 2.4, y + range(s.seed, i + 20, -0.02, 0.02), 0)
      .rz(lean * range(s.seed, i + 5, 0.03, 0.09))
      .ry(dir * range(s.seed, i + 8, 0.12, 0.3) * lean);
    for (const it of line.items) {
      const w = it.word;
      if (t < w.start - 0.06) continue;
      const text = show(w, true);
      const n = [...text].length;
      const pop = 1 + 0.05 * f.beat * f.motion * (w.weight > 0.5 ? 1 : 0.3);
      r.text(text, "block", base.t(it.x, 0, 0), line.cap, {
        color: face,
        top,
        alpha: (1 - gone) * (w.echo ? 0.75 : 1),
        bx: out > 0 ? gone * 3.2 : 0,
        depth: { amount: 0.3, near: side, far: deep, dx: -dir * 0.12, dy: -0.2, steps: 14 },
        shadow: { color: fade([0, 0, 0, 1], 0.5), dx: 0.06, dy: -0.26, soft: 0.8, grow: 0.2 },
        each: acted(f, w, (j) => {
          const p = prog(t, letterAt(w, j, n, 0.5, 0.2), 0.3);
          if (p <= 0) return null;
          const q = outExpo(p);
          return { z: (1 - q) * 3.4, y: (1 - q) * 0.4, scale: pop * (0.9 + 0.1 * outBack(p)), alpha: Math.min(1, p * 5), rot: (1 - q) * dir * 0.3, by: (1 - q) * 0.9 };
        }),
      });
    }
    y -= line.cap / 2 + lead;
  });
}
