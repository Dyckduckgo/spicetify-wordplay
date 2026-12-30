import { JSON_SCHEMA, load } from "js-yaml";
import { buildAnalysis } from "../engine/analysis.ts";
import { buildLyrics, parseLrc, parseLyricsfile } from "../engine/lyrics.ts";
import type { Analysis, Lyrics, Track } from "../engine/types.ts";
import { bare } from "../engine/words.ts";
import { S, isSong, store, within } from "./spotify.ts";

const CLIENT = `Wordplay/${__VERSION__}`;
const cosmos = (url: string): Promise<any> => within(Promise.resolve(S().CosmosAsync.get(url)), 7000);

async function web(url: string, headers: Record<string, string>): Promise<Response | null> {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res;
}

function fromLyricsfile(text: string, source: string, duration: number): Lyrics {
  if (text.length > 1_000_000) throw new Error("Lyrics file is too large");
  const { lines, instrumental } = parseLyricsfile(load(text, { schema: JSON_SCHEMA }));
  return { ...buildLyrics(lines, source, duration), instrumental };
}

const plain = (s: string) => s.replace(/\s*[([](?:feat|ft|with)\b.*?[)\]]/gi, "").replace(/\s+-\s+(?:remaster|live|single|radio|deluxe).*$/i, "").trim();
const same = (a: string, b: string) => bare(plain(a)) === bare(plain(b));

async function lrclib(t: Track): Promise<Lyrics | null> {
  const head = { "x-user-agent": CLIENT };
  const q = (o: Record<string, string>) => new URLSearchParams(o).toString();
  const read = (d: any): Lyrics | null => {
    if (!d) return null;
    if (d.instrumental) return { lines: [], sync: "none", source: "LRCLIB", instrumental: true };
    if (d.lyricsfile) {
      try {
        const l = fromLyricsfile(d.lyricsfile, "LRCLIB", t.duration);
        if (l.sync !== "none" || l.instrumental) return l;
      } catch (e) {
        console.warn("[wordplay] could not read a word-timed file, using line timing", e);
      }
    }
    return d.syncedLyrics ? buildLyrics(parseLrc(d.syncedLyrics), "LRCLIB", t.duration) : null;
  };
  const exact = await web(`https://lrclib.net/api/get?${q({ track_name: t.title, artist_name: t.artist, album_name: t.album, duration: String(Math.round(t.duration)) })}`, head);
  const hit = exact && read(await exact.json());
  if (hit) return hit;
  const res = await web(`https://lrclib.net/api/search?${q({ track_name: plain(t.title), artist_name: t.artist })}`, head);
  const list: any[] = res ? await res.json() : [];
  // A different recording would drift out of sync, so only accept a very close length.
  const best = (Array.isArray(list) ? list : [])
    .filter((d) => (d.lyricsfile || d.syncedLyrics) && Math.abs(Number(d.duration) - t.duration) <= 2.5 && same(String(d.trackName ?? ""), t.title))
    .sort((a, b) => Number(!!b.lyricsfile) - Number(!!a.lyricsfile) || Math.abs(a.duration - t.duration) - Math.abs(b.duration - t.duration))[0];
  return read(best);
}

async function lrcRed(t: Track): Promise<Lyrics | null> {
  const head = { "X-Client-ID": CLIENT };
  let isrc = /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/i.test(t.isrc ?? "") ? t.isrc!.toUpperCase() : null;
  let file = isrc ? await web(`https://lrc.red/s/${isrc}.lyricsfile.yaml`, head) : null;
  if (!file) {
    const res = await web(`https://lrc.red/search.json?q=${encodeURIComponent(`${plain(t.title)} ${t.artist}`)}`, head);
    const hits: any[] = (res && (await res.json()))?.hits ?? [];
    const hit = hits
      .filter((h) => same(String(h.title ?? ""), t.title) && bare(String(h.artist ?? "")).includes(bare(t.artist)) && Math.abs(Number(h.duration) - t.duration) <= 2.5)
      .sort((a, b) => Math.abs(a.duration - t.duration) - Math.abs(b.duration - t.duration))[0];
    isrc = hit?.isrc ?? null;
    file = isrc ? await web(`https://lrc.red/s/${encodeURIComponent(isrc)}.lyricsfile.yaml`, head) : null;
  }
  return file ? fromLyricsfile(await file.text(), "lrc.red", t.duration) : null;
}

async function spotify(t: Track): Promise<Lyrics | null> {
  if (!isSong(t)) return null;
  const body = await cosmos(`https://spclient.wg.spotify.com/color-lyrics/v2/track/${t.id}?format=json&vocalRemoval=false&market=from_token`);
  const l = body?.lyrics;
  if (!l || l.syncType === "UNSYNCED" || !Array.isArray(l.lines)) return null;
  const raw = l.lines.map((x: any) => ({ text: String(x.words ?? ""), start: Number(x.startTimeMs) / 1000 }));
  return buildLyrics(raw, "Spotify", t.duration);
}

/**
 * Asks every source at once. Word-timed lyrics win as soon as they arrive; otherwise the best line-timed set.
 * `retry` means a source failed rather than answering "none", so the result should not be remembered.
 */
export async function findLyrics(t: Track): Promise<{ lyrics: Lyrics | null; retry: boolean }> {
  // Podcasts and adverts have no lyrics, and their titles are nobody else's business.
  if (!t.title || !/^spotify:(track|local):/.test(t.uri)) return { lyrics: null, retry: false };
  let failed = false;
  const jobs = [spotify(t), lrclib(t), lrcRed(t)].map((p) =>
    p.catch((e) => {
      failed = true;
      console.info("[wordplay] lyrics source skipped:", e?.message ?? e);
      return null;
    }),
  );
  const early = new Promise<Lyrics>((done) => jobs.forEach((j) => void j.then((l) => l?.sync === "word" && done(l))));
  const all = Promise.all(jobs).then((r) => r.find((l) => l?.sync === "word") ?? r.find((l) => l?.sync === "line") ?? r.find((l) => l?.instrumental) ?? null);
  const lyrics = await Promise.race([early, all]);
  return { lyrics, retry: !lyrics && failed };
}

export async function findAnalysis(t: Track, lyrics: Lyrics | null): Promise<Analysis> {
  const base = "https://spclient.wg.spotify.com/audio-attributes/v1";
  const ask = (path: string) =>
    isSong(t)
      ? cosmos(`${base}/${path}/${t.id}?format=json`).catch((e) => {
          console.info(`[wordplay] no ${path}:`, e?.message ?? e);
          return null;
        })
      : Promise.resolve(null);
  const [full, features] = await Promise.all([ask("audio-analysis"), ask("audio-features")]);
  return buildAnalysis(full, features, lyrics, t.duration);
}

/** Artist genre tags. Nice to have, so it gives up quickly and remembers what it learns. */
export async function findGenres(t: Track): Promise<string[]> {
  const id = t.artistUri?.split(":").pop();
  if (!id || !/^[0-9A-Za-z]{22}$/.test(id)) return [];
  const saved = store.get(`genres:${id}`);
  if (saved) return saved.split("|").filter(Boolean);
  try {
    const a = await within(Promise.resolve(S().CosmosAsync.get(`https://api.spotify.com/v1/artists/${id}`)), 2500);
    if (!Array.isArray(a?.genres)) return [];
    store.set(`genres:${id}`, a.genres.join("|") || "|");
    return a.genres;
  } catch {
    return [];
  }
}

export async function loadCover(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return null;
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.decoding = "async";
  img.src = url;
  try {
    await within(img.decode(), 8000);
    return img;
  } catch {
    return null;
  }
}
export function pixels(img: HTMLImageElement): Uint8ClampedArray | null {
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 48;
    const x = c.getContext("2d", { willReadFrequently: true })!;
    x.drawImage(img, 0, 0, 48, 48);
    return x.getImageData(0, 0, 48, 48).data;
  } catch {
    return null;
  }
}
