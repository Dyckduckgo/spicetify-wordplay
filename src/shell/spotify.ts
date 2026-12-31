import type { Track } from "../engine/types.ts";

/** The parts of Spicetify this plugin touches. Everything is optional, because Spotify updates move things. */
export const S = (): any => (globalThis as any).Spicetify;

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export function within<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, sleep(ms).then(() => Promise.reject(new Error(`No answer in ${ms} ms`)))]);
}

const image = (u: unknown): string | null => {
  if (typeof u !== "string" || !u) return null;
  const id = u.match(/^spotify:image:([0-9a-z]+)$/i)?.[1];
  if (id) return `https://i.scdn.co/image/${id}`;
  return /^(https?:|data:|blob:)/.test(u) ? u : null;
};

export function toTrack(item: any): Track | null {
  const track = item?.contextTrack ?? item;
  const m = track?.metadata;
  if (!track?.uri || !m) return null;
  const images = Array.isArray(track.images) ? track.images : [];
  const ms = Number(m.duration ?? track.duration?.milliseconds);
  return {
    uri: track.uri,
    id: /^spotify:track:/.test(track.uri) ? track.uri.split(":").pop()! : track.uri,
    title: m.title || track.name || "",
    artist: m.artist_name || track.artists?.[0]?.name || "",
    singers: [m.artist_name, ...[1, 2, 3, 4].map((i) => m[`artist_name:${i}`]), ...(Array.isArray(track.artists) ? track.artists.map((a: any) => a?.name) : [])].filter((x, i, all) => typeof x === "string" && x && all.indexOf(x) === i).join(", ") || undefined,
    album: m.album_title || track.album?.name || "",
    duration: Number.isFinite(ms) && ms > 0 ? ms / 1000 : 0,
    cover: image(m.image_xlarge_url) ?? image(m.image_large_url) ?? image(images.at(-1)?.url) ?? image(m.image_url),
    isrc: m.isrc || track.external_ids?.isrc || undefined,
    artistUri: m.artist_uri || track.artists?.[0]?.uri || undefined,
  };
}
export const currentTrack = () => toTrack(S()?.Player?.data?.item);
export const nextTrack = () => toTrack(S()?.Player?.data?.nextItems?.[0] ?? S()?.Queue?.nextTracks?.[0]);
export const isSong = (t: Track) => /^spotify:track:[0-9A-Za-z]{22}$/.test(t.uri);

export const store = {
  get: (k: string): string | null => {
    try {
      return localStorage.getItem(`wordplay:${k}`);
    } catch {
      return null;
    }
  },
  drop: (k: string) => {
    try {
      localStorage.removeItem(`wordplay:${k}`);
    } catch {
      /* Nothing stored, nothing to drop. */
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(`wordplay:${k}`, v);
    } catch {
      /* Storage full or blocked: the setting just will not be remembered. */
    }
  },
};
