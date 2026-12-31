import { type RGBA, lch, mix, toward } from "../engine/color.ts";
import { TAU, Xf, clamp, hash, inOut, lerp, outCubic, prog, rand, smooth, wobble } from "../engine/math.ts";
import type { Renderer } from "../engine/renderer.ts";
import type { Shot } from "../engine/types.ts";
import { type Frame, type Style, acted, row, rows, show, warmWords, wide } from "./common.ts";

const COUNT = 2600;
interface Cloud {
  /** x, y and the index of the word each speck belongs to. */
  at: Float32Array;
  rows: { word: number; x: number; y: number; cap: number }[];
}
const clouds = new WeakMap<Shot, Map<string, Cloud>>();

/** Places every speck inside the letters of a phrase. Done once per phrase and window shape. */
function cloud(r: Renderer, s: Shot): Cloud {
  const half = wide(r);
  const key = half.toFixed(2);
  const known = clouds.get(s) ?? new Map<string, Cloud>();
  clouds.set(s, known);
  const hit = known.get(key);
  if (hit) return hit;
  const lines = rows(s.words, half < 1 ? 4 : 3);
  const set = lines.map((ws) => row(r, ws, "wide", half * 1.72, 0.44, { gap: 0.5 }));
  const cap = Math.min(...set.map((q) => q.cap), 1.5 / (1.55 * set.length));
  const spots: [number, number, number][] = [];
  const place: Cloud["rows"] = [];
  set.forEach((q, i) => {
    const k = cap / q.cap;
    const y = ((set.length - 1) / 2 - i) * cap * 1.55;
    for (const it of q.items) {
      const word = s.words.indexOf(it.word);
      place.push({ word, x: it.x * k, y, cap });
      const run = r.measure(it.text, "wide");
      const u = cap / run.cap;
      for (const { g, x } of run.glyphs) {
        for (const [px, py] of g.dots ?? []) spots.push([it.x * k + (x + g.x0 + px - run.width / 2) * u, y + (g.y0 + py) * u - cap / 2, word]);
      }
    }
  });
  const at = new Float32Array(COUNT * 3);
  const seed = hash(s.words.map((w) => w.text).join(" ")) ^ s.seed;
  for (let i = 0; i < COUNT; i++) {
    // An even spread over everything there is to fill, then a random pick inside each share.
    const p = spots[Math.min(spots.length - 1, Math.floor(((i + rand(seed, i)) / COUNT) * spots.length))];
    if (p) at.set(p, ((i * 1301) % COUNT) * 3);
  }
  const made = { at, rows: place };
  known.set(key, made);
  if (known.size > 3) known.delete(known.keys().next().value!);
  return made;
}

/** Words made of thousands of glowing specks. When a phrase ends they fly off and become the next one. */
export const stardust: Style = {
  id: "stardust",
  name: "Stardust",
  *warm(r, s) {
    yield* warmWords(r, s, ["wide"]);
    yield cloud(r, s);
  },
  draw(f) {
    const { r, t, pal, scene } = f;
    const h = pal.h1;
    r.background("mesh", [lch(0.09, 0.06, h), lch(0.19, 0.11, h), lch(0.32, 0.14, pal.h2), lch(0.36, 0.14, toward(h, pal.h2, 0.5))], { t: t * 0.7, beat: f.beat, loud: f.loud * 0.5, seed: scene.seed });
    r.camera(Xf.id.t(wobble(scene.seed, t * 0.2) * 0.03, 0, 0.05 * f.beat * f.motion + 0.04 * Math.sin(t * 0.3)).ry(wobble(scene.seed + 2, t * 0.16) * 0.2).rx(wobble(scene.seed + 3, t * 0.14) * 0.1));
    letters(f);
    r.additive(true);
    specks(f);
    r.additive(false);
  },
};

function specks(f: Frame) {
  const { r, t, scene, pal } = f;
  const half = wide(r);
  const list = scene.shots;
  let n = -1;
  while (n + 1 < list.length && list[n + 1]!.start - 0.12 <= t) n++;
  const now = list[n];
  const was = list[n - 1];
  const a = now ? cloud(r, now) : null;
  const b = was && now && now.start - was.end < 0.6 ? cloud(r, was) : null;
  const gone = now ? smooth(prog(t, now.end, 0.7)) : 1;
  const hot = lch(0.93, 0.09, toward(pal.h2, 80, 0.35));
  const cool = lch(0.72, 0.17, pal.h1);
  const warm = lch(0.8, 0.17, pal.h2);
  const kick = f.beat * f.motion;
  const lit = clamp(0.75 + 0.25 * f.loud);
  for (let i = 0; i < COUNT; i++) {
    const s1 = rand(scene.seed, i);
    const s2 = rand(scene.seed, i + 5000);
    const s3 = rand(scene.seed, i + 9000);
    // Left alone, the specks turn slowly in a wide, flat galaxy.
    const ang = s1 * TAU + t * (0.05 + 0.1 * (1 - s2));
    const rad = (0.25 + 1.15 * Math.sqrt(s2)) * (1 + 0.05 * kick);
    let x = Math.cos(ang) * rad * Math.max(1, half * 0.92);
    let y = Math.sin(ang) * rad * 0.62 + (s3 - 0.5) * 0.25;
    let z = Math.sin(ang * 2 + s3 * 6) * 0.35 - 0.25;
    let on = 0;
    if (a && now) {
      const w = now.words[a.at[i * 3 + 2]!] ?? now.words[0]!;
      const start = w.start - 0.2;
      if (b) {
        const hold = 1 - smooth(prog(t, now.start - 0.12 + s3 * 0.1, 0.5));
        x = lerp(x, b.at[i * 3]!, hold);
        y = lerp(y, b.at[i * 3 + 1]!, hold);
        z = lerp(z, 0, hold);
        on = hold * 0.8;
      }
      const p = inOut(prog(t, start + s1 * 0.12, 0.42));
      const q = p * (1 - gone);
      const arc = Math.sin(p * Math.PI) * 0.22;
      const jig = 0.004 + 0.012 * kick * (w.weight > 0.6 ? 1 : 0.4);
      const tx = a.at[i * 3]! + wobble(i, t * 1.7) * jig;
      const ty = a.at[i * 3 + 1]! + wobble(i + 77, t * 1.7) * jig;
      const ox = -(ty - y) * arc * (s2 - 0.5) * 2;
      const oy = (tx - x) * arc * (s2 - 0.5) * 2;
      x = lerp(x, tx, q) + ox;
      y = lerp(y, ty, q) + oy;
      z = lerp(z, 0, q) + arc * (s3 - 0.3);
      on = Math.max(on * (1 - p), q);
    }
    const tw = 0.6 + 0.4 * Math.sin(t * (2 + s1 * 5) + s2 * 40);
    const size = (0.0052 + 0.0075 * s3 * s3) * (1 + (1 - on) * 0.9 * s1) * (r.aspect < 1 ? 0.8 : 1);
    const base = s2 < 0.5 ? cool : warm;
    const c: RGBA = mix(base, hot, on * (0.55 + 0.45 * s1));
    r.speck(x, y, z, size, [c[0], c[1], c[2], (0.42 + 0.58 * on) * (0.6 + 0.4 * tw) * lit]);
  }
}

/** A thin body of light behind the specks, so the words stay easy to read. */
function letters(f: Frame) {
  const { r, t, scene, pal } = f;
  for (const s of scene.shots) {
    if (s.start > t || s.end + 0.3 < t) continue;
    for (const p of cloud(r, s).rows) {
      const w = s.words[p.word]!;
      const k = prog(t, w.start + 0.08, 0.35) * (1 - outCubic(prog(t, s.end - 0.05, 0.3)));
      if (k <= 0) continue;
      r.text(show(w), "wide", Xf.id.t(p.x, p.y), p.cap, {
        color: lch(0.7, 0.19, pal.h1), top: lch(0.84, 0.17, pal.h2),
        alpha: k * (w.weight > 0.6 ? 0.8 : 0.6) * (w.echo ? 0.7 : 1),
        each: acted(f, w),
      });
    }
  }
}
