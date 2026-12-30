import { type RGBA, fade, lch, night } from "../engine/color.ts";
import type { FontId } from "../engine/glyphs.ts";
import { TAU, Xf, clamp, outBack, prog, rand, range, smooth, wobble } from "../engine/math.ts";
import type { Shot, Word } from "../engine/types.ts";
import { type Frame, type Style, acted, live, rows, show, warmWords, wide } from "./common.ts";

const faceOf = (w: Word): FontId => (w.weight > 0.5 ? "sign" : "tube");

/** A neon sign over a blurred city. The tubes hang there unlit, and buzz on as each word is sung. */
export const neon: Style = {
  id: "neon",
  name: "Neon night",
  warm: (r, s) => warmWords(r, s, ["tube", "sign"]),
  draw(f) {
    const { r, t, pal, scene } = f;
    const h = night(pal.h1);
    const c = 0.08 + 0.08 * pal.vivid;
    r.background("bokeh", [lch(0.12, 0.045, h), lch(0.3, c, h), lch(0.72, 0.17, pal.h1 + 15), lch(0.75, 0.15, pal.h2)], {
      t: f.song, beat: f.beat, loud: f.loud, seed: scene.seed,
    });
    r.camera(Xf.id.t(wobble(scene.seed, t * 0.25) * 0.05, 0, 0.03 * f.beat * f.motion).ry(wobble(scene.seed + 1, t * 0.18) * 0.14));
    for (const l of live(scene, t)) {
      // The wet street mirrors the sign.
      sign(f, l.shot, l.out, true);
      sign(f, l.shot, l.out, false);
    }
  },
};

/** 0 = off, 1 = fully lit. Real tubes stutter before they catch. */
function glow(f: Frame, w: Word, i: number, out: number): number {
  const age = f.t - w.start + 0.03;
  if (age <= 0) return 0;
  const hum = 0.93 + 0.07 * Math.sin(f.t * 21 + i * 3);
  const base = f.steady ? smooth(prog(age, 0, 0.35)) : age < 0.26 ? (rand(i + 1, Math.floor(age * 24)) < 0.5 ? 0.25 : 1) : 1;
  return base * hum * (1 - prog(out, 0, 0.35));
}

function sign(f: Frame, s: Shot, out: number, mirror: boolean) {
  const { r, t, pal } = f;
  const half = wide(r);
  const lines = rows(s.words, half < 1 ? 4 : 3);
  const gap = 0.45;
  const scaleOf = (w: Word) => (faceOf(w) === "sign" ? 1.4 : 0.72);
  const natural = lines.map((ws) => ws.reduce((a, w) => a + r.ratio(show(w), faceOf(w)) * scaleOf(w), 0) + gap * (ws.length - 1));
  const caps = natural.map((n) => Math.min(0.32, (half * 1.5) / n));
  // Leave room for the frame above and below.
  const cap = Math.min(...caps, 1.42 / (2 * lines.length));
  const lead = cap * 2;
  const lift = 0.1;
  // Power is cut at once, so the next sign never shares the wall with this one.
  const gone = prog(out, 0, 0.35);
  const root = mirror ? Xf.id.t(0, -0.86).s(1, -0.62, 1).t(0, 0.86 + 0.02) : Xf.id;
  const alpha = mirror ? 0.2 : 1;
  const widest = Math.max(...natural) * cap;
  const tall = lead * lines.length;

  lines.forEach((ws, i) => {
    let x = (-natural[i]! * cap) / 2;
    const y = ((lines.length - 1) / 2 - i) * lead + lift;
    ws.forEach((w, wi) => {
      const font = faceOf(w);
      const c = cap * scaleOf(w);
      const text = show(w);
      const width = r.ratio(text, font) * c;
      const each = acted(f, w);
      const at = root.t(x + width / 2, y - (font === "sign" ? cap * 0.1 : 0));
      x += width + gap * cap;
      const hue = font === "sign" ? pal.h1 + 15 : (wi + i) % 2 ? pal.h2 : pal.h1 + 65;
      const on = glow(f, w, i * 9 + wi, out);
      const fat = font === "sign" ? 0.09 : 0.02;
      if (!mirror) r.text(text, font, at, c, { each, color: lch(0.36, 0.02, hue), alpha: (1 - on) * 0.75 * (1 - gone), grow: fat - 0.02, shadow: { color: [0, 0, 0, 0.5], dx: 0.05, dy: -0.07, soft: 0.2 } });
      if (on <= 0.02) return;
      r.additive(true);
      const n = Math.max(2, Math.round(width / (c * 0.9)));
      const halo = lch(0.6, 0.23, hue, 0.075 * on * alpha * (0.85 + 0.3 * f.beat * (f.steady ? 0 : 1)));
      for (let k = 0; k < n; k++) ball(f, at.t(((k + 0.5) / n - 0.5) * width, 0, -0.02), c * 1.55, halo);
      const blur = mirror ? 0.5 : 0;
      r.text(text, font, at, c, { each, color: lch(0.62, 0.25, hue), alpha: 0.65 * on * alpha, soft: 0.55, grow: 0.2 + fat, by: blur });
      r.text(text, font, at, c, { each, color: lch(0.7, 0.23, hue), alpha: 0.95 * on * alpha, soft: 0.1, grow: 0.06 + fat, by: blur });
      r.additive(false);
      if (!mirror) r.text(text, font, at, c, { each, color: lch(0.96, 0.05, hue), alpha: on * (w.echo ? 0.7 : 1), grow: fat - 0.05, soft: 0.02 });
    });
  });

  // A tube frame bends around the sign once the phrase is under way.
  const pic = s.words.find((w) => w.icon);
  if (rand(s.seed, 2) < 0.6 || pic) {
    const p = smooth(prog(t, s.start + 0.1, 0.9)) * (1 - gone);
    const w = Math.min(half * 0.95, widest / 2 + 0.17);
    const h = tall / 2 + 0.06;
    const pts = frame(w, h, 0.13);
    const col = lch(0.72, 0.2, pal.h2, 0.85 * alpha);
    const at = root.t(0, lift);
    r.additive(true);
    r.stroke(pts, at, 0.075, fade(col, 0.16), 0, p);
    r.stroke(pts, at, 0.034, fade(col, 0.5), 0, p);
    r.additive(false);
    if (!mirror) r.stroke(pts, at, 0.012, lch(0.96, 0.05, pal.h2), 0, p);
    if (pic) {
      const on = glow(f, pic, 77, out);
      const size = 0.24;
      const spot = at.t(w * (rand(s.seed, 4) < 0.5 ? -0.8 : 0.8), h).rz(range(s.seed, 6, -0.15, 0.15)).s(outBack(clamp(on * 1.2)));
      if (on > 0) {
        r.additive(true);
        ball(f, spot, size * 1.1, lch(0.6, 0.2, 60, 0.2 * on * alpha));
        r.icon(pic.icon!, spot, size, { color: lch(0.72, 0.18, 60), ring: 0.14, soft: 0.14, alpha: on * alpha });
        r.additive(false);
        if (!mirror) r.icon(pic.icon!, spot, size, { color: lch(0.96, 0.06, 70), ring: 0.05, alpha: on });
      }
    }
  }
}

function ball(f: Frame, at: Xf, radius: number, c: RGBA) {
  const pts: [number, number][] = [[0, 0]];
  for (let i = 0; i <= 20; i++) pts.push([Math.cos((i / 20) * TAU) * radius, Math.sin((i / 20) * TAU) * radius]);
  f.r.poly(pts, at, c, [c[0], c[1], c[2], 0]);
}
function frame(w: number, h: number, rad: number): [number, number][] {
  const out: [number, number][] = [];
  const corner = (cx: number, cy: number, from: number) => {
    for (let i = 0; i <= 6; i++) out.push([cx + Math.cos(from - (i / 6) * (TAU / 4)) * rad, cy + Math.sin(from - (i / 6) * (TAU / 4)) * rad]);
  };
  out.push([-w * 0.2, h]);
  corner(w - rad, h - rad, TAU / 4);
  corner(w - rad, -h + rad, 0);
  corner(-w + rad, -h + rad, -TAU / 4);
  corner(-w + rad, h - rad, TAU / 2);
  out.push([-w * 0.32, h]);
  return out;
}
