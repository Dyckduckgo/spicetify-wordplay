import { prog, smooth } from "./math.ts";
import { STYLES } from "../styles/index.ts";
import { loudAt, pulseAt } from "./analysis.ts";
import { type Palette, lch, recast, steer } from "./color.ts";
import { develop, pickGrade, songPalette } from "./grade.ts";
import type { Grade } from "./identity.ts";
import { GLOW, Post, cutFor } from "./post.ts";
import { BRIGHT } from "./places.ts";
import { sceneAt } from "./director.ts";
import { loadFonts } from "./fonts.ts";
import { Renderer } from "./renderer.ts";
import type { Analysis, Edit, Intensity, Scene, Track } from "./types.ts";

export interface Show {
  track: Track;
  edit: Edit;
  analysis: Analysis;
  palette: Palette;
  intensity: Intensity;
  /** Smooth out brightness jumps on the beat. */
  steady: boolean;
  /** Seconds to hold the lyrics back (or, below zero, bring them forward). */
  delay: number;
  /** The AI director's choice of grade. */
  grade?: Grade;
  /** The palette was chosen on purpose, so the artist's usual colour must not bend it. */
  chosen?: boolean;
}
export interface Clock {
  /** Song position in seconds. */
  now(): number;
  playing(): boolean;
}

const CALM = matchMedia("(prefers-reduced-motion: reduce)");
const MAX_PIXELS = 2240 * 1260;
const EARLY = 0.16;
const MOTION: Record<Intensity, number> = { calm: 0.3, normal: 1, wild: 1.8 };

/** A word like "blue" washes the picture in its colour until its phrase ends. */
function tint(pal: Palette, scene: Scene, t: number, steady: boolean): Palette {
  // With flashing reduced, colours drift instead of switching, and never go all the way.
  const [into, back, most] = steady ? [2.4, 2.4, 0.5] : [0.35, 0.5, 1];
  let out = pal;
  for (const shot of scene.shots) {
    if (shot.start > t || shot.end + back < t) continue;
    for (const w of shot.words) {
      if (w.hue === undefined || w.start > t) continue;
      out = steer(out, w.hue, most * smooth(prog(t, w.start, into)) * (1 - smooth(prog(t, shot.end, back))));
    }
  }
  return out;
}

/** 1 as a heavy word lands, fading within a fifth of a second. Paper styles shake by themselves. */
function hitAt(scene: Scene, t: number): number {
  if (scene.style === "torn" || scene.style === "pixel" || scene.style === "doodle") return 0;
  let hit = 0;
  for (const shot of scene.shots) {
    if (shot.start > t || shot.end < t) continue;
    for (const w of shot.words) if (w.start <= t && w.weight > 0.45) hit = Math.max(hit, w.weight * Math.exp(-(t - w.start) * 11) * (w.act === "slam" ? 1.8 : 1));
  }
  return hit;
}

/** Owns the canvas and the frame loop. When stopped it holds no graphics memory at all. */
export class Stage {
  readonly canvas = document.createElement("canvas");
  private readonly host: HTMLElement;
  private readonly clock: Clock;
  private r: Renderer | null = null;
  private post: Post | null = null;
  private show: Show | null = null;
  private cover: TexImageSource | null = null;
  private raf = 0;
  private poll = 0;
  private dead = false;
  private lost = false;
  private pos = 0;
  private last = 0;
  private quality = 1;
  private slow = 0;
  private fast = 0;
  private dirty = true;
  private readonly watch: ResizeObserver;
  onError: (e: unknown) => void = () => {};

  constructor(host: HTMLElement, clock: Clock) {
    this.host = host;
    this.clock = clock;
    this.canvas.className = "wp-canvas";
    host.prepend(this.canvas);
    this.watch = new ResizeObserver(() => this.wake());
    this.watch.observe(host);
    this.canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.lost = true;
      this.r = null;
      this.post = null;
    });
    this.canvas.addEventListener("webglcontextrestored", () => {
      this.lost = false;
      this.wake();
    });
    void loadFonts().then(() => {
      if (this.dead) return;
      this.pos = clock.now();
      // Spotify only reports progress while playing, so check gently for seeks made on pause.
      this.poll = window.setInterval(() => {
        if (!this.raf && (clock.playing() || Math.abs(clock.now() - this.pos) > 0.05)) this.wake();
      }, 250);
      this.wake();
    });
  }

  private grade: Grade = "clean";
  private pal: Palette | null = null;
  play(show: Show) {
    this.show = show;
    const { identity, seed } = show.edit;
    this.pal = show.chosen ? show.palette : songPalette(show.palette, identity);
    this.grade = show.grade ?? pickGrade(identity, this.pal, seed);
    this.wake();
  }
  private photo: { img: TexImageSource; wide: number } | null = null;
  private hang() {
    const { photo, cover, r } = this;
    r?.setPhoto(photo?.img ?? cover, photo?.wide ?? 1);
  }
  /** The artist's picture, or null to use the cover in its place. */
  setPhoto(img: HTMLImageElement | null) {
    this.photo = img && img.naturalHeight ? { img, wide: img.naturalWidth / img.naturalHeight } : null;
    this.hang();
    this.wake();
  }
  setCover(img: TexImageSource | null) {
    this.cover = img;
    this.r?.setCover(img);
    if (!this.photo) this.hang();
    this.wake();
  }

  wake() {
    this.dirty = true;
    if (!this.raf && !this.dead) {
      this.last = 0;
      this.raf = requestAnimationFrame(this.tick);
    }
  }

  private readonly tick = (ms: number) => {
    this.raf = 0;
    if (this.dead || !this.show) return;
    try {
      const real = this.clock.now();
      const playing = this.clock.playing();
      const dt = this.last ? Math.min(0.1, (ms - this.last) / 1000) : 0;
      const off = real - (this.pos + dt);
      // Spotify's own clock ticks unevenly. Follow it softly, and jump only on a real seek.
      if (!playing || !this.last || Math.abs(off) > 0.18) this.pos = real;
      else this.pos += dt + off * 0.08;
      if (this.last) this.tune((ms - this.last) / 1000);
      this.last = ms;
      this.draw(this.pos);
      if (playing || this.dirty) {
        this.dirty = false;
        this.raf = requestAnimationFrame(this.tick);
      }
    } catch (e) {
      this.dispose();
      this.onError(e);
    }
  };

  /** Lowers the resolution if this computer cannot keep up, and raises it again if it can. */
  private tune(dt: number) {
    if (dt > 0.25) return;
    this.slow = dt > 0.024 ? this.slow + 1 : Math.max(0, this.slow - 0.5);
    this.fast = dt < 0.018 ? this.fast + 1 : 0;
    if (this.slow > 45 && this.quality > 0.5) {
      this.quality = Math.max(0.5, this.quality * 0.8);
      this.slow = this.fast = 0;
    } else if (this.fast > 1800 && this.quality < 1) {
      this.quality = Math.min(1, this.quality * 1.12);
      this.fast = 0;
    }
  }

  draw(t: number) {
    const s = this.show;
    const box = this.host.getBoundingClientRect();
    if (!s || this.lost || box.width < 8 || box.height < 8) return;
    if (!this.r) {
      if (this.canvas.isConnected === false) return;
      this.r = new Renderer(this.canvas);
      this.r.setCover(this.cover);
      this.hang();
    }
    const r = this.r;
    const pal = this.pal ?? s.palette;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const k = Math.min(dpr, Math.sqrt(MAX_PIXELS / (box.width * box.height))) * this.quality;
    r.resize(Math.max(2, Math.round(box.width * k)), Math.max(2, Math.round(box.height * k)));
    r.frame();
    r.flash = s.steady ? 0.15 : 1;
    // Lyrics can be nudged; the beat always stays with the sound.
    const at = t - s.delay;
    const list = s.edit.scenes;
    // A transition starts just before its scene does, so it is mostly over when the first word lands.
    const scene = sceneAt(s.edit, at + EARLY);
    const n = list.indexOf(scene);
    const last = list[n - 1];
    const base = MOTION[s.intensity] * (CALM.matches ? 0.25 : 1);
    const beat = pulseAt(s.analysis, t);
    // Loudness jumps on every drum hit, so the steady setting follows its slow average instead.
    const loud = s.steady ? [-1.6, -0.8, 0, 0.8, 1.6].reduce((a, d) => a + loudAt(s.analysis, t + d) / 5, 0) : loudAt(s.analysis, t);
    const paint = (sc: Scene, when: number) =>
      STYLES[sc.style].draw({
        r, beat, loud,
        scene: sc,
        t: when,
        song: t,
        edit: s.edit,
        track: s.track,
        pal: tint(recast(pal, sc.role ?? 0), sc, when, s.steady),
        insist: develop(this.grade, pal, false).insist,
        analysis: s.analysis,
        motion: base * (sc.energy === undefined ? 1 : 0.6 + 0.7 * sc.energy),
        steady: s.steady,
      });

    const post = (this.post ??= new Post(r));
    const { cut, seconds } = last && scene.start > 0 ? cutFor(last.style, scene.style, (s.edit.seed % 7) + n, s.steady) : { cut: "none" as const, seconds: 0 };
    const p = seconds ? prog(at, scene.start - EARLY, seconds) : 1;
    // The scene being left is held at its last moment, with its words still up.
    if (p < 1) post.scene(0, () => paint(last!, Math.min(at, scene.start - 0.02)));
    post.scene(1, () => paint(scene, at));
    const accent = lch(0.86, 0.13, pal.h2);
    const paper = scene.style === "comic" || scene.style === "cutout" || scene.style === "doodle" || scene.style === "pixel";
    const look = develop(this.grade, tint(recast(pal, scene.role ?? 0), scene, at, s.steady), paper);
    const sunny = !pal.mono && scene.style === "story" && BRIGHT.has(scene.shots[0]?.tableau?.place ?? "night");
    post.present({ cut, p, seed: scene.seed, t: at, edge: accent, bloom: GLOW[scene.style] * (scene.style === "story" && BRIGHT.has(scene.shots[0]?.tableau?.place ?? "night") ? 0.22 : 1), hit: s.steady ? 0 : hitAt(scene, at) * Math.min(1.5, base), look: sunny ? { ...look, tone: look.tone * 0.5, sat: Math.max(look.sat, 0.95) } : look });
    this.warm(r, s.edit, at);
  }

  /** Prepares letters for the next few seconds a little at a time, so a new word never causes a stutter. */
  private warm(r: Renderer, edit: Edit, t: number) {
    const stop = performance.now() + 3;
    for (const scene of edit.scenes) {
      if (scene.end < t || scene.start > t + 5) continue;
      for (const shot of scene.shots) {
        if (shot.end < t || shot.start > t + 5) continue;
        for (const _ of STYLES[scene.style].warm(r, shot, edit)) if (performance.now() > stop) return;
      }
    }
  }

  get error() {
    return this.r?.gl.getError() ?? 0;
  }

  dispose() {
    if (this.dead) return;
    this.dead = true;
    cancelAnimationFrame(this.raf);
    clearInterval(this.poll);
    this.watch.disconnect();
    this.r?.dispose();
    this.r = null;
    this.post = null;
    this.canvas.remove();
  }
}
