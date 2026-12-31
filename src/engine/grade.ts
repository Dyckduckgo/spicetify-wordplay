import { type Palette, type RGBA, lch, luma, toward } from "./color.ts";
import { type Grade, type Identity, WORLDS } from "./identity.ts";
import { rand } from "./math.ts";

/** How a finished frame is developed. Colours are given as hue and strength, and pulled towards this song's own palette. */
interface Recipe {
  /** 1 leaves colour as it is. */
  sat: number;
  contrast: number;
  /** Raises the blacks, like faded film. */
  lift: number;
  /** Shadows and highlights: hue, colour strength, and how far the hue follows the cover (1 = completely). */
  shadow: readonly [number, number, number];
  light: readonly [number, number, number];
  /** How much of that toning is mixed in. */
  tone: number;
  vignette: number;
  grain: number;
  /** How much of a place's natural colour survives. Low lets the song repaint the sky. */
  insist: number;
}
const RECIPES: Record<Grade, Recipe> = {
  clean: { sat: 1.05, contrast: 1.04, lift: 0, shadow: [260, 0.05, 0.9], light: [80, 0.04, 0.6], tone: 0.12, vignette: 0.1, grain: 0, insist: 0.6 },
  noir: { sat: 0.32, contrast: 1.12, lift: 0, shadow: [260, 0.04, 0.6], light: [80, 0.03, 0.5], tone: 0.35, vignette: 0.3, grain: 0.05, insist: 0.8 },
  film: { sat: 0.9, contrast: 0.98, lift: 0.045, shadow: [195, 0.06, 0.45], light: [72, 0.07, 0.35], tone: 0.3, vignette: 0.28, grain: 0.055, insist: 0.7 },
  golden: { sat: 1.02, contrast: 1.03, lift: 0.015, shadow: [35, 0.08, 0.3], light: [80, 0.12, 0.15], tone: 0.42, vignette: 0.25, grain: 0.02, insist: 0.7 },
  cold: { sat: 0.72, contrast: 1.06, lift: 0.01, shadow: [250, 0.08, 0.35], light: [215, 0.05, 0.3], tone: 0.4, vignette: 0.3, grain: 0.03, insist: 0.6 },
  neon: { sat: 1.28, contrast: 1.1, lift: 0, shadow: [285, 0.13, 0.7], light: [340, 0.11, 0.85], tone: 0.3, vignette: 0.28, grain: 0, insist: 0.2 },
  pastel: { sat: 0.86, contrast: 0.84, lift: 0.1, shadow: [310, 0.08, 0.75], light: [70, 0.07, 0.6], tone: 0.3, vignette: 0, grain: 0, insist: 0.35 },
  royal: { sat: 1.08, contrast: 1.08, lift: 0, shadow: [10, 0.11, 0.35], light: [82, 0.13, 0.15], tone: 0.4, vignette: 0.32, grain: 0.015, insist: 0.4 },
  blood: { sat: 0.74, contrast: 1.1, lift: 0, shadow: [20, 0.1, 0.25], light: [35, 0.1, 0.3], tone: 0.5, vignette: 0.45, grain: 0.05, insist: 0.4 },
  acid: { sat: 1.42, contrast: 1.05, lift: 0, shadow: [300, 0.16, 0.9], light: [120, 0.14, 0.9], tone: 0.32, vignette: 0.15, grain: 0.01, insist: 0.05 },
  dream: { sat: 0.92, contrast: 0.9, lift: 0.055, shadow: [290, 0.1, 0.7], light: [50, 0.08, 0.6], tone: 0.34, vignette: 0.12, grain: 0.01, insist: 0.3 },
  sepia: { sat: 0.3, contrast: 1.02, lift: 0.05, shadow: [50, 0.06, 0.1], light: [82, 0.09, 0.08], tone: 0.62, vignette: 0.4, grain: 0.075, insist: 0.8 },
};
/** Grades that suit what an artist is known for. */
const TASTE: Record<string, Partial<Record<Grade, number>>> = {
  dark: { noir: 0.5, blood: 0.3, cold: 0.3, pastel: -0.8, clean: -0.3 }, red: { blood: 0.7, neon: 0.2 }, blue: { cold: 0.5, neon: 0.2 }, pink: { pastel: 0.4, neon: 0.3, dream: 0.3 }, green: { acid: 0.35, film: 0.2 },
  gold: { golden: 0.6, royal: 0.4 }, purple: { neon: 0.5, dream: 0.3 }, bright: { clean: 0.3, pastel: 0.45, golden: 0.25, noir: -0.8 }, retro: { film: 0.4, sepia: 0.6 }, soft: { dream: 0.45, pastel: 0.35, film: 0.2, blood: -0.6 },
  wild: { acid: 0.6, neon: 0.3 }, sad: { cold: 0.4, film: 0.3, noir: 0.2, acid: -0.6 }, party: { neon: 0.4, acid: 0.3 }, cold: { cold: 0.7 },
};
const HUES: Record<string, number> = { red: 25, blue: 258, pink: 352, green: 148, gold: 82, purple: 303 };

export function pickGrade(id: Identity, pal: Palette, seed: number): Grade {
  const world = WORLDS[id.world].grades as readonly Grade[];
  let best: Grade = world[0]!;
  let top = -9;
  (Object.keys(RECIPES) as Grade[]).forEach((g, i) => {
    const at = world.indexOf(g);
    let v = at < 0 ? 0 : 1 - at * 0.18;
    for (const x of id.traits) v += TASTE[x]?.[g] ?? 0;
    // The cover has a say: nobody grades a black and white cover like candy.
    if (pal.mono) v += { noir: 0.7, sepia: 0.25, cold: 0.25, film: 0.25, acid: -0.9, neon: -0.5, pastel: -0.4 }[g as string] ?? 0;
    if (pal.light > 0.72) v += { pastel: 0.35, clean: 0.25, dream: 0.2, noir: -0.4, blood: -0.3 }[g as string] ?? 0;
    if (pal.light < 0.32) v += { noir: 0.15, neon: 0.2, blood: 0.1, pastel: -0.5 }[g as string] ?? 0;
    v += (id.mood.sad > 0.4 ? ({ cold: 0.35, film: 0.2, acid: -0.6, golden: -0.2 }[g as string] ?? 0) : 0) + (id.happy > 0.65 ? ({ golden: 0.35, clean: 0.4, pastel: 0.5, neon: 0.15, noir: -0.6, cold: -0.5, film: -0.35, sepia: -0.5, blood: -0.6 }[g as string] ?? 0) : 0);
    v += rand(seed, 70 + i) * 0.35 + rand(id.artist, 90 + i) * 0.15;
    if (v > top) [best, top] = [g, v];
  });
  return best;
}
/** The palette of a song: its cover's colours, tipped towards the colour an artist is known for. */
export function songPalette(pal: Palette, id: Identity): Palette {
  const known = [...id.traits].map((x) => HUES[x]).find((h) => h !== undefined);
  if (known === undefined) return pal;
  return pal.mono ? { ...pal, h1: known, h2: toward(known, known + 40, 1), h3: known, vivid: 0.4 } : { ...pal, h2: toward(pal.h2, known, 0.55) };
}

export interface Developed {
  sat: number;
  contrast: number;
  lift: number;
  shadow: readonly [number, number, number];
  light: readonly [number, number, number];
  tone: number;
  vignette: number;
  grain: number;
  insist: number;
}
/** Even brightness, so toning changes colour and not exposure. */
const even = (c: RGBA): [number, number, number] => {
  const l = Math.max(0.02, luma(c)) ** (1 / 2.2);
  return [c[0] / l, c[1] / l, c[2] / l];
};
export function develop(g: Grade, pal: Palette, paper: boolean): Developed {
  const x = RECIPES[g];
  const k = pal.mono ? 0.6 : 1;
  const h = ([hue, c, follow]: readonly [number, number, number], own: number, l: number) => even(lch(l, c * 1.5, toward(hue, own, follow)));
  // Paper styles are printed in flat colours, so they only get a hint of it.
  const some = paper ? 0.4 : 1;
  return {
    sat: 1 + (x.sat * k - 1) * (paper ? 0.6 : 1), contrast: 1 + (x.contrast - 1) * some, lift: x.lift * some, tone: x.tone * some, vignette: x.vignette * some, grain: x.grain, insist: x.insist,
    shadow: h(x.shadow, pal.h1, 0.4), light: h(x.light, pal.h2, 0.85),
  };
}
