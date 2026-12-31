import { clamp } from "./math.ts";
import type { Line, Lyrics, Word } from "./types.ts";
import { type Lang, isPunjabi, languages, meaning } from "./language.ts";
import { actFor, hueFor, iconFor, isFiller, sense } from "./words.ts";

interface RawWord {
  text: string;
  start: number;
  end?: number;
}
export interface RawLine {
  text: string;
  start: number;
  end?: number;
  words?: RawWord[];
}

const COMPLEX = /[\p{Script=Devanagari}\p{Script=Arabic}\p{Script=Bengali}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Gujarati}\p{Script=Gurmukhi}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Thai}\p{Script=Hebrew}]/u;
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
/** Scripts whose letters join up, so a word must be drawn whole and never split into letters. */
export const joinsUp = (s: string) => COMPLEX.test(s);

/** Plain "[mm:ss.xx] text" files, including the "<mm:ss.xx>" word marks some of them carry. */
export function parseLrc(lrc: string): RawLine[] {
  const out: RawLine[] = [];
  const time = (m: string, s: string) => Number(m) * 60 + Number(s.replace(":", "."));
  for (const row of lrc.split(/\r?\n/)) {
    const stamps = [...row.matchAll(/\[(\d+):(\d{1,2}(?:[.:]\d+)?)\]/g)];
    if (!stamps.length) continue;
    const body = row.replace(/\[[^\]]*\]/g, "").trim();
    const marks = [...body.matchAll(/<(\d+):(\d{1,2}(?:[.:]\d+)?)>([^<]*)/g)];
    const text = body.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
    for (const s of stamps) {
      const line: RawLine = { text, start: time(s[1]!, s[2]!) };
      if (marks.length && stamps.length === 1) line.words = marks.map((m) => ({ text: m[3]!, start: time(m[1]!, m[2]!) }));
      out.push(line);
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

/** LRCLIB and lrc.red share this format. `data` is the already-parsed YAML. */
export function parseLyricsfile(data: any): { lines: RawLine[]; instrumental: boolean } {
  if (!data || String(data.version) !== "1.0") throw new Error("Unknown lyricsfile version");
  if (data.metadata?.instrumental) return { lines: [], instrumental: true };
  const sec = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v / 1000 : undefined);
  const lines: RawLine[] = [];
  for (const l of Array.isArray(data.lines) ? data.lines : []) {
    const start = sec(l?.start_ms);
    if (start === undefined || typeof l.text !== "string") continue;
    const words: RawWord[] = [];
    for (const w of Array.isArray(l.words) ? l.words : []) {
      const ws = sec(w?.start_ms);
      if (ws !== undefined && typeof w.text === "string") words.push({ text: w.text, start: ws, end: sec(w.end_ms) });
    }
    words.sort((a, b) => a.start - b.start);
    lines.push({ text: l.text, start, end: sec(l.end_ms), words: words.length ? words : undefined });
  }
  return { lines: lines.sort((a, b) => a.start - b.start), instrumental: false };
}

export function splitWords(text: string): string[] {
  const parts = text.split(/\s+/).filter(Boolean);
  if (!CJK.test(text) || typeof Intl.Segmenter !== "function") return parts;
  const seg = new Intl.Segmenter(undefined, { granularity: "word" });
  return parts.flatMap((p) => {
    if (!CJK.test(p)) return [p];
    const out: string[] = [];
    for (const s of seg.segment(p)) {
      if (s.isWordLike || !out.length) out.push(s.segment);
      else out[out.length - 1] += s.segment;
    }
    return out;
  });
}

/** Rough sung length of a word: vowel groups, or characters for scripts without vowels to count. */
export function syllables(word: string): number {
  if (CJK.test(word)) return Math.max(1, [...word].filter((c) => CJK.test(c)).length);
  const w = word.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\p{L}\d]/gu, "");
  if (!/[a-z]/.test(w)) return Math.max(1, Math.round([...w].length / 2.5));
  const groups = w.replace(/e$/, "").match(/[aeiouy]+/g)?.length ?? 0;
  return Math.max(1, groups);
}

/** Timed pieces may be syllables, so glue together anything not separated by a space. */
function joinSyllables(pieces: RawWord[], text: string): RawWord[] {
  const joined = pieces.map((p) => p.text).join("");
  const spaced = /\s/.test(joined.trim()) || !/\s/.test(text.trim());
  if (CJK.test(text)) return pieces.filter((p) => p.text.trim()).map((p) => ({ ...p, text: p.text.trim() }));
  const out: RawWord[] = [];
  let open = false;
  for (const p of pieces) {
    const t = p.text;
    if (!t.trim()) {
      open = false;
      continue;
    }
    const last = out[out.length - 1];
    if (spaced && open && last && !/^\s/.test(t)) {
      last.text += t.trim();
      last.end = p.end;
    } else out.push({ text: t.trim(), start: p.start, end: p.end });
    open = !/\s$/.test(t);
  }
  return out;
}

const NOISE = /^[\s♪♫♩♬.·•…\-–—*]*$/u;

/** Turns any source's lines into timed words, filling in whatever timing the source left out. */
export function buildLyrics(raw: RawLine[], source: string, duration: number): Lyrics {
  const src = raw.filter((l) => Number.isFinite(l.start));
  const lines: Line[] = [];
  let timed = 0;
  for (let i = 0; i < src.length; i++) {
    const l = src[i]!;
    if (NOISE.test(l.text)) continue;
    const next = src[i + 1]?.start ?? Math.max(duration, l.start + 4);
    const room = Math.max(0.3, next - l.start);
    let words: RawWord[] = [];
    if (l.words?.length) words = joinSyllables(l.words, l.text).filter((w) => !NOISE.test(w.text));
    if (words.length) timed++;
    else {
      const texts = splitWords(l.text).filter((w) => !NOISE.test(w));
      const cost = texts.map((w) => syllables(w) + 0.45 + (/[,.;!?]$/.test(w) ? 0.5 : 0));
      const total = cost.reduce((a, b) => a + b, 0) || 1;
      // People rarely stretch a line over a long gap, so cap the pace instead of filling the silence.
      const span = Math.min((l.end ?? next) - l.start, room, total * 0.3 + 0.25) * 0.94;
      let at = l.start;
      words = texts.map((text, k) => {
        const start = at;
        at += (span * cost[k]!) / total;
        return { text, start, end: at };
      });
    }
    if (!words.length) continue;
    let depth = 0;
    const done: Word[] = words.map((w, k) => {
      const opens = /[([（]/.test(w.text);
      const closes = /[)\]）]/.test(w.text);
      if (opens) depth++;
      const echo = depth > 0;
      if (closes) depth = Math.max(0, depth - 1);
      const follow = words[k + 1]?.start ?? Math.min(next, w.start + 1.6);
      const end = Math.max(w.start + 0.06, Math.min(w.end ?? follow, Math.max(follow, w.start + 0.06)));
      const text = w.text.replace(/[()[\]（）"“”]/g, "").trim() || w.text;
      return { text, start: w.start, end, weight: 0, echo };
    });
    lines.push({ text: l.text.trim(), start: done[0]!.start, end: done[done.length - 1]!.end, words: done });
  }
  untangle(lines);
  const texts = lines.map((l) => l.text);
  const langs = languages(texts);
  lines.forEach((l, i) => understand(l, langs[i]!));
  weigh(lines);
  const sync = !lines.length ? "none" : timed > lines.length * 0.5 ? "word" : "line";
  const count = (x: string) => langs.filter((l) => l === x).length;
  const lang = (["en", "hi", "es", "fr", "other"] as const).reduce((a, b) => (count(b) > count(a) ? b : a), "en");
  return { lines, sync, source, lang, punjabi: lang === "hi" && isPunjabi(texts) };
}

/** Everything a word sets off, a picture, a movement or a colour, comes from its meaning in the line's own language. */
function understand(l: Line, lang: Lang) {
  for (const w of l.words) {
    w.mean = meaning(w.text, lang);
    w.icon = iconFor(w.mean);
    w.act = actFor(w.mean);
    w.hue = hueFor(w.mean);
  }
  l.words.forEach((w, k) => {
    const next = l.words[k + 1];
    if (next && w.mean === "ice" && next.mean?.startsWith("cream")) w.icon = next.icon = "ice-cream";
  });
}

/**
 * Real recordings have voices that overlap, but every style shows one word after another.
 * Backing vocals sung under a line are dropped; a line cut off by the next one is hurried to finish first.
 */
function untangle(lines: Line[]) {
  for (let i = 0; i < lines.length - 1; ) {
    const a = lines[i]!;
    const b = lines[i + 1]!;
    const lastOfA = a.words[a.words.length - 1]!;
    if (b.start > lastOfA.start) {
      i++;
      continue;
    }
    const under = b.words.every((w) => w.echo) || b.words[b.words.length - 1]!.start <= lastOfA.start;
    const together = b.start - a.start < 0.1;
    if (under || together) {
      const loser = together && a.words.length < b.words.length ? i : i + 1;
      lines.splice(loser, 1);
      if (loser === i && i > 0) i--;
      continue;
    }
    const keep = a.words.filter((w) => w.start < b.start - 0.07);
    const tail = a.words.slice(keep.length);
    const from = keep.length ? keep[keep.length - 1]!.start : a.start;
    const step = (b.start - from) / (tail.length + 1);
    tail.forEach((w, k) => {
      w.start = from + step * (k + 1);
      w.end = w.start + step;
    });
    const edge = keep[keep.length - 1];
    if (edge) edge.end = Math.min(edge.end, from + step);
    a.end = b.start;
    i++;
  }
}

function weigh(lines: Line[]) {
  for (const l of lines) {
    const longest = Math.max(...l.words.map((w) => w.end - w.start));
    l.words.forEach((w, i) => {
      const held = (w.end - w.start) / (longest || 1);
      let v = w.mean === "-" || isFiller(sense(w)) ? 0.05 : 0.35 + 0.25 * held + Math.min(0.2, w.text.length * 0.022);
      if (w.icon || w.act || w.hue !== undefined) v += 0.25;
      if (i === l.words.length - 1) v += 0.1;
      if (w.echo) v *= 0.6;
      w.weight = clamp(v);
    });
  }
}
