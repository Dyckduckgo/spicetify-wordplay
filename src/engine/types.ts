import type { IconName } from "../generated/icons.ts";
import type { Identity, Voice } from "./identity.ts";
import type { Lang } from "./language.ts";
import type { Act } from "./plan.ts";
import type { Tableau } from "./reader.ts";

/** What we know about the playing track. Times everywhere in the engine are seconds. */
export interface Track {
  uri: string;
  id: string;
  title: string;
  artist: string;
  /** Everyone credited, when that is more than the first artist. */
  singers?: string;
  album: string;
  duration: number;
  cover: string | null;
  isrc?: string;
  artistUri?: string;
}

export interface Word {
  text: string;
  /** What it means, as one plain English word, whatever language it is in. "-" is a small word, "" an unknown one. */
  mean?: string;
  start: number;
  end: number;
  /** 0..1: how much this word deserves to be shouted. */
  weight: number;
  /** Part of a bracketed ad-lib such as "(yeah)". */
  echo: boolean;
  icon?: IconName;
  /** How it acts out its meaning. */
  act?: Act;
  /** Turns the whole picture this colour while its phrase is up. */
  hue?: number;
}
export interface Line {
  text: string;
  start: number;
  end: number;
  words: Word[];
}
export interface Lyrics {
  /** The main language, and whether that is Punjabi rather than Hindi. */
  lang?: Lang;
  punjabi?: boolean;
  lines: Line[];
  /** "word": real word timing. "line": lines are timed, words are estimated. "none": nothing we can sync to. */
  sync: "word" | "line" | "none";
  source: string;
  instrumental?: boolean;
}

export interface Analysis {
  tempo: number;
  /** Real beat times when Spotify gives them, otherwise an even grid. */
  beats: number[];
  bars: number[];
  loudness: { t: number; v: number }[];
  source: "analysis" | "tempo" | "guess";
  energy?: number;
  valence?: number;
  dance?: number;
  acoustic?: number;
}

export const LYRIC_STYLES = ["blocks", "tower", "tunnel", "doodle", "cutout", "rain", "neon", "laser", "torn", "petals", "pixel", "story", "stardust", "comic", "portrait"] as const;
export type LyricStyle = (typeof LYRIC_STYLES)[number];
/** "pulse" is the visualizer for songs and stretches without lyrics. */
export type StyleId = LyricStyle | "pulse";
export type Intensity = "calm" | "normal" | "wild";

/** A handful of words shown together, like one cut in an edit. */
export interface Shot {
  words: Word[];
  start: number;
  end: number;
  seed: number;
  index: number;
  /** 0..1, grows with each repeat of the chorus. */
  intensity: number;
  /** How the line this belongs to is staged. */
  tableau?: Tableau;
}
export interface Scene {
  style: StyleId;
  start: number;
  end: number;
  shots: Shot[];
  kind: "title" | "verse" | "chorus" | "break";
  /** Which of the palette's three castings lights this scene. */
  role?: number;
  /** 0..1, set by the AI director. Scales how hard the scene moves. */
  energy?: number;
  seed: number;
}
export interface Edit {
  /** What kind of song this is, and how its words are lettered. */
  identity: Identity;
  voices: readonly Voice[];
  scenes: Scene[];
  main: StyleId;
  chorus: StyleId;
  seed: number;
  why: string;
  /** The looks come from the AI director, not the rules. */
  directed?: boolean;
}
