import { type RGBA, lch, night } from "../engine/color.ts";
import { Xf, clamp, outBack, prog, rand } from "../engine/math.ts";
import type { Shot, Word } from "../engine/types.ts";
import { acted, type Frame, type Style, letterAt, live, row, rows, show, splits, warmWords, wide } from "./common.ts";

/** One art pixel. The view is always 90 of them tall. */
const U = 2 / 90;

/** A cosy pixel-art room on a rainy night. The lyrics arrive in a game-style speech box. */
export const pixel: Style = {
  id: "pixel",
  name: "Pixel room",
  warm: (r, s) => warmWords(r, s, ["pixel"]),
  draw(f) {
    const { t, pal, scene } = f;
    room(f);
    const now = live(scene, t, 0.05).at(-1);
    box(f, now?.shot ?? null);
    const pic = now?.shot.words.filter((w) => w.icon && w.start <= t).at(-1);
    if (pic) thought(f, pic, pal.h2);
  },
};

const at = Xf.id.t(0, -1).s(U);
type Px = (x: number, y: number, w: number, h: number, c: RGBA) => void;

function room(f: Frame) {
  const { r, t, pal, scene } = f;
  const px: Px = (x, y, w, h, c) => r.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], at, c);
  const edge = Math.ceil(wide(r) * 45) + 2;
  const h1 = night(pal.h1);
  const slow = Math.floor(t * 4);
  const c = (L: number, C: number, h: number, a = 1) => lch(L, C, h, a);

  // Wall and floor.
  px(-edge, 0, edge * 2, 90, c(0.25, 0.055, h1));
  for (let x = -Math.ceil(edge / 10) * 10; x < edge; x += 10) px(x, 34, 4, 56, c(0.265, 0.058, h1));
  px(-edge, 30, edge * 2, 2, c(0.34, 0.06, h1));

  // Window: sky, moon, skyline, rain.
  const [wx, wy, ww, wh] = [-31, 45, 62, 40];
  px(wx - 2, wy - 2, ww + 4, wh + 4, c(0.42, 0.06, 55));
  for (let i = 0; i < 8; i++) px(wx, wy + i * 5, ww, 5, c(0.3 - i * 0.018, 0.075, h1 + 30 - i * 5));
  const moon = c(0.93, 0.05, 95);
  px(13, 72, 8, 6, moon);
  px(14, 71, 6, 8, moon);
  px(15, 74, 2, 2, c(0.84, 0.05, 95));
  for (let i = 0; i < 14; i++) {
    const x = wx + Math.floor(rand(5, i) * (ww - 1));
    const y = wy + 22 + Math.floor(rand(6, i) * 16);
    if ((slow + i * 3) % 9 > 1) px(x, y, 1, 1, c(0.85, 0.03, 90, 0.8));
  }
  let bx = wx;
  for (let i = 0; bx < wx + ww; i++) {
    const w = Math.min(5 + Math.floor(rand(scene.seed, i) * 6), wx + ww - bx);
    const h = 8 + Math.floor(rand(scene.seed, i + 50) * 17);
    px(bx, wy, w, h, c(0.13 + (i % 3) * 0.02, 0.04, h1 + 20));
    for (let y = 2; y < h - 1; y += 3)
      for (let x = 1; x < w - 1; x += 2) {
        const n = rand(scene.seed + i, x * 31 + y);
        if (n > 0.52 && (n < 0.95 || Math.floor(t * 0.7 + n * 90) % 5)) px(bx + x, wy + y, 1, 1, c(0.82, 0.13, n > 0.8 ? pal.h2 : 80));
      }
    bx += w;
  }
  for (let i = 0; i < 40; i++) {
    const y = (rand(7, i) * 40 - t * (34 + 14 * rand(8, i))) % 40;
    px(wx + Math.floor(rand(9, i) * ww), wy + Math.floor(y < 0 ? y + 38 : Math.min(37, y)), 1, 2, c(0.75, 0.05, 230, 0.45));
  }
  const frame = c(0.42, 0.06, 55);
  px(-1, wy, 2, wh, frame);
  px(wx, wy + 19, ww, 2, frame);
  px(wx - 4, wy - 4, ww + 8, 3, c(0.5, 0.065, 58));

  // Fairy lights hop to the beat.
  for (let i = 0, x = -edge; x < edge; i++, x += 7) {
    const sag = Math.round(2 * Math.abs(Math.sin(i * 0.8)));
    const on = (i + Math.floor(f.song * 2)) % 3 === 0;
    px(x, 87 - sag, 7, 1, c(0.18, 0.03, h1));
    px(x + 3, 85 - sag, 2, 2, c(on ? 0.88 : 0.55, on ? 0.15 : 0.09, [30, 85, 150, 250][i % 4]!));
  }

  // The album as a poster.
  const poster = -edge > -50 ? null : -48;
  if (poster !== null) {
    px(poster - 10, 58, 20, 20, c(0.16, 0.03, h1));
    if (r.hasCover) r.coverCard(at.t(poster, 68), 18, 1, 18);
    else px(poster - 9, 59, 18, 18, c(0.6, 0.15, pal.h2));
  }
  // Shelf.
  if (edge > 52) {
    px(39, 60, 24, 2, c(0.45, 0.07, 52));
    [6, 9, 7, 10, 8, 9].forEach((h, i) => px(41 + i * 3, 62, 2, h, c(0.5 + 0.05 * (i % 3), 0.12, h1 + i * 57)));
  }

  // Desk.
  px(-edge, 26, edge * 2, 9, c(0.36, 0.065, 48));
  px(-edge, 34, edge * 2, 2, c(0.5, 0.08, 55));
  // Lamp and its light.
  const lx = Math.max(-46, -edge + 12);
  px(lx - 4, 36, 9, 1, c(0.2, 0.02, h1));
  px(lx, 37, 1, 9, c(0.2, 0.02, h1));
  px(lx - 4, 46, 9, 2, c(0.7, 0.17, 45));
  px(lx - 3, 48, 7, 2, c(0.7, 0.17, 45));
  px(lx - 2, 50, 5, 2, c(0.6, 0.16, 42));
  r.additive(true);
  const lit = 0.13 + 0.02 * f.beat * (f.steady ? 0 : 1);
  r.poly([[lx - 4, 46], [lx + 5, 46], [lx + 17, 36], [lx - 16, 36]], at, c(0.8, 0.13, 70, lit * 1.3));
  r.poly([[lx - 14, 36], [lx + 15, 36], [lx + 15, 34], [lx - 14, 34]], at, c(0.8, 0.13, 70, lit));
  r.additive(false);
  // Record player: the record turns while the music does.
  px(-25, 36, 20, 4, c(0.3, 0.05, 30));
  px(-24, 40, 14, 1, c(0.1, 0.01, h1));
  const spin = Math.floor(f.song * 6) % 6;
  px(-23 + spin * 2, 40, 2, 1, c(0.45, 0.02, h1));
  px(-18, 41, 2, 1, c(0.7, 0.17, pal.h2));
  px(-9, 40, 1, 4, c(0.75, 0.02, h1));
  px(-13, 43, 5, 1, c(0.75, 0.02, h1));
  // Mug and steam.
  px(3, 36, 6, 6, c(0.82, 0.05, pal.h2));
  px(9, 38, 2, 1, c(0.82, 0.05, pal.h2));
  px(9, 40, 2, 1, c(0.82, 0.05, pal.h2));
  px(10, 38, 1, 3, c(0.82, 0.05, pal.h2));
  for (let i = 0; i < 4; i++) {
    const u = (t * 0.45 + i / 4) % 1;
    px(5 + Math.round(Math.sin(u * 7 + i) * 1.3), 43 + Math.floor(u * 11), 1, 2, c(0.9, 0.01, h1, 0.5 * (1 - u)));
  }
  // The cat nods along; its tail keeps its own time.
  const fur = c(0.16, 0.015, h1);
  const nod = f.beat > 0.45 ? 1 : 0;
  px(20, 36, 11, 8, fur);
  px(21, 44, 9, 1, fur);
  px(22, 44 - nod, 9, 7, fur);
  px(22, 51 - nod, 2, 2, fur);
  px(29, 51 - nod, 2, 2, fur);
  const blink = slow % 14 === 0;
  const eye = c(0.85, 0.16, 105);
  px(24, 47 - nod, 1, blink ? 0.4 : 2, eye);
  px(28, 47 - nod, 1, blink ? 0.4 : 2, eye);
  px(26, 46 - nod, 1, 1, c(0.65, 0.1, 10));
  const wag = Math.round(Math.sin(t * 1.7) * 2);
  px(31, 36, 5, 2, fur);
  px(35, 37, 2, 4, fur);
  px(35 + Math.round(wag / 2), 41, 2, 3, fur);
  px(35 + wag, 44, 2, 2, fur);
  // Plant.
  const plant = Math.min(48, edge - 9);
  px(plant - 3, 36, 7, 5, c(0.55, 0.11, 40));
  px(plant - 4, 41, 9, 2, c(0.6, 0.11, 42));
  const leaf = c(0.5, 0.1, 150);
  ([[0, 43, 1, 9], [-4, 46, 4, 2], [-5, 48, 2, 3], [1, 48, 4, 2], [4, 50, 2, 3], [-2, 51, 2, 3], [1, 53, 2, 3]] as const).forEach(([x, y, w, h], i) => px(plant + x, y, w, h, i % 2 ? leaf : c(0.42, 0.09, 152)));
}

function box(f: Frame, s: Shot | null) {
  const { r, t, pal } = f;
  const px: Px = (x, y, w, h, c) => r.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], at, c);
  const hw = Math.min(70, Math.floor(wide(r) * 45) - 4);
  const [y0, h] = [3, 23];
  const line = lch(0.93, 0.03, pal.h1);
  px(-hw + 1, y0 - 1, hw * 2 - 2, h + 2, line);
  px(-hw, y0, hw * 2, h, line);
  px(-hw + 1, y0 + 1, hw * 2 - 2, h - 2, lch(0.14, 0.035, pal.h1));
  // Name tag.
  const name = f.track.artist.slice(0, 22);
  if (name) {
    const cap = 3.4 * U;
    const w = Math.min(hw * 2 - 10, Math.ceil((r.ratio(name, "pixel") * cap) / U) + 6);
    px(-hw + 4, y0 + h - 3, w, 8, line);
    px(-hw + 5, y0 + h - 2, w - 2, 6, lch(0.5, 0.15, pal.h2));
    const k = Math.min(cap, ((w - 5) * U) / r.ratio(name, "pixel"));
    r.text(name, "pixel", Xf.id.t((-hw + 4 + w / 2) * U, -1 + (y0 + h + 1) * U), k, { color: lch(0.98, 0.01, pal.h1) });
  }
  if (!s) return;
  const lines = rows(s.words, wide(r) < 1.1 ? 3 : 2);
  const set = lines.map((ws) => row(r, ws, "pixel", (hw * 2 - 10) * U, (lines.length > 1 ? (lines.length > 2 ? 3.5 : 5.4) : 7.4) * U, { gap: 0.5 }));
  // Scripts with marks above and below the line need more headroom in the box.
  const cap = Math.min(...set.map((q) => q.cap)) * (s.words.every((w) => splits(w.text)) ? 1 : 0.78);
  const lead = cap * (s.words.every((w) => splits(w.text)) ? 1.75 : 2.1);
  const mid = -1 + (y0 + h / 2 - 1) * U;
  let done = true;
  set.forEach((q, i) => {
    const k = cap / q.cap;
    const left = -(hw - 5) * U + (q.width * k) / 2;
    const y = mid + ((set.length - 1) / 2 - i) * lead;
    for (const it of q.items) {
      const w = it.word;
      if (t < w.end) done = false;
      if (t < w.start - 0.05) continue;
      const loud = w.weight > 0.52;
      const n = [...show(w)].length;
      r.text(show(w), "pixel", Xf.id.t(left + it.x * k, y), cap, {
        color: loud ? lch(0.84, 0.15, pal.h2) : lch(0.95, 0.02, pal.h1),
        alpha: w.echo ? 0.65 : 1,
        shadow: { color: [0, 0, 0, 0.6], dx: 0.14, dy: -0.14, soft: 0 },
        each: acted(f, w, (j) => {
          if (t < letterAt(w, j, n, 0.8, 0.45)) return null;
          // Important words bob the way they do in old games.
          return { y: loud ? Math.round(Math.sin(t * 9 - j * 0.9) * 1.2) * 0.12 * Math.min(1.5, f.motion) : 0 };
        }),
      });
    }
  });
  if (done && Math.floor(t * 2.5) % 2) {
    px(hw - 8, y0 + 5, 5, 1, line);
    px(hw - 7, y0 + 4, 3, 1, line);
    px(hw - 6, y0 + 3, 1, 1, line);
  }
}

function thought(f: Frame, w: Word, hue: number) {
  const { r, t } = f;
  const px: Px = (x, y, ww, h, c) => r.poly([[x, y], [x + ww, y], [x + ww, y + h], [x, y + h]], at, c);
  const p = prog(t, w.start, 0.25);
  const white = lch(0.96, 0.01, hue);
  px(29, 54, 2, 2, white);
  if (p < 0.3) return;
  px(32, 57, 3, 2, white);
  const lift = Math.round(outBack(p) * 4) - 4;
  px(24, 61 + lift, 20, 16, white);
  px(26, 60 + lift, 16, 18, white);
  px(23, 63 + lift, 22, 12, white);
  r.icon(w.icon!, Xf.id.t(34 * U, -1 + (69 + lift) * U).s(clamp(outBack(p))), 13 * U, { color: lch(0.5, 0.17, hue), pix: 1 / 24 });
}
