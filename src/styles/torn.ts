import { type RGBA, lch, luma } from "../engine/color.ts";
import type { FontId } from "../engine/glyphs.ts";
import { Xf, clamp, inCubic, outCubic, pick, prog, rand, range } from "../engine/math.ts";
import type { Pose, Renderer } from "../engine/renderer.ts";
import type { Shot, Word } from "../engine/types.ts";
import { type Frame, type Style, actPose, letterAt, live, rows, show, splits, wide } from "./common.ts";
import { figure, figureOf, flat } from "./figure.ts";

const FACES: readonly FontId[] = ["block", "tower", "poster", "wide", "block", "slant"];
interface Scrap {
  ch: string;
  font: FontId;
  seed: number;
}
/** Every letter comes from a different magazine. */
function scraps(w: Word, seed: number): Scrap[] {
  const text = show(w);
  const chars = splits(text) ? [...text.normalize("NFC")] : [text];
  return chars.map((ch, i) => {
    const s = (seed ^ Math.imul(i + 1, 2654435761)) >>> 0;
    const big = rand(s, 1) < 0.62;
    return { ch: big ? ch.toLocaleUpperCase() : ch.toLocaleLowerCase(), font: pick(FACES, s, 2), seed: s };
  });
}
const wordSeed = (s: Shot, w: Word) => (s.seed + s.words.indexOf(w) * 7919) >>> 0;

/** A ransom-note zine: letters cut from magazines, slammed onto a photocopied cover. */
export const torn: Style = {
  id: "torn",
  name: "Torn paper",
  *warm(r, s) {
    for (const w of s.words) {
      for (const p of scraps(w, wordSeed(s, w))) yield r.measure(p.ch, p.font);
    }
  },
  draw(f) {
    const { r, t, pal, scene } = f;
    const hot = lch(0.6, 0.23, pal.vivid > 0.45 ? pal.h1 : 27);
    const loud = scene.kind === "chorus";
    r.background("zine", f.steady ? [lch(0.32, 0.01, pal.h1), loud ? lch(0.5, 0.15, 27) : lch(0.62, 0.02, 80), hot, hot] : [lch(0.13, 0.01, pal.h1), loud ? hot : lch(0.86, 0.02, 80), hot, hot], { t: f.steady ? 0 : t, beat: f.beat, loud: f.loud, seed: scene.seed });
    // Every heavy word rattles the camera.
    let hit = 0;
    for (const l of live(scene, t)) for (const w of l.shot.words) if (w.start <= t) hit = Math.max(hit, w.weight * Math.exp(-(t - w.start) * 9));
    const k = Math.floor(t * 24);
    const shake = f.steady ? 0 : 0.05 * hit * f.motion;
    r.camera(Xf.id.t(range(k, 1, -1, 1) * shake, range(k, 2, -1, 1) * shake, f.steady ? 0 : 0.12 * hit * f.motion).rz(range(k, 3, -0.5, 0.5) * shake));
    for (const l of live(scene, t)) shot(f, l.shot, l.out, hot, loud);
  },
};

function shot(f: Frame, s: Shot, out: number, hot: RGBA, loud: boolean) {
  const { r, t } = f;
  const half = wide(r);
  const lines = rows(s.words, half < 1 ? 4 : 3);
  const tick = Math.floor(t * 8);
  const sizes = lines.map((ws) => {
    const total = ws.reduce((a, w) => a + scraps(w, wordSeed(s, w)).reduce((b, p) => b + r.ratio(p.ch, p.font) + 0.34, 0), 0) + 0.42 * (ws.length - 1);
    return Math.min(0.42, (half * 1.64) / total);
  });
  const room = 1.62;
  const need = sizes.reduce((a, c) => a + c * 1.62, 0);
  const fit = Math.min(1, room / need);
  let y = (need * fit) / 2;
  lines.forEach((ws, i) => {
    const cap = sizes[i]! * fit;
    y -= cap * 0.81;
    const cut = ws.map((w) => scraps(w, wordSeed(s, w)));
    const widths = cut.map((ps) => ps.map((p) => (r.ratio(p.ch, p.font) + 0.34) * cap));
    let x = -(widths.flat().reduce((a, b) => a + b, 0) + 0.42 * cap * (ws.length - 1)) / 2;
    ws.forEach((w, wi) => {
      cut[wi]!.forEach((p, j) => {
        const wdt = widths[wi]![j]!;
        const cx = x + wdt / 2;
        x += wdt;
        const at = letterAt(w, j, cut[wi]!.length, 0.5, 0.2);
        const q = prog(t, at, f.steady ? 0.35 : 0.14);
        if (q <= 0) return;
        const act = w.act && t >= w.start ? actPose(f, w, j, cut[wi]!.length) : {};
        paste(r, p, cx, y, wdt, cap, act, q, out, tick, hot, loud, w.echo, f.steady);
      });
      x += 0.42 * cap;
    });
    y -= cap * 0.81;
  });
  // A photocopy of whoever the line is about, on its own scrap.
  const pic = figureOf(s);
  if (pic && t > pic.start) {
    const p = prog(t, pic.start, 0.16);
    const side = rand(s.seed, 5) < 0.5 ? -1 : 1;
    const at = Xf.id.t(side * half * 0.76, -0.42 - inCubic(out) * 2).rz(side * -0.12 + range(tick, 4, -0.03, 0.03)).s(1 + (1 - outCubic(p)) * 1.2);
    scrapShape(r, at, 0.6, 0.92, s.seed, [0.97, 0.96, 0.93, 1]);
    figure(f, s, at, 0.5, 0.8, flat([0.07, 0.07, 0.08, 1]), { fps: 8 });
  }
}

function paste(r: Renderer, p: Scrap, x: number, y: number, w: number, cap: number, act: Pose, q: number, out: number, tick: number, hot: RGBA, loud: boolean, echo: boolean, soft: boolean) {
  const kind = rand(p.seed, 3);
  const paper: RGBA = kind < 0.42 ? [0.96, 0.95, 0.91, 1] : kind < 0.68 ? [0.08, 0.08, 0.09, 1] : kind < 0.88 ? (loud ? [0.98, 0.86, 0.2, 1] : hot) : [0.74, 0.73, 0.7, 1];
  const ink: RGBA = luma(paper) > 0.3 ? [0.06, 0.06, 0.07, 1] : [0.97, 0.96, 0.92, 1];
  const slam = outCubic(q);
  const fall = inCubic(out) * (soft ? 0.12 : 1);
  const at = Xf.id
    .t(x + range(p.seed, 8, -1.4, 1.4) * fall, y + range(p.seed, 4, -0.09, 0.09) * cap - fall * range(p.seed, 9, 1.4, 2.6), (1 - slam) * 1.3)
    .rz(range(p.seed, 5, -0.13, 0.13) + range(tick + p.seed, 6, -0.014, 0.014) + fall * range(p.seed, 7, -2.5, 2.5) + (1 - slam) * 0.4)
    .t((act.x ?? 0) * cap, (act.y ?? 0) * cap)
    .ry(act.ry ?? 0)
    .rz(act.rot ?? 0)
    .s(act.scale ?? 1);
  const h = cap * range(p.seed, 10, 1.42, 1.66);
  // In steady mode scraps fade in and out instead of popping.
  const a = (soft ? q * (1 - out) : clamp(q * 3)) * (echo ? 0.8 : 1) * (act.alpha ?? 1);
  const white = soft ? 0.66 : 1;
  scrapShape(r, at.t(cap * 0.05, -cap * 0.07), w * 1.05, h * 1.02, p.seed, [0, 0, 0, 0.42 * a]);
  scrapShape(r, at, w * 1.07, h * 1.05, p.seed + 1, [white, white, white, a]);
  scrapShape(r, at, w * 0.98, h * 0.97, p.seed, [paper[0] * white, paper[1] * white, paper[2] * white, a]);
  r.text(p.ch, p.font, at, cap * range(p.seed, 11, 0.9, 1.06), { color: ink, alpha: a });
}

/** A rectangle with ragged edges. */
function scrapShape(r: Renderer, at: Xf, w: number, h: number, seed: number, color: RGBA) {
  const pts: [number, number][] = [[0, 0]];
  const edge = 7;
  const corners = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5], [-0.5, -0.5]] as const;
  const rough = Math.min(w, h) * 0.055;
  for (let c = 0; c < 4; c++) {
    for (let i = 0; i < edge; i++) {
      const u = i / edge;
      const [ax, ay] = corners[c]!;
      const [bx, by] = corners[c + 1]!;
      const n = range(seed, c * 10 + i, -1, 1) * rough;
      pts.push([(ax + (bx - ax) * u) * w + (c % 2 ? n : 0), (ay + (by - ay) * u) * h + (c % 2 ? 0 : n)]);
    }
  }
  pts.push(pts[1]!);
  r.poly(pts, at, color);
}
