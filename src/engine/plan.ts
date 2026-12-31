import { type Grade, WORLDS, type WorldId } from "./identity.ts";
import { clamp } from "./math.ts";
import { PLACES, type Staging, THINGS } from "./reader.ts";
import { LYRIC_STYLES, type Line, type LyricStyle } from "./types.ts";
import { bare } from "./words.ts";

/** Ways a word can act out what it means. */
export const ACTS = ["slam", "fall", "rise", "shake", "grow", "scatter", "wave", "spin", "whisper"] as const;
export type Act = (typeof ACTS)[number];

/** Colour names and the hue each stands for. Names are far harder to get wrong than numbers. */
export const COLORS = { red: 25, orange: 52, gold: 82, green: 148, teal: 190, blue: 258, purple: 303, pink: 352 } as const;
export type ColorName = keyof typeof COLORS;

export interface Section {
  /** Line numbers, from 0. */
  from: number;
  to: number;
  style: LyricStyle;
  /** 0..1 */
  energy: number;
  hook: boolean;
}
export interface Moment {
  line: number;
  word: string;
  act?: Act;
  color?: ColorName;
}
/** What the AI director hands over. It never contains lyric lines, only line numbers and single words. */
export interface Plan {
  note: string;
  /** The kind of music, in Wordplay's own terms. */
  world?: WorldId;
  /** How the picture is graded. */
  grade?: Grade;
  color?: ColorName;
  accent?: ColorName;
  sections: Section[];
  scenes: Staging[];
  moments: Moment[];
}

/** Looks that belong to the same world, for lifting a hook out of its verses. */
const PARTNER: Record<LyricStyle, LyricStyle> = {
  blocks: "torn", torn: "blocks", tower: "laser", laser: "blocks", tunnel: "neon", neon: "tunnel", rain: "neon", petals: "doodle", doodle: "cutout", cutout: "comic", pixel: "doodle", story: "stardust", stardust: "story", comic: "blocks", portrait: "story",
};
const MAX_SECTIONS = 30;
const MAX_MOMENTS = 80;
const MAX_SCENES = 80;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max) : "");
const one = <T extends string>(v: unknown, list: readonly T[]): T | undefined => (list.includes(v as T) ? (v as T) : undefined);
const NAMES = Object.keys(COLORS) as ColorName[];
export const WORLD_IDS = Object.keys(WORLDS) as WorldId[];
export const GRADES = ["clean", "noir", "film", "golden", "cold", "neon", "pastel", "royal", "blood", "acid", "dream", "sepia"] as const satisfies readonly Grade[];

/**
 * Turns whatever came back into a plan that cannot break anything, or null if there is nothing usable in it.
 * The same check runs on saved plans, so an old or damaged one is treated like a bad answer.
 */
export function readPlan(data: any, lineCount: number): Plan | null {
  if (!data || typeof data !== "object" || !Array.isArray(data.sections) || lineCount < 1) return null;
  const line = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) - 1 : NaN);
  const rough = data.sections
    .slice(0, MAX_SECTIONS * 2)
    .map((s: any) => ({ from: line(s?.first_line), style: one(s?.style, LYRIC_STYLES), energy: Number(s?.energy), hook: s?.is_hook === true }))
    .filter((s: any) => s.style && s.from >= 0 && s.from < lineCount)
    .sort((a: any, b: any) => a.from - b.from);
  const sections: Section[] = [];
  for (const s of rough) {
    if (sections[sections.length - 1]?.from === s.from || sections.length >= MAX_SECTIONS) continue;
    sections.push({ from: s.from, to: 0, style: s.style, energy: Number.isFinite(s.energy) ? clamp((s.energy - 1) / 4) : 0.5, hook: s.hook });
  }
  if (!sections.length) return null;
  // A hook that looks like everything around it is wasted. If the whole song came back in one look, give the hooks another.
  const only = sections[0]!.style;
  if (sections.some((s) => s.hook) && sections.some((s) => !s.hook) && sections.every((s) => s.style === only)) {
    const other = one(data.hook_look, LYRIC_STYLES);
    for (const s of sections) if (s.hook) s.style = other && other !== only ? other : PARTNER[only];
  }
  // Whatever the numbers said, sections cover every line exactly once.
  sections[0]!.from = 0;
  sections.forEach((s, i) => (s.to = (sections[i + 1]?.from ?? lineCount) - 1));

  const moments: Moment[] = [];
  for (const m of (Array.isArray(data.moments) ? data.moments : []).slice(0, MAX_MOMENTS)) {
    const at = line(m?.line);
    const word = str(m?.word, 40);
    const act = one(m?.act, ACTS);
    const color = one(m?.color, NAMES);
    if (at >= 0 && at < lineCount && word && (act || color)) moments.push({ line: at, word, act, color });
  }
  const scenes: Staging[] = [];
  for (const s of (Array.isArray(data.scenes) ? data.scenes : []).slice(0, MAX_SCENES)) {
    const at = line(s?.first_line);
    const place = one(s?.place, PLACES);
    if (at >= 0 && at < lineCount && place && !scenes.some((x) => x.line === at)) scenes.push({ line: at, place, show: one(s?.show, THINGS), lost: s?.lost === true });
  }
  scenes.sort((a, b) => a.line - b.line);
  return { note: str(data.note, 140), world: one(data.world, WORLD_IDS), grade: one(data.grade, GRADES), color: one(data.color, NAMES), accent: one(data.accent, NAMES), sections, scenes, moments };
}

/** Marks the words a plan singles out. Returns new lines, so the originals stay clean for the next plan. */
export function markLines(lines: Line[], plan: Plan): { lines: Line[]; found: number } {
  const byLine = new Map<number, Moment[]>();
  for (const m of plan.moments) byLine.set(m.line, [...(byLine.get(m.line) ?? []), m]);
  let found = 0;
  const out = lines.map((l, i) => {
    const list = byLine.get(i);
    const used = new Set<number>();
    const words = l.words.map((w) => ({ ...w }));
    for (const m of list ?? []) {
      // A phrase such as "ice cream" is matched by its first word.
      const want = m.word.split(/\s+/).map(bare).filter(Boolean)[0];
      const k = words.findIndex((w, j) => !used.has(j) && bare(w.text) === want);
      if (k < 0) continue;
      used.add(k);
      found++;
      const w = words[k]!;
      w.act = m.act;
      if (m.color) w.hue = COLORS[m.color];
      w.weight = m.act === "whisper" ? Math.min(w.weight, 0.3) : Math.max(w.weight, 0.85);
    }
    return { ...l, words };
  });
  return { lines: out, found };
}

/** What the answer must look like. Every field is required, with "none" for empty, so the format has one shape. */
export const PLAN_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["note", "world", "grade", "color", "accent", "verse_look", "hook_look", "sections", "scenes", "moments"],
  properties: {
    note: { type: "string", description: "One plain sentence, at most 15 words, telling the listener the idea behind this edit. No quotes from the lyrics." },
    world: { type: "string", enum: [...WORLD_IDS], description: "The kind of music, judged by the artist and this song." },
    grade: { type: "string", enum: [...GRADES], description: "How the finished picture is graded." },
    color: { type: "string", enum: ["cover", ...NAMES], description: "Main colour of the whole edit. \"cover\" keeps the album cover's own colour." },
    accent: { type: "string", enum: ["cover", ...NAMES] },
    verse_look: { type: "string", enum: [...LYRIC_STYLES], description: "The look the verses share." },
    hook_look: { type: "string", enum: [...LYRIC_STYLES], description: "The look of every hook. It must be a different one from verse_look." },
    sections: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["first_line", "style", "energy", "is_hook"],
        properties: {
          first_line: { type: "integer", description: "Number of the line where this section starts. It runs until the next section." },
          style: { type: "string", enum: [...LYRIC_STYLES] },
          energy: { type: "integer", enum: [1, 2, 3, 4, 5] },
          is_hook: { type: "boolean", description: "True for a chorus or any other repeated hook." },
        },
      },
    },
    scenes: {
      type: "array",
      description: "What story mode paints, in order. Only for lines in sections that use story.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["first_line", "place", "show", "lost"],
        properties: {
          first_line: { type: "integer", description: "The line where this scene begins. It stays until the next one." },
          place: { type: "string", enum: [...PLACES] },
          show: { type: "string", enum: ["none", ...THINGS] },
          lost: { type: "boolean", description: "True when the line says it is gone, missing or only a memory." },
        },
      },
    },
    moments: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["line", "word", "act", "color"],
        properties: {
          line: { type: "integer" },
          word: { type: "string", description: "One single word, copied exactly from that line." },
          act: { type: "string", enum: ["none", ...ACTS] },
          color: { type: "string", enum: ["none", ...NAMES] },
        },
      },
    },
  },
};
