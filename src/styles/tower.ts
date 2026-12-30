import type { Renderer } from "../engine/renderer.ts";
import { lch, mix } from "../engine/color.ts";
import { Xf, clamp, lerp, outBack, outCubic, prog, rand, smooth, wobble } from "../engine/math.ts";
import type { Scene, Word } from "../engine/types.ts";
import { acted, type Style, letterAt, show, splits, warmWords, wide } from "./common.ts";

interface Storey {
  /** Tiny words share a floor with the next one: "A DOLLAR", not a giant "A". */
  words: Word[];
  text: string;
  left: boolean;
  h: number;
  stretch: number;
  /** Letter height within the floor. Scripts with marks above and below need headroom. */
  cap: number;
  yaw: number;
}
const GAP = 0.045;
const cache = new WeakMap<Scene, { width: number; list: Storey[] }>();

function build(r: Renderer, scene: Scene, width: number): Storey[] {
  const hit = cache.get(scene);
  if (hit && Math.abs(hit.width - width) < 0.01) return hit.list;
  let l = 0;
  let rr = 0;
  let seed = 0;
  let last = false;
  const floors: Word[][] = [];
  for (const s of scene.shots) {
    let open = false;
    for (const w of s.words) {
      if (open) floors[floors.length - 1]!.push(w);
      else floors.push([w]);
      open = !open && [...show(w)].length <= 2;
    }
  }
  const list = floors.map((words): Storey => {
    const text = words.map((w) => show(w, true)).join(" ");
    const ratio = r.ratio(text, "tower");
    const h = clamp(width / ratio, 0.2, 0.5 + 0.16 * words[words.length - 1]!.weight);
    const cap = splits(text) ? h : h * 0.66;
    const stretch = clamp(width / (ratio * cap), 0.5, splits(text) ? 2.6 : 1.5);
    // Left, then right, so it reads in order. Only a badly lopsided tower gets a second floor on the same side.
    const left = Math.abs(l - rr) > 0.75 ? l < rr : !last;
    last = left;
    if (left) l += h + GAP;
    else rr += h + GAP;
    return { words, text, left, h, cap, stretch, yaw: (left ? 1 : -1) * lerp(0.1, 0.3, rand(scene.seed, seed++)) };
  });
  cache.set(scene, { width, list });
  return list;
}

/** Every word adds a floor to a corner tower that climbs away from you. */
export const tower: Style = {
  id: "tower",
  name: "Word tower",
  warm: (r, s) => warmWords(r, s, ["tower"], true),
  draw(f) {
    const { r, t, pal, scene } = f;
    const c = 0.1 + 0.13 * pal.vivid;
    const night = lch(0.17, 0.07, pal.h1);
    const hot = lch(0.5, c, pal.h1 + 25);
    r.background("dusk", [night, lch(0.34, c * 0.85, pal.h1), hot, lch(0.7, 0.18, pal.h1 + 50)], { t, beat: f.beat, loud: f.loud, seed: scene.seed });

    const width = Math.min(1.42, wide(r) * 1.02);
    const all = build(r, scene, width);
    let i = -1;
    while (i + 1 < all.length && all[i + 1]!.words[0]!.start - 0.08 <= t) i++;
    const turn = i < 0 ? 0 : lerp(all[i - 1]?.yaw ?? 0, all[i]!.yaw, outCubic(prog(t, all[i]!.words[0]!.start - 0.08, 0.6)));
    // Faces take the colour opposite the sky, so the tower glows against it.
    const hue = pal.h1 + 180;
    // Bright rows rolling up the screen flicker, so the steady setting softens them.
    const soft = f.steady ? 0.42 : 0;
    const ink = mix(lch(0.88, 0.13, hue), night, soft);
    const shade = mix(lch(0.7, 0.13, hue), night, soft);
    const up = { l: 0, r: 0 };
    const draws: { s: Storey; y: number; p: number }[] = [];
    for (let j = i; j >= 0 && j > i - 44; j--) {
      const s = all[j]!;
      const side = s.left ? "l" : "r";
      const p = prog(t, s.words[0]!.start - 0.08, f.steady ? 0.7 : 0.34);
      draws.push({ s, y: up[side], p });
      up[side] += (s.h + GAP) * outBack(p, 1.1);
      if (up.l > 7 && up.r > 7) break;
    }
    // Stand close to a short tower and step back as it grows.
    // In a slim window there is no room to lean in or swing sideways.
    const slim = clamp((wide(r) - 0.5) / 0.7);
    const tall = smooth(clamp(Math.max(up.l, up.r) / 1.9));
    r.camera(
      Xf.id
        .t(-turn * 0.5 * slim, lerp(-0.34, -0.93, tall) + 0.02 * f.beat * f.motion, lerp(lerp(-0.9, 0.35, slim), lerp(-1.2, -0.6, slim), tall))
        .rx(lerp(-0.18, -0.5, tall))
        .ry(turn + wobble(scene.seed, t * 0.16) * 0.16),
    );
    // Far floors first, so near ones cover them.
    for (const { s, y, p } of draws.reverse()) {
      const far = smooth(prog(y, 1.4, 4.2));
      if (far >= 1) continue;
      const face = s.left ? ink : shade;
      const inner = r.ratio(s.text, "tower") * s.cap * s.stretch;
      const a = 0.72;
      const at = Xf.id
        .ry(s.left ? -a : a)
        .t((s.left ? -1 : 1) * (0.03 + Math.max(inner, width * 0.3) / 2), y + s.h / 2, 0);
      const starts = s.words.flatMap((w, wi) => {
        const n = [...show(w, true)].length;
        return Array.from({ length: n + Number(wi < s.words.length - 1) }, (_, k) => letterAt(w, k, n, 0.4, 0.16));
      });
      const last = s.words[s.words.length - 1]!;
      const fresh = (1 - prog(t, last.end, 0.5)) * (f.steady ? 0.15 : 1);
      r.text(s.text, "tower", at, s.cap, {
        color: mix(mix(face, lch(0.99, 0.03, hue), fresh * 0.55), night, far),
        top: mix(mix(lch(0.95, 0.09, hue), lch(1, 0, 0), fresh * 0.5), night, Math.max(soft, far * 0.9)),
        alpha: (1 - far) * Math.min(1, p * 4) * (last.echo ? 0.7 : 1),
        stretch: s.stretch,
        by: (1 - outCubic(p)) * (f.steady ? 0.3 : 1.2),
        depth: { amount: 0.1, near: mix(lch(0.45, 0.12, hue), night, far), far: mix(lch(0.28, 0.09, pal.h1), night, far), steps: 6 },
        each: acted(f, last, (k) => {
          const q = prog(t, starts[k] ?? starts[0]!, 0.26);
          return q <= 0 ? null : { y: -(1 - outBack(q, 1.3)) * 0.8, alpha: Math.min(1, q * 3) };
        }),
      });
    }
  },
};
