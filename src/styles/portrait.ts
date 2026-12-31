import { type RGBA, lch, night, toward } from "../engine/color.ts";
import { Xf, rand, wobble } from "../engine/math.ts";
import { type Frame, type Style, live, wide } from "./common.ts";
import { letter, voiceOf, warmType } from "./type.ts";

/** The artist's own picture, printed in the song's colours, with their name running behind the words. */
export const portrait: Style = {
  id: "portrait",
  name: "Spotlight",
  *warm(r, s, edit) {
    r.prepare("portrait");
    yield* warmType(r, s, edit.voices.map((v) => (v === "duet" ? "serif" : v)));
  },
  draw(f) {
    const { r, t, pal, scene } = f;
    const half = wide(r);
    const narrow = r.aspect < 1.15;
    const side = scene.seed % 2 ? 1 : -1;
    const c = colours(f);
    // Every phrase gets another print of the same picture.
    let n = 0;
    while (n + 1 < scene.shots.length && scene.shots[n + 1]!.start <= t) n++;
    const kind = Math.floor(rand(scene.seed, 31) * 5 + Math.floor(n / 2)) % 5;
    r.background("portrait", c, { t, beat: f.steady ? 0 : f.beat * Math.min(1.3, f.motion), loud: f.loud, seed: scene.seed, side: narrow ? 0 : side, kind, steady: f.steady });
    marquee(f, c[2]);
    const ink: RGBA = [c[3][0] * 0.5, c[3][1] * 0.5, c[3][2] * 0.5, 1];
    const drift = wobble(scene.seed, t * 0.2) * 0.02;
    r.camera(Xf.id.t(drift, 0, 0.03 * f.beat * f.motion));
    for (const l of live(scene, t, 0.24)) {
      letter(f, l.shot, l.out, narrow ? { x: 0, y: -0.86, from: "bottom", w: half * 1.7, h: 0.85, rows: 3, cap: 0.42 } : { x: -side * half * 0.46, y: -0.02, w: half * 0.92, h: 1.55, rows: 4, cap: 0.5 }, { ink, bright: pal.light > 0.8 }, voiceOf(f) === "duet" ? "serif" : voiceOf(f));
    }
  },
};

function colours(f: Frame): [RGBA, RGBA, RGBA, RGBA] {
  const { pal } = f;
  // A yellow cover has no dark side of its own, so its shadows take the second colour.
  const deep = Math.abs(pal.h1 - 92) < 34 ? night(pal.h2) : night(pal.h1);
  const v = pal.mono ? 0.25 : 0.6 + 0.4 * pal.vivid;
  return [lch(0.3, 0.13 * v, deep), lch(0.62, 0.21 * v, toward(pal.h1, pal.h3 ?? pal.h1, 0.4)), lch(0.94, 0.09 * v, toward(pal.h2, 80, 0.25)), lch(0.12, 0.06 * v, deep)];
}

/** The artist's name in hollow letters, sliding past behind everything else. */
function marquee(f: Frame, ink: RGBA) {
  const { r, t, scene, track } = f;
  const name = track.artist.toLocaleUpperCase().slice(0, 24);
  if (!name) return;
  const cap = 0.36;
  const w = (r.ratio(name, "wide") + 0.9) * cap;
  const half = r.aspect + 0.3;
  for (let row = 0; row < 3; row++) {
    const dir = row % 2 ? 1 : -1;
    const go = (((t * 0.11 * dir + rand(scene.seed, row)) % 1) + 1) % 1;
    for (let x = -half - w + go * w; x < half + w; x += w) r.text(name, "wide", Xf.id.t(x, 0.68 - row * 0.68, -0.3), cap, { color: ink, ring: 0.035, alpha: 0.16 + 0.05 * f.beat });
  }
}
