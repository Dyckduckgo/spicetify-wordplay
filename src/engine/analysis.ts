import { clamp } from "./math.ts";
import type { Analysis, Lyrics } from "./types.ts";

const nums = (list: unknown): number[] =>
  Array.isArray(list) ? list.map((b) => Number(b?.start)).filter((n) => Number.isFinite(n) && n >= 0) : [];

/** Combines whatever Spotify returned. Either argument may be missing. */
export function buildAnalysis(full: any, features: any, lyrics: Lyrics | null, duration: number): Analysis {
  const f = (k: string) => {
    const v = Number(features?.[k]);
    return features?.[k] != null && Number.isFinite(v) ? clamp(v) : undefined;
  };
  const traits = { energy: f("energy"), valence: f("valence"), dance: f("danceability"), acoustic: f("acousticness") };
  const beats = nums(full?.beats);
  if (beats.length > 8) {
    const loudness = (Array.isArray(full.segments) ? full.segments : [])
      .map((s: any) => ({ t: Number(s.start) + Number(s.loudness_max_time ?? 0), v: clamp((Number(s.loudness_max) + 34) / 32) }))
      .filter((s: any) => Number.isFinite(s.t) && Number.isFinite(s.v));
    const tempo = Number(full.track?.tempo) || 60 / ((beats[beats.length - 1]! - beats[0]!) / (beats.length - 1));
    return { tempo, beats, bars: nums(full.bars), loudness, source: "analysis", ...traits };
  }
  const known = Number(features?.tempo);
  const tempo = known > 30 && known < 260 ? known : guessTempo(lyrics);
  const step = 60 / tempo;
  const first = (lyrics?.lines[0]?.start ?? 0) % step;
  const grid: number[] = [];
  for (let t = first; t < duration; t += step) grid.push(t);
  return {
    tempo,
    beats: grid,
    bars: grid.filter((_, i) => i % 4 === 0),
    loudness: [],
    source: known > 30 && known < 260 ? "tempo" : "guess",
    ...traits,
  };
}

/** Finds the tempo whose half-beat grid the word starts fall on most often. A guess, used only when Spotify has nothing. */
export function guessTempo(lyrics: Lyrics | null): number {
  const gaps: number[] = [];
  const starts = lyrics?.sync === "word" ? lyrics.lines.flatMap((l) => l.words.map((w) => w.start)) : [];
  for (let i = 1; i < starts.length; i++) {
    const g = starts[i]! - starts[i - 1]!;
    if (g > 0.12 && g < 2) gaps.push(g);
  }
  if (gaps.length < 24) return 104;
  let best = 104;
  let bestScore = -Infinity;
  for (let bpm = 70; bpm <= 165; bpm++) {
    const half = 30 / bpm;
    let score = 0;
    for (const g of gaps) {
      const off = Math.abs(g / half - Math.round(g / half));
      score += Math.exp(-((off / 0.13) ** 2));
    }
    // Faster grids match anything, so charge a little for speed.
    score = score / gaps.length - (bpm - 70) * 0.0016;
    if (score > bestScore) [best, bestScore] = [bpm, score];
  }
  return best;
}

/** Index of the last item starting at or before `t`, or -1. */
export function before(list: readonly number[], t: number): number {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid]! <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

/** 1 on the beat, falling to 0 before the next. First beats of a bar hit harder. */
export function pulseAt(a: Analysis, t: number): number {
  const i = before(a.beats, t);
  if (i < 0) return 0;
  const bar = before(a.bars, t + 0.03);
  const strong = bar >= 0 && Math.abs(a.bars[bar]! - a.beats[i]!) < 0.06;
  const guess = a.source === "guess" ? 0.45 : 1;
  return Math.exp(-(t - a.beats[i]!) * 6.5) * (strong ? 1 : 0.6) * guess;
}

/** Smoothed 0..1 loudness. Without real data this sits at a steady middle level. */
export function loudAt(a: Analysis, t: number): number {
  const s = a.loudness;
  if (!s.length) return 0.55;
  let lo = 0;
  let hi = s.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (s[mid]!.t <= t) lo = mid + 1;
    else hi = mid;
  }
  let sum = 0;
  let w = 0;
  for (let i = Math.max(0, lo - 5); i < Math.min(s.length, lo + 2); i++) {
    const k = Math.exp(-(((t - s[i]!.t) / 0.28) ** 2));
    sum += s[i]!.v * k;
    w += k;
  }
  return w > 1e-4 ? sum / w : s[clamp(lo, 0, s.length - 1)]!.v;
}
