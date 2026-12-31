import { type RGBA, fade, mix } from "../engine/color.ts";
import { Xf, clamp, inCubic, inOut, lerp, outCubic, outExpo, prog, rand, range, smooth, wobble } from "../engine/math.ts";
import { WORLDS } from "../engine/identity.ts";
import { BRIGHT, lightOf } from "../engine/places.ts";
import type { PropId } from "../engine/props.ts";
import { type Actor, type Place, type Tableau, type Thing, fits, inAir } from "../engine/reader.ts";
import type { PropLook } from "../engine/renderer.ts";
import type { Scene, Shot } from "../engine/types.ts";
import { type Frame, type Style, live, wide } from "./common.ts";
import { POSES } from "./figure.ts";
import { type Ground, type Spot, letter, warmType } from "./type.ts";

const FALLING: Partial<Record<Thing, number>> = { "falling-money": 0, "falling-petals": 1, "falling-leaves": 2, "falling-feathers": 3, "falling-gold": 4 };
const PAINTED: Partial<Record<Thing, PropId>> = { "shooting-stars": "meteors", lightning: "bolt", "broken-glass": "crack", "disco-ball": "disco", motorbike: "bike", "far-apart": "people" };
const propOf = (x: Thing): PropId => (POSES[x] !== undefined ? "people" : FALLING[x] !== undefined ? "fall" : (PAINTED[x] ?? (x as PropId)));

/** What there is to stand on: 0 grass, 1 cliff, 2 rooftop, 3 snow, 4 cloud, 5 sand, 6 stage. Rooms and roads have a floor already. */
const SOIL: Partial<Record<Place, number>> = { night: 0, field: 0, forest: 0, storm: 0, fire: 0, sea: 1, sky: 1, space: 1, city: 2, snow: 3, heaven: 4, desert: 5, stage: 6, palace: 7, river: 1, mountains: 1, cathedral: 7, club: 6 };
/** Where the main light sits, so everything can be lit from there. */
const LIGHT: Record<Place, number> = { night: 0.5, sea: 0.1, road: 0.1, city: 0.55, field: 0.5, sky: 0.3, space: 0.7, fire: -0.9, storm: 1.1, snow: 0.5, room: 0.35, stage: 1.1, heaven: 1.15, underwater: 1.2, desert: 0.2, forest: 0.35, palace: 0.45, river: 0.5, mountains: 0.52, street: 0.3, beach: 0.2, cathedral: 0.6, club: 0.5, train: 0.4 };
/** Skies dark enough that far-off shapes read as light on dark. */
const DARK: ReadonlySet<Place> = new Set<Place>(["night", "city", "forest", "space", "storm", "room", "stage", "fire", "underwater", "road", "palace", "river", "street", "cathedral", "club", "train"]);

interface Cam {
  x: number;
  y: number;
  z: number;
  roll: number;
}
const MOVES = [[0, 0, 0.3], [0.3, 0.02, 0.1], [-0.3, 0.02, 0.1], [0.06, 0.12, 0.16], [0, 0.03, 0.02]] as const;
/** Each phrase gets its own framing, and the camera swings from one to the next. */
function camera(f: Frame): Cam {
  const { scene, t } = f;
  const at = (i: number) => {
    const s = scene.shots[i];
    if (!s) return { x: 0, y: 0, z: 0.05 };
    const [x, y, z] = MOVES[Math.floor(rand(s.tableau?.seed ?? s.seed, 5) * MOVES.length)]!;
    const go = clamp((t - s.start) / 6, 0, 1.2);
    return { x: x * (go - 0.4) + range(s.seed, 1, -0.07, 0.07), y: y * go + range(s.seed, 2, -0.02, 0.05), z: Math.max(0, z * (0.35 + go) + range(s.seed, 3, 0, 0.07)) };
  };
  let i = 0;
  while (i + 1 < scene.shots.length && scene.shots[i + 1]!.start <= t) i++;
  const now = at(i);
  const k = i ? inOut(prog(t, scene.shots[i]!.start - 0.02, 0.8)) : 1;
  const was = i ? at(i - 1) : now;
  const m = Math.min(1.3, f.motion);
  const cam = { x: lerp(was.x, now.x, k) * m + wobble(scene.seed, t * 0.3) * 0.015, y: lerp(was.y, now.y, k) * m + wobble(scene.seed + 1, t * 0.26) * 0.01, z: lerp(was.z, now.z, k) * m + 0.016 * f.beat * f.motion, roll: 0 };
  // "Shake", "spin", "up" and "down" move the camera itself.
  for (const s of scene.shots) {
    const j = s.tableau?.jolt;
    if (!j || t < j.at || t > j.at + 1.8) continue;
    const age = t - j.at;
    const a = (f.steady ? 0.2 : 1) * Math.min(1.4, f.motion);
    if (j.how === "shake") {
      const w = Math.exp(-age * 3.2) * a;
      cam.x += wobble(3, t * 24) * 0.05 * w;
      cam.y += wobble(4, t * 27) * 0.05 * w;
    } else if (j.how === "spin") cam.roll += Math.sin(prog(age, 0, 1.8) * Math.PI) * 0.16 * a;
    else cam.y += (j.how === "up" ? 1 : -0.6) * Math.sin(prog(age, 0, 1.8) * Math.PI) * 0.13 * a;
    break;
  }
  return cam;
}
/** Matches how far a layer of the backdrop moves at the same depth, from 0 (the sky) to 1 (right here). */
const depth = (c: Cam, d: number) => Xf.id.rz(c.roll * d).s(1 + c.z * d, 1 + c.z * d, 1).t(-c.x * d, -c.y * d);

/** The side of the picture the place keeps its own big thing on: the window, the moon, a planet. */
const sideOf = (s: Scene) => (s.seed % 2 ? 1 : -1);
interface Plan {
  /** Words sit beside the picture instead of above or below it. */
  beside: boolean;
  /** -1 left, 1 right: where the picture is. Words take the other side. */
  side: number;
  place: Place;
}
function planOf(f: Frame): Plan {
  const place = f.scene.shots.find((s) => s.tableau)?.tableau?.place ?? (WORLDS[f.edit.identity.world].homes[f.scene.seed % 2] as Place);
  const roomy = f.r.aspect >= 1.15;
  return { place, side: sideOf(f.scene), beside: roomy && !f.scene.shots.some((s) => s.tableau?.cast.some((a) => a.thing === "far-apart")) && (place === "room" || place === "train" || rand(f.scene.seed, 9) < 0.55) };
}

/** Every line is staged: a place, someone or something in it, and what happens to them. */
export const story: Style = {
  id: "story",
  name: "Story",
  *warm(r, s, edit) {
    if (s.tableau) {
      r.prepare(`at-${s.tableau.place}`);
      for (const a of s.tableau.cast) r.prepareProp(propOf(a.thing));
      r.prepareProp("ground");
      if (s.tableau.cast.some((a) => a.thing === "campfire")) r.prepareProp("people");
    }
    yield* warmType(r, s, edit.voices);
  },
  draw(f) {
    const { r, t, pal, scene } = f;
    const p = planOf(f);
    const cam = camera(f);
    const c = lightOf(p.place, pal, f.insist);
    const half = r.aspect;
    const sun = p.beside ? p.side * half * 0.47 : p.side * half * range(scene.seed, 6, 0.12, 0.42);
    r.background(`at-${p.place}`, c, { t, beat: f.steady ? 0 : f.beat, loud: f.loud, seed: scene.seed, cam: [cam.x, cam.y, cam.z], steady: f.steady, side: p.side, sun });
    const acts = spans(scene);
    const paint = (air: boolean) => {
      for (const a of acts) if (inAir(a.actor.thing) === air) act(f, p, a, cam, c, sun);
    };
    const ground: Ground = { ink: [c[3][0] * 0.4, c[3][1] * 0.4, c[3][2] * 0.4, 1], bright: BRIGHT.has(p.place) };
    const say = (behind: boolean) => {
      r.camera(Xf.id.rz(cam.roll * 0.3).t(-cam.x * 0.2, -cam.y * 0.2, cam.z * 0.25));
      for (const l of live(scene, t, 0.24)) {
        const spot = place(f, p, l.shot);
        if (!!spot.behind === behind) letter(f, l.shot, l.out, spot, behind ? { ...ground, bare: true } : ground);
      }
    };
    paint(true);
    say(true);
    paint(false);
    say(false);
  },
};

interface Span {
  actor: Actor;
  tab: Tableau;
  until: number;
}
/** One entry per actor, however many lines it stays for. */
function spans(scene: Scene): Span[] {
  const out: Span[] = [];
  const tabs = [...new Set(scene.shots.map((s) => s.tableau).filter((x): x is Tableau => !!x))];
  tabs.forEach((tab, i) => {
    const until = tabs[i + 1]?.start ?? scene.end + 1;
    for (const actor of tab.cast) {
      const on = out.find((o) => o.actor === actor);
      if (on) on.until = until;
      else out.push({ actor, tab, until });
    }
  });
  return out;
}

function act(f: Frame, p: Plan, { actor, tab, until }: Span, cam: Cam, c: RGBA[], sun: number) {
  const { r, t, scene } = f;
  const { thing } = actor;
  const at = Math.max(actor.at - 0.25, scene.start - 0.6);
  const age = t - at;
  // A place named only in passing is not drawn, and neither is what belonged there.
  if (age <= 0 || t > until + 0.5 || !fits(thing, p.place)) return;
  const leave = smooth(prog(t, until - 0.05, 0.5));
  const into = smooth(prog(age, 0, 0.45));
  const half = r.aspect;
  const { place, side, beside } = p;
  const seed = tab.seed;
  const narrow = half < 1.15;
  const cx = beside ? side * half * 0.47 : 0;
  const lit = (x: number, y: number) => [sun - x, LIGHT[place] - y] as const;
  const look = (x: number, y: number, o: Partial<PropLook> = {}): PropLook => ({
    t, age, beat: f.beat * Math.min(1.4, f.motion), loud: f.loud, seed, steady: f.steady,
    alpha: into * (1 - leave), gone: actor.gone ? smooth(prog(age, 0.5, 2.2)) * (0.46 + 0.07 * Math.sin(t * 0.9)) : 0,
    lit: place === "fire" ? [0.25 * side, -1] : lit(x, y), sil: DARK.has(place) ? mix(c[1]!, c[2]!, 0.35) : mix(c[3]!, c[1]!, 0.12), ...o,
  });
  const full = [-half - 0.7, -1.7, half * 2 + 1.4, 3.4] as const;
  const cover = (id: PropId, mode = 0, d = 0.3, o: Partial<PropLook> = {}) => {
    r.camera(depth(cam, d));
    r.prop(id, Xf.id, full, c, look(0, 0, { mode, ...o }));
  };

  if (FALLING[thing] !== undefined) return cover("fall", FALLING[thing]!, 0.7);
  if (inAir(thing) && thing !== "plane") {
    // Glass breaks on the word itself, not a moment before it.
    if (thing === "broken-glass") return cover("crack", 0, 0, { age: Math.max(0, t - actor.at), alpha: (t >= actor.at ? 1 : 0) * (1 - leave) * (1 - smooth(prog(t, actor.at + 2.6, 1.2))), gone: 0 });
    if (thing === "lightning") return cover("bolt", 0, 0.1, { age: Math.max(0, t - actor.at), alpha: t >= actor.at ? 1 - leave : 0 });
    return cover(propOf(thing), 0, thing === "flowers" ? 0.95 : thing === "shooting-stars" ? 0.06 : thing === "smoke" ? 0.5 : 0.35);
  }

  const put = (id: PropId, x: number, y: number, s: number, box: readonly [number, number, number, number], d: number, o: Partial<PropLook> = {}, flip = 1) => {
    r.camera(depth(cam, d));
    r.prop(id, Xf.id.t(x, y).s(s * flip, s, 1), box, c, look(x, y + s * 0.5, o));
  };
  /** Rises into view with the ground it stands on. */
  const lift = (1 - outCubic(prog(age, 0, 0.7))) * -0.5 - inCubic(leave) * 0.35;
  const soil = SOIL[place];
  const foot = beside ? (soil === undefined ? -0.84 : -0.74) : soil === undefined ? -0.9 : -0.84;
  const tall = beside ? 1.18 : narrow ? 0.82 : 0.84;
  const ground = () => {
    if (soil !== undefined) put("ground", cx, foot + lift, 1, [-half * 2 - 1, -1.4, half * 4 + 2, 2.4], 0.95, { mode: soil, alpha: 1 - leave, gone: 0, age: 9 }, soil === 1 || soil === 2 ? side : 1);
  };
  const PERSON = [-1.25, -0.16, 2.5, 1.6] as const;

  if (thing === "person-floating" || (POSES[thing] !== undefined && place === "underwater")) {
    const sink = place === "underwater" ? smooth(prog(age, 0, 6)) * 0.3 : 0;
    return put("people", cx, (beside ? -0.5 : 0.1 - tall * 0.5 + 0.28) - sink + 0.04 * Math.sin(t * 0.7) + (1 - outCubic(prog(age, 0, 1.4))) * 0.7, tall * 0.95, [-1.25, -0.3, 2.5, 1.8], 0.7, { mode: 15 }, side);
  }
  if (thing === "person-falling") {
    const drop = outCubic(prog(age, 0, 1.8));
    return put("people", cx + 0.05 * Math.sin(t * 0.8), lerp(1.2, beside ? -0.5 : -0.02, drop) - age * 0.035, tall * 0.98, [-1.25, -0.4, 2.5, 1.9], 0.7, { mode: 6 }, -side);
  }
  if (thing === "far-apart") {
    // Two people on two shores, looking across.
    const gap = half * (narrow ? 0.62 : 0.68);
    for (const s of [-1, 1] as const) {
      put("ground", s * gap, foot + lift, 1, [-half - 1, -1.4, half * 2 + 2, 2.4], 0.95, { mode: 1, alpha: 1 - leave, gone: 0, age: 9 }, s);
      put("people", s * (gap + 0.06), foot + lift, 0.74, PERSON, 0.95, { mode: s < 0 ? 0 : 16 }, s < 0 ? 1 : -1);
    }
    return;
  }
  const pose = POSES[thing];
  if (pose !== undefined) {
    ground();
    const steps = thing === "person-walking" || thing === "one-umbrella" ? 0.045 : thing === "person-running" ? 0.1 : 0;
    const dir = side;
    const pair = thing === "couple-parting" ? 0.72 : 1;
    const x = cx * pair + dir * steps * (Math.min(age, 9) - 3) + (steps ? -dir * (1 - outCubic(prog(age, 0, 1.6))) * 0.35 : 0);
    // A breath of light behind them, or dark clothes would vanish into a dark sky.
    if (DARK.has(place) && thing !== "ghost") {
      r.camera(depth(cam, 0.9));
      const town = place === "city" || place === "stage" || place === "club" || place === "street";
      r.glow(Xf.id.t(x, foot + lift + tall * 0.5).s(town ? 2.1 : 1, 1), tall * (town ? 1 : 0.8), fade(mix(c[1]!, c[2]!, town ? 0.25 : 0.35), (town ? 0.85 : 0.42) * into * (1 - leave)));
    }
    put("people", x, foot + lift + (thing === "swing" ? 0.04 : 0), tall * (thing === "person-sitting" || thing === "headphones" ? 1.14 : pair < 1 && beside ? 0.86 : 1), thing === "swing" ? [-1.4, -0.16, 2.8, 2.9] : PERSON, 0.95, { mode: pose }, thing === "person-alone" || thing === "scarf" ? -dir : dir);
    return;
  }
  switch (thing) {
    case "car": {
      if (place === "road") {
        // Pulls away down the road, getting smaller by the rules of perspective.
        const z = 1.32 + 1.15 * (1 - Math.exp(-age * 0.24)) - (1 - outCubic(prog(age, 0, 0.9))) * 0.75;
        return put("car", 0.02 * Math.sin(t * 0.9), -0.1 - 0.9 / z, 1.02 / z, [-1.2, -0.25, 2.4, 1.2], 0.35, {});
      }
      const x = side * half * (-1.5 + age * 0.42);
      return put("car", x, -0.86, 0.62, [-1.6, -0.2, 4.2, 1.1], 0.7, { mode: 1 }, side);
    }
    case "motorbike": {
      const x = lerp(-side * half * 1.7, cx, outCubic(prog(age, 0, 1.5))) + side * age * 0.03;
      return put("bike", x, place === "road" ? -0.86 : -0.82, beside ? 1.05 : 0.86, [-1.1, -0.2, 3.2, 1.4], 0.85, {}, side);
    }
    case "candles":
      ground();
      return put("candles", cx, foot + lift, beside ? 1.05 : 1.2, [-1.6, -0.5, 3.2, 1.4], 0.95);
    case "train":
      return put("train", 0, -0.36, 1, [-half * 1.3 - 0.4, -0.2, half * 2.6 + 0.8, 0.6], 0.3, {}, side);
    case "plane": {
      const u = age * 0.17;
      return put("plane", side * half * (1.05 - u * 1.9), 0.28 + u * 0.34, 0.8, [-4.4, -0.4, 5, 0.8], 0.15, {}, -side);
    }
    case "rocket": {
      const y = -1.5 + outCubic(prog(age, 0, 2.6)) * (beside ? 1.45 : 1.7) + age * 0.03;
      return put("rocket", cx + wobble(seed, t * 9) * 0.006, y, beside ? 1.2 : 0.95, [-0.8, -2.2, 1.6, 2.9], 0.3);
    }
    case "boat":
      return put("boat", cx + side * (0.1 - age * 0.018), beside ? -0.42 : -0.3, beside ? 1.12 : 0.9, [-0.8, -0.8, 1.6, 2], 0.4, {}, side);
    case "clock":
      return put("clock", beside ? sun : 0, beside ? 0.16 : 0.42, (beside ? 1.12 : 0.92) * (1 + 0.012 * f.beat), [-1.6, -1.4, 3.2, 2.8], 0.08);
    case "eye":
      return put("eye", beside ? cx : 0, beside ? 0.12 : 0.44, Math.min(beside ? 1.02 : 1.05, half * 0.62), [-1.3, -0.8, 2.6, 1.6], 0.12);
    case "phone":
      return put("phone", cx, beside ? 0 : 0.42, (beside ? 1.25 : 0.92) * outExpo(prog(age, 0, 0.6)), [-1.3, -1.2, 2.6, 2.4], 0.7);
    case "disco-ball":
      ground();
      put("disco", cx, beside ? 0 : 0.02, 1, [-half * 2 - 0.6, -1.7, half * 4 + 1.2, 3.4], 0.4);
      return;
    case "campfire":
      ground();
      put("people", cx + side * -0.62 * (beside ? 0.8 : 1), foot + lift, 0.82, PERSON, 0.95, { mode: 10, lit: [side, 0.35] }, side);
      return put("campfire", cx + side * 0.06, foot + lift + 0.01, 0.86, [-1.6, -0.6, 3.2, 2.2], 0.95, { gone: actor.gone ? smooth(prog(age, 1, 2)) : 0 });
    case "house":
      ground();
      return put("house", cx, foot + lift - 0.01, beside ? 1.15 : 0.92, [-0.9, -0.05, 2, 1.9], 0.95);
    case "door":
      ground();
      return put("door", cx, foot + lift, beside ? 1.14 : 0.8, [-1.8, -0.8, 3.6, 2.5], 0.95, { age: Math.max(0, age - 0.3) }, side);
    case "tree":
      ground();
      return put("tree", cx, foot + lift, beside ? 1.32 : 0.88, [-1, -0.1, 2, 1.6], 0.95);
  }
}

/** Where a phrase goes: beside the picture, above it, below it, or huge and behind it. */
function place(f: Frame, p: Plan, s: Shot): Spot & { behind?: boolean } {
  const half = wide(f.r);
  if (p.beside) return { x: -p.side * half * 0.47, y: 0, w: half * 0.86, h: 1.5, rows: 4, cap: 0.46 };
  // Whatever stands on the ground gets the lower half, so words go above it, and the other way round.
  const main = s.tableau?.cast[0]?.thing;
  const stands = !!main && (POSES[main] !== undefined ? main !== "person-floating" && main !== "person-falling" : STANDING.has(main));
  if (stands && POSES[main] !== undefined && isBehind(f, s)) return { x: 0, y: 0.9, from: "top", w: half * 1.84, h: 1.15, rows: half < 1 ? 3 : 2, cap: 0.8, behind: true };
  return { x: 0, y: stands ? 0.87 : -0.87, from: stands ? "top" : "bottom", w: half * 1.72, h: half < 1 ? 0.9 : 0.74, rows: half < 1 ? 4 : 2, cap: 0.42 };
}
const STANDING = new Set<Thing>(["car", "motorbike", "house", "door", "tree", "campfire", "boat", "flowers", "train", "candles", "disco-ball"]);
/** Short phrases may fill the sky, with the figure standing in front of them. */
const isBehind = (f: Frame, s: Shot) => s.words.reduce((a, w) => a + w.text.length + 1, 0) <= 15 && rand(s.seed, 17) < (f.scene.kind === "chorus" ? 0.75 : 0.4);
