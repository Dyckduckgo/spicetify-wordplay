import { LYRIC_STYLES, type LyricStyle } from "../engine/director.ts";
import { clamp } from "../engine/math.ts";
import type { Intensity } from "../engine/types.ts";
import { store } from "./spotify.ts";

export type Lock = LyricStyle | "auto";
export const INTENSITIES = ["calm", "normal", "wild"] as const;
const KEEP = 400;
/** Lyrics can be moved this far either way, in tenths of a second. */
const REACH = 50;

const oneOf = <T extends string>(v: string | null, list: readonly T[], otherwise: T): T => (list.includes(v as T) ? (v as T) : otherwise);
const tenths = (v: unknown) => (Number.isFinite(Number(v)) ? clamp(Math.round(Number(v)), -REACH, REACH) : 0);

/** Everything the menu changes. Remix and timing belong to a song; the rest is for every song. */
export class Settings {
  style: Lock = oneOf(store.get("style"), ["auto", ...LYRIC_STYLES], "auto");
  intensity: Intensity = oneOf(store.get("intensity"), INTENSITIES, "normal");
  steady = (store.get("steady") ?? (matchMedia("(prefers-reduced-motion: reduce)").matches ? "1" : "0")) === "1";
  private shared = tenths(store.get("delay"));
  /** Song id -> [remix, delay in tenths], oldest first. */
  private readonly songs = new Map<string, [number, number]>();

  constructor() {
    try {
      const saved = JSON.parse(store.get("songs") ?? "[]");
      for (const [id, remix, delay] of Array.isArray(saved) ? saved.filter(Array.isArray) : []) {
        if (typeof id === "string") this.songs.set(id, [clamp(Math.trunc(Number(remix)) || 0, 0, 999), tenths(delay)]);
      }
    } catch {
      /* Unreadable: start fresh. */
    }
  }

  setStyle(v: Lock) {
    this.style = v;
    store.set("style", v);
  }
  setIntensity(v: Intensity) {
    this.intensity = v;
    store.set("intensity", v);
  }
  setSteady(v: boolean) {
    this.steady = v;
    store.set("steady", v ? "1" : "0");
  }

  remix(id: string) {
    return this.songs.get(id)?.[0] ?? 0;
  }
  setRemix(id: string, n: number) {
    this.put(id, n, this.songs.get(id)?.[1] ?? 0);
  }
  /** Seconds. Above zero shows the lyrics later. */
  delay(id: string) {
    return clamp(this.shared + (this.songs.get(id)?.[1] ?? 0), -REACH, REACH) / 10;
  }
  nudge(id: string, by: number) {
    const total = clamp(Math.round(this.delay(id) * 10) + by, -REACH, REACH);
    this.put(id, this.remix(id), total - this.shared);
  }
  /** Bluetooth headphones are late for every song, so one song's timing can become the rule. */
  shareDelay(id: string) {
    this.shared = Math.round(this.delay(id) * 10);
    store.set("delay", String(this.shared));
    this.put(id, this.remix(id), 0);
  }
  resetDelay(id: string) {
    this.shared = 0;
    store.set("delay", "0");
    this.put(id, this.remix(id), 0);
  }
  /** This song's timing differs from the one used everywhere. */
  ownDelay(id: string) {
    return (this.songs.get(id)?.[1] ?? 0) !== 0;
  }

  private put(id: string, remix: number, delay: number) {
    this.songs.delete(id);
    if (remix || delay) this.songs.set(id, [remix, delay]);
    while (this.songs.size > KEEP) this.songs.delete(this.songs.keys().next().value!);
    store.set("songs", JSON.stringify([...this.songs].map(([k, v]) => [k, ...v])));
  }
}
