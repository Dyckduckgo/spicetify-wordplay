import type { IconName } from "../generated/icons.ts";
import { type RGBA, type Palette, lch, loud, luma } from "../engine/color.ts";
import { Xf, clamp, inCubic, lerp, outBack, outCubic, outExpo, pick, prog, rand, range } from "../engine/math.ts";
import type { Shot, Word } from "../engine/types.ts";
import { acted, type Frame, type Style, letterAt, live, row, rows, show, splits, warmWords, wide } from "./common.ts";

interface Paint {
  ink: RGBA;
  panel: RGBA;
  a: RGBA;
  b: RGBA;
}
const apart = (x: number, y: number) => Math.abs(((((x - y) % 360) + 540) % 360) - 180);
/** Printed-poster colours: one loud panel and one deep ink that never clash with it. */
function paint(p: Palette, seed: number): Paint {
  const panel = rand(seed, 40) < 0.5 ? p.h1 : p.h2;
  const ink = [264, 300, 352, 28, 152].sort((x, y) => apart(y, panel) + range(seed, y, 0, 30) - apart(x, panel) - range(seed, x, 0, 30))[0]!;
  return {
    // Darker panels need a darker ink to stay readable.
    ink: lch(ink === 152 ? 0.36 : luma(loud(panel)) > 0.5 ? 0.45 : 0.33, ink === 152 ? 0.14 : 0.29, ink),
    panel: loud(panel),
    a: lch(0.91, 0.045, ink + 40),
    b: lch(0.88, 0.1, panel + 35),
  };
}

type Layout = "band" | "full" | "arc" | "wave" | "scatter";
function layoutFor(s: Shot): Layout {
  const letters = s.words.reduce((a, w) => a + [...w.text].length, 0);
  const can: Layout[] = ["band", "band", "full"];
  if (letters >= 8 && s.words.length >= 2) can.push("arc", "arc");
  if (letters <= 9) can.push("wave", "wave");
  if (letters >= 5 && letters <= 12) can.push("scatter");
  return pick(can, s.seed, 1);
}

/** Bold italic posters, cut from coloured paper and swapped on every phrase. */
export const cutout: Style = {
  id: "cutout",
  name: "Cutout poster",
  warm: (r, s) => warmWords(r, s, ["poster"]),
  draw(f) {
    const { r, t, pal, scene } = f;
    const c = paint(pal, scene.seed);
    r.background("wash", [c.a, c.b, c.a, c.b], { t, beat: f.beat, loud: f.loud, seed: scene.seed });
    r.camera(Xf.id.t(0, 0, 0.035 * f.beat * f.motion));
    for (const l of live(scene, t)) shot(f, l.shot, l.age, l.out, c);
  },
};

/** Letters tumble off the page when a shot ends. */
const tumble = (seed: number, i: number, out: number) => {
  const q = out ** 1.6;
  return { x: range(seed, i, -0.9, 0.9) * q, y: (0.6 * out - 5.2 * out * out) * range(seed, i + 40, 0.7, 1.25), rot: range(seed, i + 80, -3, 3) * q };
};

function shot(f: Frame, s: Shot, age: number, out: number, c: Paint) {
  const { r, t } = f;
  const half = wide(r);
  const kind = layoutFor(s);
  // Everything jitters on a slow clock, like stop-motion.
  const tick = Math.floor(t * 9);
  const jig = (i: number, amt: number) => range(s.seed + tick * 13, i, -amt, amt);
  const inkOn = c.ink;
  const icon = s.words.filter((w) => w.icon).sort((a, b) => b.weight - a.weight)[0];
  const leaveWipe = inCubic(clamp(out * 1.3));

  if (kind === "band" || kind === "full") {
    const slant = range(s.seed, 2, -0.3, 0.3);
    const flip = rand(s.seed, 3) < 0.35 ? -1 : 1;
    const full = kind === "full";
    const p = outExpo(prog(age, 0, 0.42));
    const level = full ? 1.5 : 0.36;
    const edge = lerp(-1.7, level, p) - leaveWipe * 3;
    r.poly([[-half * 1.2, -1.6], [half * 1.2, -1.6], [half * 1.2, edge + slant * half * (full ? 0.2 : 1)], [-half * 1.2, edge - slant * half * (full ? 0.2 : 1)]], Xf.id.s(1, flip, 1), c.panel);
    const lines = rows(s.words, full ? 3 : 2);
    const set = lines.map((ws) => row(r, ws, "poster", half * (full ? 1.78 : 1.6), full ? 0.78 / Math.sqrt(lines.length) : 0.4, { gap: 0.36 }));
    const gap = full ? 0.2 : 0.17;
    const caps = set.reduce((a, q) => a + q.cap, 0);
    // Tall stacks shrink to stay on the page, tails of letters included.
    const fit = Math.min(1, (1.5 - gap * (set.length - 1)) / caps);
    const height = caps * fit + gap * (set.length - 1);
    let y = height / 2 + (full ? 0 : -flip * 0.2);
    const tilt = full ? 0 : Math.atan2(slant * flip, 1) * 0.45;
    let k = 0;
    for (const q of set) {
      y -= (q.cap * fit) / 2;
      for (const it of q.items) {
        letters(f, it.word, Xf.id.rz(tilt).t(it.x * fit, y), q.cap * fit, inkOn, out, s.seed + k++, (i) => jig(i + k * 20, 0.012));
      }
      y -= (q.cap * fit) / 2 + gap;
    }
    if (icon) sticker(f, icon, icon.icon!, [half * 0.74 * (rand(s.seed, 4) < 0.5 ? -1 : 1), flip * 0.68], 0.36, c, out, jig);
  } else if (kind === "arc") {
    const words = s.words;
    const text = words.map((w) => show(w)).join(" ");
    const radius = Math.max(0.9, half * 1.02);
    const cap = Math.min(0.27, (radius * 1.42) / r.ratio(text, "poster"));
    const total = r.ratio(text, "poster") * cap;
    let x = -total / 2;
    words.forEach((w, wi) => {
      const run = r.measure(show(w), "poster");
      const k = cap / run.cap;
      const n = run.glyphs.length;
      const chars = splitGlyphs(show(w));
      run.glyphs.forEach((g, i) => {
        const p = prog(t, letterAt(w, i, n), 0.22);
        if (p > 0) {
          const a = (x + (g.x + g.adv / 2) * k) / radius;
          const d = tumble(s.seed + wi, i, out);
          const at = Xf.id.t(Math.sin(a) * radius + d.x * 0.3, Math.cos(a) * radius - radius + 0.2 + d.y * 0.4).rz(-a + d.rot + jig(i + wi * 9, 0.02)).s(outBack(p));
          r.text(chars[i] ?? "", "poster", at, cap, { color: inkOn, alpha: (1 - prog(out, 0.6, 0.4)) * p });
        }
      });
      x += run.width * k + cap * 0.36;
    });
    const spots: [number, number, number][] = [[-half * 0.66, 0.66, 0.5], [half * 0.64, -0.64, 0.66], [-half * 0.72, -0.66, 0.36]];
    spots.forEach(([px, py, size], i) => {
      const p = outBack(prog(age, 0.05 + i * 0.07, 0.35));
      const name: IconName = i === 0 && icon ? icon.icon! : "asterisk";
      r.icon(name, Xf.id.t(px, py - inCubic(out) * 2.4).rz(name === "asterisk" ? tick * 0.09 * (i % 2 ? 1 : -1) : jig(i, 0.06)).s(p), size, { color: inkOn });
    });
  } else if (kind === "wave") {
    const words = s.words;
    const q = row(r, words, "poster", half * 1.24, 0.66, { gap: 0.4 });
    let g = 0;
    const count = words.reduce((a, w) => a + splitGlyphs(show(w)).length, 0);
    const up = rand(s.seed, 6) < 0.5;
    for (const it of q.items) {
      const start = g;
      letters(f, it.word, Xf.id.t(it.x, -0.05), q.cap, inkOn, out, s.seed + start, (i) => jig(i + start, 0.02), (i) => {
        const u = count > 1 ? (start + i) / (count - 1) : 0.5;
        const grow = up ? u : 1 - u;
        return { scale: lerp(0.72, 1.42, grow), y: Math.sin(u * Math.PI * 1.4 + 0.4) * 0.16 - 0.05, rot: Math.cos(u * 4) * 0.09 };
      });
      g += splitGlyphs(it.text).length;
    }
    if (icon) {
      sticker(f, icon, icon.icon!, [half * 0.72 * (up ? -1 : 1), 0.6], 0.42, c, out, jig);
      sticker(f, icon, icon.icon!, [-half * 0.76 * (up ? -1 : 1), -0.64], 0.26, c, out, jig);
    }
  } else {
    // Letters pinned across the page and joined with string.
    const list = s.words.flatMap((w) => splitGlyphs(show(w)).map((ch, i, all) => ({ ch, w, at: letterAt(w, i, all.length) })));
    const n = list.length;
    const pts = list.map((_, i): [number, number] => [lerp(-half * 0.8, half * 0.8, n > 1 ? i / (n - 1) : 0.5), (i % 2 ? -0.34 : 0.34) + range(s.seed, i + 7, -0.14, 0.14)]);
    for (let i = 1; i < n; i++) {
      const p = outCubic(prog(t, list[i]!.at, 0.2));
      if (p > 0) r.stroke([pts[i - 1]!, pts[i]!], Xf.id, 0.012, [c.ink[0], c.ink[1], c.ink[2], 0.7 * (1 - out)], 0, p);
    }
    list.forEach((l, i) => {
      const p = prog(t, l.at, 0.26);
      if (p <= 0) return;
      const d = tumble(s.seed, i, out);
      const [x, y] = pts[i]!;
      const cap = Math.min(0.4, (half * 2.1) / n);
      r.text(l.ch, "poster", Xf.id.t(x + d.x * 0.4, y + d.y * 0.4).rz(range(s.seed, i, -0.3, 0.3) + d.rot + jig(i, 0.03)).s(outBack(p, 2.4)), cap, { color: inkOn, outline: { color: c.a, width: 0.5 } });
    });
  }
}

/** Must match how the letter sheet splits words, so joined-up scripts stay in one piece. */
const splitGlyphs = (s: string) => (splits(s) ? [...s.normalize("NFC")] : [s]);

function letters(
  f: Frame, w: Word, at: Xf, cap: number, color: RGBA, out: number, seed: number,
  jig: (i: number) => number, shape?: (i: number) => { scale: number; y: number; rot: number },
) {
  const { r, t } = f;
  if (t < w.start - 0.06) return;
  const text = show(w);
  const n = [...text].length;
  r.text(text, "poster", at, cap, {
    color,
    alpha: (w.echo ? 0.7 : 1) * (1 - prog(out, 0.65, 0.35)),
    each: acted(f, w, (i) => {
      const p = prog(t, letterAt(w, i, n), 0.2);
      if (p <= 0) return null;
      const d = out > 0 ? tumble(seed, i, out) : { x: 0, y: 0, rot: 0 };
      const q = shape?.(i);
      return {
        x: d.x,
        y: (q?.y ?? 0) + d.y + jig(i),
        rot: (q?.rot ?? 0) + d.rot + jig(i + 50) + (1 - outCubic(p)) * 0.25,
        scale: (q?.scale ?? 1) * (0.6 + 0.4 * outBack(p, 2)),
        alpha: Math.min(1, p * 2.5),
        bx: (1 - p) * 0.35,
      };
    }),
  });
}

function sticker(f: Frame, w: Word, name: IconName, at: [number, number], size: number, c: Paint, out: number, jig: (i: number, a: number) => number) {
  const p = prog(f.t, w.start, 0.28);
  if (p <= 0) return;
  const half = wide(f.r);
  size *= Math.min(1, half / 1.1);
  const x = clamp(at[0], -half + size * 0.62, half - size * 0.62);
  f.r.icon(name, Xf.id.t(x, at[1] - inCubic(out) * 2.4).rz(jig(at[0] > 0 ? 3 : 5, 0.09) - 0.1).s(outBack(p, 2.6)), size, { color: c.ink });
}
