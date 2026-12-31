import { clamp, hash, rand } from "./math.ts";
import { LYRIC_STYLES, type LyricStyle } from "./types.ts";
import type { Analysis, Edit, Intensity, Line, Lyrics, Scene, Shot, StyleId, Track, Word } from "./types.ts";
import { type Plan, type Section, markLines } from "./plan.ts";
import { type Tableau, readLines, vividness } from "./reader.ts";
import { type Identity, type Voice, WORLDS, identify } from "./identity.ts";
import { bare } from "./words.ts";

export { LYRIC_STYLES, type LyricStyle };

export interface Brief {
  track: Track;
  lyrics: Lyrics | null;
  analysis: Analysis;
  genres: string[];
  /** Lock the whole song to one style. */
  only?: LyricStyle;
  /** Styles of the last few songs, newest first, so a playlist of one genre still keeps changing. */
  avoid?: readonly StyleId[];
  intensity?: Intensity;
  /** 0 is the song's own edit. Each step up is another version with a new look and new layouts. */
  remix?: number;
  /** From the AI director, already checked against these lyrics. */
  plan?: Plan | null;
  /** False when there is no picture of the artist, so their look is not worth much. */
  photo?: boolean;
}

interface Ranked {
  id: LyricStyle;
  score: number;
}
/** Which styles suit this song, highest first: the world of the artist first, then how this song feels, and a little chance. */
export function rankStyles(b: Brief, id: Identity = identify(b)): Ranked[] {
  const words = b.lyrics?.lines.flatMap((l) => l.words) ?? [];
  const n = Math.max(1, words.length);
  const { mood, energy, happy } = id;
  const sung = b.lyrics?.lines.reduce((a, l) => a + Math.max(0.5, l.end - l.start), 0) || 1;
  const pace = clamp((words.length / sung - 1.4) / 3);
  // Ordinary lyrics are about 12% words that can be drawn, so only the surplus counts.
  const pictures = clamp((words.filter((w) => w.icon).length / n - 0.07) / 0.16);
  const fast = clamp((b.analysis.tempo - 80) / 70);
  const soft = b.analysis.acoustic ?? clamp(0.6 - energy);
  const calm = 1 - energy;
  // About half of ordinary lines name a place, a thing or something happening.
  const vivid = clamp((vividness(b.lyrics?.lines ?? []) - 0.3) / 0.6);
  const feel: Record<LyricStyle, number> = {
    blocks: 0.4 * energy + 0.25 * mood.hype + 0.15 * pace - 0.3 * soft,
    tower: 0.12 + 0.4 * pace + 0.1 * fast - 0.3 * mood.sad,
    tunnel: 0.2 + 0.2 * mood.night + 0.1 * mood.sad + 0.1 * (1 - happy) - 0.1 * pace,
    doodle: 0.08 + 0.3 * pictures + 0.15 * soft + 0.2 * mood.playful - 0.3 * mood.hype,
    cutout: 0.35 * happy + 0.2 * pictures + 0.3 * mood.playful - 0.4 * mood.sad,
    rain: 0.45 * mood.sad + 0.25 * soft + 0.3 * (1 - happy) * calm - 0.4 * energy - 0.3 * mood.party,
    neon: 0.15 + 0.35 * mood.night + 0.1 * mood.love - 0.2 * soft,
    laser: 0.2 * fast + 0.25 * energy + 0.3 * mood.party - 0.4 * soft - 0.4 * mood.sad,
    torn: 0.35 * energy + 0.25 * mood.hype + 0.25 * (1 - happy) - 0.4 * soft - 0.25 * mood.love,
    petals: 0.1 + 0.35 * mood.love + 0.15 * soft + 0.1 * happy * calm - 0.35 * mood.hype,
    story: 0.1 + 0.35 * vivid,
    stardust: 0.18 + 0.15 * mood.night + 0.15 * calm + 0.1 * mood.love - 0.2 * pace,
    comic: 0.2 * energy + 0.2 * mood.hype + 0.3 * mood.playful - 0.5 * mood.sad - 0.3 * soft,
    portrait: 0.1 + 0.12 * energy - (b.photo === false ? 0.25 : 0),
    pixel: 0.2 * calm * happy + 0.12 * soft + 0.15 * mood.playful - 0.25 * mood.hype - 0.15 * fast,
  };
  const world = WORLDS[id.world].looks as Partial<Record<LyricStyle, number>>;
  const seed = seedFor(b);
  return LYRIC_STYLES.map((s, i) => ({
    id: s,
    score: feel[s] + (world[s] ?? 0) + rand(seed, i) * (b.remix ? 0.55 : 0.28) + rand(id.artist, i) * 0.2 - (TIRED[b.avoid?.indexOf(s) ?? -1] ?? 0) * (s === "story" ? 0.5 : 1),
  })).sort((a, z) => z.score - a.score);
}
const TIRED = [0.62, 0.36, 0.15];
const seedFor = (b: Brief) => hash(b.remix ? `${b.track.id}~${b.remix}` : b.track.id);

/** The artist's picture is a highlight. A whole song of it would be a slide show, so it never leads. */
const lead = (list: Ranked[]) => (list[0]?.id === "portrait" && list.length > 1 ? [list[1]!, list[0]!, ...list.slice(2)] : list);

/** Marks lines that belong to a repeated section. */
export function findChorus(lines: Line[]): boolean[] {
  const key = lines.map((l) => l.words.map((w) => bare(w.text)).join(" "));
  const count = new Map<string, number>();
  key.forEach((k, i) => {
    if (k !== key[i - 1]) count.set(k, (count.get(k) ?? 0) + 1);
  });
  const hit = key.map((k, i) => lines[i]!.words.length >= 2 && (count.get(k) ?? 0) >= 2);
  for (let i = 1; i < hit.length - 1; i++) if (!hit[i] && hit[i - 1] && hit[i + 1]) hit[i] = true;
  for (let i = 0; i < hit.length; ) {
    let j = i;
    while (j < hit.length && hit[j] === hit[i]) j++;
    if (hit[i] && j - i < 2) hit.fill(false, i, j);
    i = j;
  }
  return hit;
}

/** Calm lets phrases breathe; wild cuts them short. */
const CUTS: Record<Intensity, { words: number; chars: number }> = {
  calm: { words: 7, chars: 33 },
  normal: { words: 6, chars: 27 },
  wild: { words: 4, chars: 18 },
};

/** Splits a line into cuts of a few words, preferring to break at punctuation, a pause, or halfway. */
export function cutLine(words: Word[], how: Intensity = "normal"): Word[][] {
  const max = CUTS[how];
  const chars = words.reduce((a, w) => a + w.text.length + 1, 0);
  if (words.length <= 1 || (words.length <= max.words && chars <= max.chars)) return [words];
  let at = 1;
  let best = -Infinity;
  for (let i = 1; i < words.length; i++) {
    const gap = words[i]!.start - words[i - 1]!.end;
    const punct = /[,.;:!?…]$/.test(words[i - 1]!.text) ? 0.5 : 0;
    const balance = 1 - Math.abs((i / words.length) * 2 - 1);
    // Never leave "in my" alone on screen: both halves need something worth reading.
    const strong = (ws: Word[]) => ws.some((w) => w.weight > 0.3);
    const thin = strong(words.slice(0, i)) && strong(words.slice(i)) ? 0 : -0.8;
    const score = balance + punct + thin + clamp(gap * 1.5, 0, 0.6) + (words[i - 1]!.weight > 0.3 ? 0.2 : -0.2);
    if (score > best) [best, at] = [score, i];
  }
  return [...cutLine(words.slice(0, at), how), ...cutLine(words.slice(at), how)];
}

const LEAD = 0.06;
/** Silence longer than this gets its own scene instead of a frozen phrase. */
const BREAK = 5.5;
const HOLD = 1.6;

/** A verse longer than this changes looks halfway. */
const LONG = 26;
/** The shortest time a place stays up before the next one may take over. */
const STAY = 1.9;
/** Cuts story mode where the lyrics move somewhere else. Places named too soon after a change are visited in passing. */
function byPlace(shots: Shot[]): Shot[][] {
  const parts: Shot[][] = [];
  for (const s of shots) {
    const last = parts[parts.length - 1];
    const here = last?.[0]!.tableau!.place;
    if (!last || (s.tableau!.place !== here && s.start - last[0]!.start >= STAY && s.tableau !== last[last.length - 1]!.tableau)) parts.push([s]);
    else last.push(s);
  }
  return parts;
}

function makeShots(groups: { words: Word[]; intensity: number; tableau?: Tableau }[], limit: number, seed: number): Shot[] {
  return groups.map((g, i) => {
    const next = groups[i + 1]?.words[0]!.start;
    const start = Math.max(0, g.words[0]!.start - LEAD);
    const end = next !== undefined ? next - LEAD : limit;
    return { words: g.words, start, end: Math.max(end, start + 0.2), seed: hash(`${seed}:${i}`), index: i, intensity: g.intensity, tableau: g.tableau };
  });
}

/** A title card built from the track name, timed like sung words. */
function titleShots(track: Track, from: number, until: number, seed: number): Shot[] {
  const clean = track.title.replace(/\s*[([].*?[)\]]/g, "").replace(/\s+-\s+.*$/, "").trim() || track.title;
  const artist = track.artist.trim();
  const step = clamp((until - from) / 9, 0.16, 0.34);
  let t = from;
  const timed = (text: string, weight: number): Word => {
    const w = { text, start: t, end: t + step, weight, echo: false };
    t += step;
    return w;
  };
  const title = clean.split(/\s+/).slice(0, 7).map((w) => timed(w, 0.7));
  const groups = cutLine(title).map((words) => ({ words, intensity: 0.5 }));
  t += step * 1.5;
  if (artist && t + 1.2 < until) groups.push({ words: artist.split(/\s+/).slice(0, 5).map((w) => timed(w, 0.5)), intensity: 0.4 });
  return makeShots(groups, until, seed);
}

/** Decides the whole edit: which style plays when, and how the words are cut. Same song in, same edit out. */
export function direct(b: Brief): Edit {
  const seed = seedFor(b);
  const how = b.intensity ?? "normal";
  const identity = identify(b);
  if (b.plan?.world && b.plan.world !== identity.world) identity.world = b.plan.world;
  const letters = WORLDS[identity.world].voices as readonly Voice[];
  // An artist keeps their lettering; a remix tries the next one.
  const v = (Math.floor(rand(identity.artist, 5) * 1.7) + (b.remix ?? 0)) % letters.length;
  const voices = [letters[v]!, letters[(v + 1) % letters.length]!];
  let ranked = rankStyles(b, identity);
  if (b.remix) {
    // A remix must look different from the version before it, so go through them in order.
    let last = lead(rankStyles({ ...b, remix: 0 }, identity)).slice(0, 2);
    for (let i = 1; i <= b.remix; i++) {
      const list = lead(rankStyles({ ...b, remix: i }, identity));
      ranked = [...list.filter((s) => !last.some((x) => x.id === s.id)), ...list.filter((s) => last.some((x) => x.id === s.id))];
      last = lead(ranked).slice(0, 2);
    }
  }
  ranked = lead(ranked);
  // A plan chooses the looks, unless the listener asked for something else: one locked style, one calm look, or a remix.
  const planned = !!b.plan && !b.only && !b.remix && how !== "calm";
  const looks = planned || (b.plan && !b.only && !b.remix) ? planLooks(b.plan!) : null;
  const main = b.only ?? looks?.[0] ?? ranked[0]!.id;
  // Calm keeps one look all the way through. Wild finds a new one for every chorus.
  const hooks: LyricStyle[] = b.only ? [b.only] : how === "calm" ? [main] : looks?.[1] ? [looks[1]] : ranked.slice(1, how === "wild" ? 4 : 3).map((s) => s.id);
  const chorus = hooks[0]!;
  // Verses take turns between looks, so the second one never replays the first.
  const verses: LyricStyle[] = b.only || how === "calm" ? [main] : [main, ...ranked.map((s) => s.id).filter((id) => id !== main && !hooks.includes(id)).slice(0, how === "wild" ? 3 : 2)];
  // A song with plenty to see gets at least one stretch of it drawn, whatever else suits it.
  if (verses.length > 1 && ![...verses.slice(0, 2), chorus].includes("story") && vividness(b.lyrics?.lines ?? []) > 0.25) verses.splice(1, 0, "story");
  const duration = Math.max(b.track.duration, 1);
  const plain = b.lyrics && b.lyrics.sync !== "none" ? b.lyrics.lines : [];
  const plan = plain.length ? b.plan : null;
  const lines = plan ? markLines(plain, plan).lines : plain;
  const staged = readLines(lines, seed, identity.world, plan?.scenes);
  const scenes: Scene[] = [];
  const push = (s: Omit<Scene, "seed">) => scenes.push({ ...s, seed: hash(`${seed}/${scenes.length}`) });

  if (!lines.length) {
    push({ style: "pulse", start: 0, end: duration, shots: [], kind: "break" });
    return { scenes, main: "pulse", chorus: "pulse", seed, identity, voices, why: "No synced lyrics, so it shows the cover visualizer." };
  }

  const first = lines[0]!.start;
  if (first > 2.2) {
    const cardEnd = first > 6.5 ? clamp(first * 0.6, 4, 5.5) : first - LEAD;
    push({ style: main, start: 0, end: cardEnd, shots: titleShots(b.track, 0.35, cardEnd, seed), kind: "title" });
    if (cardEnd < first - 1) push({ style: "pulse", start: cardEnd, end: first - LEAD, shots: [], kind: "break" });
  }

  const hit = plan ? lines.map((_, i) => sectionAt(plan, i).hook) : findChorus(lines);
  const same = (i: number, j: number) => (plan ? sectionAt(plan, i) === sectionAt(plan, j) : hit[i] === hit[j]);
  let round = 0;
  let turn = 0;
  for (let i = 0; i < lines.length; ) {
    let j = i + 1;
    while (j < lines.length && same(i, j) && lines[j]!.start - lines[j - 1]!.end < BREAK) j++;
    const isChorus = hit[i]!;
    // Half a minute of one look is long enough. The second half of a long verse moves on to the next.
    const long = !plan && !isChorus && verses.length > 1 && j - i >= 6 && lines[j - 1]!.end - lines[i]!.start > LONG;
    if (long) j = i + Math.ceil((j - i) / 2);
    if (isChorus) round++;
    const part = plan ? sectionAt(plan, i) : null;
    const block = lines.slice(i, j);
    const start = scenes.length ? block[0]!.start - LEAD : 0;
    const sung = block[block.length - 1]!.end;
    const next = lines[j]?.start ?? duration;
    const gap = next - sung > BREAK;
    const end = gap ? sung + HOLD : next - LEAD;
    const intensity = part ? 0.3 + 0.7 * part.energy : isChorus ? clamp(0.55 + 0.15 * round) : clamp(0.3 + 0.2 * (block[0]!.start / duration));
    const groups = block.flatMap((l, k) => cutLine(l.words, how).map((words) => ({ words, intensity, tableau: staged[i + k] })));
    const style: LyricStyle = planned && part ? part.style : isChorus ? hooks[how === "wild" ? (round - 1) % hooks.length : round > 2 && round % 2 ? hooks.length - 1 : 0]! : verses[turn++ % verses.length]!;
    const shots = makeShots(groups, end, seed + i);
    const kind = isChorus ? "chorus" : "verse";
    // Hooks swap the song's colours around, and every other verse is lit by the third one.
    const role = isChorus ? 1 : turn % 2 ? 0 : 2;
    if (style === "story") for (const p of byPlace(shots)) push({ style, start: p[0] === shots[0] ? start : p[0]!.start, end: p[p.length - 1]!.end, shots: p, kind, role, energy: part?.energy });
    else push({ style, start, end, shots, kind, role, energy: part?.energy });
    if (gap) push({ style: "pulse", start: end, end: next - LEAD, shots: [], kind: "break" });
    i = j;
  }
  scenes[scenes.length - 1]!.end = duration;
  const why = planned ? `Directed by AI: ${b.plan!.note}` : b.only ? `Locked to ${main}.` : `Picked ${main}${chorus !== main ? `, with ${hooks.join(", ")} for the chorus` : ""}.`;
  return { scenes, main, chorus, seed, identity, voices, why, directed: planned || undefined };
}

const sectionAt = (p: Plan, line: number): Section => p.sections.find((s) => line <= s.to) ?? p.sections[p.sections.length - 1]!;
/** The plan's styles, most-used first, with the verses' look ahead of the hook's. */
function planLooks(p: Plan): LyricStyle[] {
  const size = new Map<LyricStyle, number>();
  for (const s of p.sections) size.set(s.style, (size.get(s.style) ?? 0) + (s.to - s.from + 1) * (s.hook ? 0.5 : 1));
  return [...size].sort((a, z) => z[1] - a[1]).map(([id]) => id);
}

export function sceneAt(edit: Edit, t: number): Scene {
  let s = edit.scenes[0]!;
  for (const x of edit.scenes) if (x.start <= t) s = x;
  return s;
}
