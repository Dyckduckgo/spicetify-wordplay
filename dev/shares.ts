// How often each style leads, for made-up songs of every kind. Run: node --experimental-strip-types dev/shares.ts
import { buildAnalysis } from "../src/engine/analysis.ts";
import { LYRIC_STYLES, rankStyles } from "../src/engine/director.ts";
import { buildLyrics } from "../src/engine/lyrics.ts";
import { rand } from "../src/engine/math.ts";

export const TEXTS = {
  plain: "we were walking through the open door again and nobody knew what to say about it",
  sad: "tears keep falling since you left me lonely and the empty bed is cold goodbye",
  love: "hold me close my darling kiss me love your eyes your lips my heart forever",
  hype: "run the money boss I win the fight kill the beat bang wild savage gang",
  party: "dance tonight move your body on the floor hands up dj let the music groove",
  night: "driving down the highway under midnight neon city lights and stars above dreaming",
  playful: "sunshine candy ice cream summer smile yellow bubble happy friends and cherry sugar",
};
export function shares(profile: { f?: object; g?: string[]; text?: string }, n = 400, playlist = false) {
  const text = profile.text ?? TEXTS.plain;
  const lyrics = buildLyrics(Array.from({ length: 8 }, (_, i) => ({ text, start: 5 + i * 6 })), "x", 60);
  const count: Record<string, number> = Object.fromEntries(LYRIC_STYLES.map((s) => [s, 0]));
  let recent: any[] = [];
  for (let i = 0; i < n; i++) {
    const random = { energy: rand(i, 1), valence: rand(i, 2), danceability: rand(i, 3), acousticness: rand(i, 4) * rand(i, 5), tempo: 65 + rand(i, 6) * 110 };
    const analysis = buildAnalysis(null, profile.f === undefined ? random : profile.f, lyrics, 60);
    const track = { uri: "", id: `song-${i}`, title: "", artist: "", album: "", duration: 60, cover: null };
    const id = rankStyles({ track, lyrics, analysis, genres: profile.g ?? [], avoid: playlist ? recent : [] })[0]!.id;
    recent = [id, ...recent.filter((r) => r !== id)].slice(0, 3);
    count[id]! += 1 / n;
  }
  return count;
}
export const PROFILES: Record<string, { f?: object; g?: string[]; text?: string }> = {
  "any, plain words": {},
  "any, sad words": { text: TEXTS.sad },
  "any, love words": { text: TEXTS.love },
  "any, hype words": { text: TEXTS.hype },
  "any, party words": { text: TEXTS.party },
  "any, night words": { text: TEXTS.night },
  "any, playful words": { text: TEXTS.playful },
  "nothing known": { f: {} },
  rap: { f: { energy: 0.75, valence: 0.5, acousticness: 0.08, danceability: 0.8, tempo: 140 }, g: ["trap"], text: TEXTS.hype },
  metal: { f: { energy: 0.96, valence: 0.3, acousticness: 0.01, danceability: 0.35, tempo: 160 }, g: ["metal"] },
  techno: { f: { energy: 0.85, valence: 0.5, acousticness: 0.02, danceability: 0.8, tempo: 132 }, g: ["techno"], text: TEXTS.party },
  ballad: { f: { energy: 0.2, valence: 0.12, acousticness: 0.9, danceability: 0.35, tempo: 72 }, g: ["sad", "piano"], text: TEXTS.sad },
  "r&b": { f: { energy: 0.5, valence: 0.45, acousticness: 0.25, danceability: 0.7, tempo: 95 }, g: ["r&b"], text: TEXTS.night },
  bollywood: { f: { energy: 0.5, valence: 0.5, acousticness: 0.5, danceability: 0.55, tempo: 95 }, g: ["bollywood", "filmi"], text: TEXTS.love },
  "lo-fi": { f: { energy: 0.3, valence: 0.5, acousticness: 0.6, danceability: 0.6, tempo: 82 }, g: ["lo-fi beats"] },
  "indie pop": { f: { energy: 0.6, valence: 0.9, acousticness: 0.35, danceability: 0.7, tempo: 115 }, g: ["indie pop"], text: TEXTS.playful },
};
if (process.argv[1]?.endsWith("shares.ts")) {
  for (const playlist of [false, true]) {
    console.log(playlist ? "a playlist of similar songs" : "each song on its own");
    const table = Object.fromEntries(Object.entries(PROFILES).map(([k, p]) => [k, Object.fromEntries(Object.entries(shares(p, 400, playlist)).map(([s, v]) => [s, Math.round(v * 100)]))]));
    console.table(table);
  }
}
