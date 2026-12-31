import { loudAt } from "../engine/analysis.ts";
import { lch, mix } from "../engine/color.ts";
import { TAU, Xf, clamp, lerp, outBack, outCubic, outExpo, prog, rand, smooth, wobble } from "../engine/math.ts";
import { type Style, wide } from "./common.ts";

/** For songs without lyrics and long breaks: the cover, with a ring that moves to the music. */
export const pulse: Style = {
  id: "pulse",
  name: "Cover pulse",
  warm: () => [],
  draw(f) {
    const { r, t, pal, scene, analysis } = f;
    const c = 0.08 + 0.12 * pal.vivid;
    r.background("mesh", [lch(0.13, 0.04, pal.h1), lch(0.36, c, pal.h1), lch(0.55, c, pal.h2), lch(0.8, 0.08, pal.h2)], { t, beat: f.beat, loud: f.loud, seed: scene.seed });
    const half = wide(r);
    const age = t - scene.start;
    const enter = outExpo(prog(age, 0, 0.8)) * (1 - smooth(prog(t, scene.end - 0.35, 0.35)));
    if (enter <= 0) return;
    const fit = Math.min(1, half / 1.15);
    const y = 0.14;
    r.camera(Xf.id.t(0, 0, 0.05 * f.beat * f.motion).ry(wobble(scene.seed, t * 0.2) * 0.12));

    const bars = 96;
    const inner = 0.62 * fit;
    for (let i = 0; i < bars; i++) {
      const u = i / bars;
      const mirror = Math.abs(u * 2 - 1);
      // Each bar shows a slightly older moment, so hits ripple around the ring.
      const v = loudAt(analysis, f.song - mirror * 0.85);
      const shimmer = 0.55 + 0.45 * wobble(i * 7 + 1, t * 3.2 + rand(9, i) * 20);
      const h = (0.02 + 0.24 * v * v * shimmer + 0.07 * f.beat * (1 - mirror)) * fit * enter;
      const at = Xf.id.t(0, y).rz(u * TAU + t * 0.05).t(0, inner + 0.03);
      const w = 0.011 * fit;
      r.poly([[-w, 0], [w, 0], [w, h], [-w, h]], at, mix(lch(0.86, 0.12, pal.h2), lch(0.95, 0.05, pal.h1), clamp(v)));
    }
    const size = 0.78 * fit * lerp(0.7, 1, enter) * (1 + 0.025 * f.beat * f.motion);
    const card = Xf.id.t(0, y).ry(Math.sin(t * 0.5) * 0.32).rx(Math.sin(t * 0.37) * 0.12);
    for (let i = 7; i >= 1; i--) {
      const s = size / 2;
      r.poly([[-s, -s], [s, -s], [s, s], [-s, s]], card.t(0, 0, -i * 0.011), lch(0.2 + 0.02 * (7 - i), 0.05, pal.h1, enter));
    }
    if (r.hasCover) r.coverCard(card, size, enter);
    else {
      const s = size / 2;
      r.poly([[-s, -s], [s, -s], [s, s], [-s, s]], card, lch(0.5, c, pal.h1, enter));
      for (const [k, l] of [[0.44, 0.12], [0.36, 0.17], [0.28, 0.12], [0.15, 0.8], [0.03, 0.1]] as const) r.disc(card, size * k, lch(l, 0.03, pal.h1, enter), 48);
    }

    const line = (text: string, font: "wide" | "slant", cap: number, py: number, wait: number, alpha: number) => {
      if (!text) return;
      const k = Math.min(cap, (half * 1.7) / r.ratio(text, font));
      r.text(text, font, Xf.id.t(0, py), k, {
        color: lch(0.96, 0.02, pal.h1),
        alpha: alpha * enter,
        each: (i, n) => {
          const p = prog(age, wait + (i / n) * 0.35, 0.4);
          return p <= 0 ? null : { y: (1 - outBack(p)) * -0.5, alpha: outCubic(p) };
        },
      });
    };
    line(f.track.title, "wide", 0.075, -0.72, 0.15, 1);
    line(f.track.artist, "slant", 0.05, -0.86, 0.35, 0.75);
  },
};
