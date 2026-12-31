import type { RGBA } from "../engine/color.ts";
import { Xf, clamp, outBack, prog } from "../engine/math.ts";
import type { PropId } from "../engine/props.ts";
import type { Thing } from "../engine/reader.ts";
import type { Shot } from "../engine/types.ts";
import type { Frame } from "./common.ts";

/** Poses of the painted person, by number in the shader. */
export const POSES: Partial<Record<Thing, number>> = {
  "person-alone": 0, "person-walking": 1, "person-running": 2, couple: 3, "couple-parting": 4, dancer: 5, "person-falling": 6, singer: 7, king: 8, "arms-wide": 9, "person-sitting": 10, "under-umbrella": 11, ghost: 12, "person-waving": 13, "person-praying": 14, "person-floating": 15,
  scarf: 16, bhangra: 17, guitarist: 18, dj: 19, rapper: 20, hug: 21, "one-umbrella": 22, swing: 23, headphones: 24,
};
type Box = readonly [number, number, number, number];
export type Still = readonly [PropId, number, Box];
/** Things that also work as a single picture: shape, version, and the box around it as x, y, width, height. */
const STILLS: Partial<Record<Thing, Still>> = {
  car: ["car", 0, [-0.62, -0.1, 1.24, 0.8]], motorbike: ["bike", 0, [-0.62, -0.05, 1.24, 1.05]], house: ["house", 0, [-0.5, 0, 1.1, 1.1]], tree: ["tree", 0, [-0.62, -0.05, 1.24, 1.35]], boat: ["boat", 0, [-0.55, -0.12, 1.1, 1.1]], rocket: ["rocket", 0, [-0.45, -0.7, 0.9, 1.3]], campfire: ["campfire", 0, [-0.5, -0.1, 1, 1.05]],
  clock: ["clock", 0, [-0.6, -0.6, 1.2, 1.2]], phone: ["phone", 0, [-0.4, -0.5, 0.8, 1]], eye: ["eye", 0, [-0.85, -0.42, 1.7, 0.95]],
};
/** Ones that need a sky, a floor or a partner across the picture. */
const NOT_ALONE = new Set<Thing>(["ghost", "couple-parting", "swing", "person-floating"]);
export function still(thing: Thing): Still | null {
  const pose = POSES[thing];
  if (pose === undefined) return STILLS[thing] ?? null;
  if (NOT_ALONE.has(thing)) return null;
  const tall = thing === "under-umbrella" || thing === "one-umbrella" ? 1.45 : 1.15;
  return ["people", pose, thing === "person-sitting" || thing === "headphones" ? [-0.38, -0.03, 0.8, 0.66] : thing === "person-falling" ? [-0.6, -0.05, 1.2, 1.15] : [-0.55, -0.05, 1.1, tall]];
}

/** The figure a phrase brings on, if it has a new one that can stand by itself. */
export function figureOf(s: Shot): { drawn: Still; start: number } | null {
  const a = s.tableau?.cast.find((x) => still(x.thing) && x.at > s.start - 1.5 && x.at < s.end);
  return a ? { drawn: still(a.thing)!, start: Math.max(s.start, a.at) } : null;
}
/** Draws it in the inks of a printed style, `size` tall at most, moving in steps like cut-out animation. */
export function figure(f: Frame, s: Shot, at: Xf, w: number, h: number, inks: readonly [RGBA, RGBA, RGBA, RGBA], o: { fps?: number; alpha?: number; lit?: readonly [number, number] } = {}): boolean {
  const pic = figureOf(s);
  if (!pic || f.t < pic.start) return false;
  const [id, mode, box] = pic.drawn;
  const pop = outBack(prog(f.t, pic.start, 0.35), 1.8);
  const big = Math.min(w / box[2], h / box[3]);
  const time = o.fps ? Math.floor(f.t * o.fps) / o.fps : f.t;
  f.r.prop(id, at.s(pop).t(-(box[0] + box[2] / 2) * big, -(box[1] + box[3] / 2) * big).s(big), [box[0] - 0.5, box[1] - 0.5, box[2] + 1, box[3] + 1], inks, { t: time, age: f.t - pic.start, beat: f.beat, seed: s.seed, mode, alpha: clamp(pop) * (o.alpha ?? 1), lit: o.lit ?? [0.4, 1], sil: inks[0] });
  return true;
}
export const flat = (c: RGBA): readonly [RGBA, RGBA, RGBA, RGBA] => [c, c, c, c];
