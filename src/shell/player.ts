import { type Palette, fallbackPalette, paletteFromPixels, steer } from "../engine/color.ts";
import { LYRIC_STYLES, direct } from "../engine/director.ts";
import { hash } from "../engine/math.ts";
import { COLORS, type Plan } from "../engine/plan.ts";
import { type Clock, Stage } from "../engine/stage.ts";
import type { Analysis, Edit, Intensity, Lyrics, StyleId, Track } from "../engine/types.ts";
import { buildAnalysis } from "../engine/analysis.ts";
import { STYLES } from "../styles/index.ts";
import { Director, DirectorError, MODELS, type Quality, askClaude, notes } from "./ai.ts";
import css from "./player.css";
import { INTENSITIES, type Lock, Settings } from "./settings.ts";
import { findAnalysis, findGenres, findLyrics, loadCover, pixels } from "./sources.ts";
import { S, currentTrack, nextTrack, sleep, store } from "./spotify.ts";

interface Song {
  lyrics: Lyrics | null;
  analysis: Analysis;
  genres: string[];
}

const svg = (d: string) => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON = {
  full: svg("M1.5 1h5v1.5H3v3.4H1.5zM9.500 1h5v4.900H13V2.500H9.500zM1.500 10.100H3v3.400h3.500V15h-5zM13 10.100h1.500V15h-5v-1.500H13z"),
  remix: svg("M8 1.500a6.500 6.500 0 0 1 5 2.350V1.500h1.500v5h-5V5h2.500A5 5 0 0 0 3.100 7H1.600A6.500 6.500 0 0 1 8 1.500zM1.500 9.500h5V11H4a5 5 0 0 0 8.900-2h1.500A6.500 6.500 0 0 1 3 12.150v2.350H1.500z"),
  close: svg("M3.300 2.200 8 6.900l4.700-4.700 1.100 1.100L9.100 8l4.700 4.700-1.100 1.100L8 9.100l-4.700 4.700-1.100-1.100L6.900 8 2.200 3.300z"),
  prev: svg("M3.300 1a.7.7 0 0 1 .7.700v5.150l9.950-5.744a.7.7 0 0 1 1.050.606v12.575a.7.7 0 0 1-1.050.607L4 9.149V14.300a.7.7 0 0 1-1.400 0V1.700a.7.7 0 0 1 .7-.700z"),
  next: svg("M12.700 1a.7.7 0 0 0-.7.700v5.150L2.050 1.107A.7.7 0 0 0 1 1.712v12.575a.7.7 0 0 0 1.050.607L12 9.149V14.300a.7.7 0 0 0 1.400 0V1.700a.7.7 0 0 0-.7-.700z"),
  play: svg("M3 1.713a.7.7 0 0 1 1.050-.607l10.890 6.288a.7.7 0 0 1 0 1.212L4.050 14.894A.7.7 0 0 1 3 14.288z"),
  pause: svg("M2.700 1a.7.7 0 0 0-.7.700v12.600a.7.7 0 0 0 .7.700h2.600a.7.7 0 0 0 .7-.700V1.700a.7.7 0 0 0-.7-.700zm8 0a.7.7 0 0 0-.7.700v12.600a.7.7 0 0 0 .7.700h2.600a.7.7 0 0 0 .7-.700V1.700a.7.7 0 0 0-.7-.700z"),
};

const songs = new Map<string, Promise<Song>>();
/** Fetches everything about a song once. Failed parts come back empty instead of failing the song. */
function study(t: Track): Promise<Song> {
  let p = songs.get(t.uri);
  if (!p) {
    p = (async () => {
      const [{ lyrics, retry }, genres] = await Promise.all([findLyrics(t), findGenres(t)]);
      if (retry) songs.delete(t.uri);
      return { lyrics, genres, analysis: await findAnalysis(t, lyrics) };
    })();
    songs.set(t.uri, p);
    p.catch(() => songs.delete(t.uri));
    if (songs.size > 24) songs.delete(songs.keys().next().value!);
  }
  return p;
}

/** Skipping through songs should cost nothing, so a song must play this long before Claude is asked. */
const SETTLE_MS = 5000;
/** Plan the next song this close to the end of the current one. */
const AHEAD_S = 40;

const host = () => document.querySelector<HTMLElement>(".Root__main-view") ?? document.querySelector<HTMLElement>("#main-view");

export class Player {
  private root: HTMLElement | null = null;
  private stage: Stage | null = null;
  private track: Track | null = null;
  private song: Song | null = null;
  private palette: Palette | null = null;
  private readonly set = new Settings();
  private readonly ai = new Director();
  private plan: Plan | null = null;
  private readonly asking = new Map<string, AbortController>();
  /** Set when asking again cannot help until the key, quality or account changes. */
  private aiStopped = false;
  private aiNote = "";
  private startedAt = 0;
  /** Main styles of the last few songs, newest first. */
  private recent: { uri: string; style: StyleId }[] = [];
  private timers: number[] = [];
  private idle = 0;
  private noteTimer = 0;
  private undo: (() => void)[] = [];
  private failed = false;
  /** False from an automatic start until the person first clicks or types. */
  private touched = true;
  onToggle: (on: boolean) => void = () => {};

  get on() {
    return !!this.root;
  }
  toggle() {
    if (this.on) this.close();
    else this.open();
  }

  /** `settling` is set when reopening at startup, while Spotify is still moving between its own pages. */
  open(settling = false) {
    if (this.root) return;
    this.touched = !settling;
    this.failed = false;
    const root = document.createElement("section");
    root.className = "wp";
    root.tabIndex = -1;
    root.setAttribute("aria-label", "Wordplay lyric animation");
    root.innerHTML = `
      <div class="wp-bar">
        <button class="wp-btn" data-do="menu" aria-haspopup="dialog" aria-expanded="false"><span class="wp-name">Auto</span></button>
        <button class="wp-btn" data-do="remix" aria-label="Remix this song" title="Remix this song">${ICON.remix}</button>
        <button class="wp-btn" data-do="full" aria-label="Full screen" title="Full screen">${ICON.full}</button>
        <button class="wp-btn" data-do="close" aria-label="Turn off Wordplay" title="Turn off">${ICON.close}</button>
        <div class="wp-menu" role="dialog" aria-label="Wordplay settings">
          <h3 id="wp-s">Style</h3>
          <div class="wp-grid" role="group" aria-labelledby="wp-s">${(["auto", ...LYRIC_STYLES] as Lock[])
            .map((id) => `<button data-style="${id}">${id === "auto" ? "Auto (fits the song)" : STYLES[id].name}</button>`)
            .join("")}</div>
          <div class="wp-row wp-ver"><span></span><button data-do="original">Back to original</button></div>
          <button class="wp-switch" role="switch" data-ai="on"><span>AI director</span><i></i></button>
          <div class="wp-ai">
            <p class="wp-hint">Claude reads each song's lyrics once and plans its edit. Finished plans are saved, so a song is only paid for once.</p>
            <form class="wp-setup">
              <p class="wp-hint">You need your own Claude API key from <a href="https://platform.claude.com" target="_blank" rel="noopener">platform.claude.com</a>. It is billed to you, separately from any Claude subscription. The key is stored in Spotify on this computer, where your other Spicetify extensions could read it, so make one just for this with a low spending limit.</p>
              <input type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-…" aria-label="Claude API key">
              <button type="submit">Save key</button>
              <p class="wp-hint wp-keymsg" role="alert"></p>
            </form>
            <div class="wp-ready">
              <div class="wp-seg" role="group" aria-label="Quality">${(Object.keys(MODELS) as Quality[]).map((q) => `<button data-quality="${q}">${MODELS[q].name}</button>`).join("")}</div>
              <p class="wp-hint wp-cost"></p>
              <p class="wp-idea" role="status"></p>
              <div class="wp-row"><button data-ai="again">Plan this song again</button><button data-ai="copy">Copy notes</button></div>
              <div class="wp-seg wp-limit" role="group" aria-label="Monthly limit"><button data-limit="-1" aria-label="Lower the monthly limit">Less</button><output></output><button data-limit="1" aria-label="Raise the monthly limit">More</button></div>
              <p class="wp-hint wp-spent"></p>
              <button class="wp-plain" data-ai="forget">Remove key</button>
            </div>
          </div>
          <h3 id="wp-i">Intensity</h3>
          <div class="wp-seg" role="group" aria-labelledby="wp-i">${INTENSITIES.map((id) => `<button data-intensity="${id}">${id[0]!.toUpperCase()}${id.slice(1)}</button>`).join("")}</div>
          <h3 id="wp-t">Lyrics timing</h3>
          <div class="wp-seg wp-time" role="group" aria-labelledby="wp-t"><button data-nudge="-1">Earlier</button><output></output><button data-nudge="1">Later</button></div>
          <div class="wp-row wp-late"><button data-do="share">Use for all songs</button><button data-do="unshift">Reset</button></div>
          <button class="wp-switch" role="switch" data-do="steady"><span>Reduce flashing</span><i></i></button>
          <p class="wp-info"></p>
          <a class="wp-help" href="https://github.com/Dyckduckgo/spicetify-wordplay" target="_blank" rel="noopener">Help, ideas and source code</a>
        </div>
      </div>
      <div class="wp-note" role="status"></div>
      <div class="wp-deck">
        <div class="wp-song"><b></b><span></span></div>
        <button class="wp-btn" data-do="prev" aria-label="Previous">${ICON.prev}</button>
        <button class="wp-btn" data-do="play" aria-label="Play or pause"></button>
        <button class="wp-btn" data-do="next" aria-label="Next">${ICON.next}</button>
        <div class="wp-line"><i></i></div>
      </div>`;
    if (!document.getElementById("wordplay-css")) {
      const style = document.createElement("style");
      style.id = "wordplay-css";
      style.textContent = css;
      document.head.append(style);
    }
    this.root = root;
    this.attach();
    this.wire(root);
    this.startStage();
    store.set("on", "1");
    this.onToggle(true);
    void this.change();
  }

  close() {
    const root = this.root;
    if (!root) return;
    if (document.fullscreenElement === root) void document.exitFullscreen().catch(() => {});
    this.root = null;
    this.stage?.dispose();
    this.stage = null;
    for (const f of this.undo.splice(0)) f();
    for (const t of this.timers.splice(0)) clearInterval(t);
    clearTimeout(this.idle);
    clearTimeout(this.noteTimer);
    root.remove();
    this.track = this.song = null;
    store.set("on", "0");
    this.onToggle(false);
  }

  /** Puts the player over Spotify's middle area, and puts it back if Spotify rebuilds that area. */
  private attach() {
    const root = this.root!;
    if (root.isConnected) return;
    const h = host();
    root.classList.toggle("wp-loose", !h);
    if (h && getComputedStyle(h).position === "static") {
      h.style.position = "relative";
      this.undo.push(() => h.style.removeProperty("position"));
    }
    (h ?? document.body).append(root);
    this.stage?.wake();
  }

  private startStage() {
    const player = S().Player;
    const clock: Clock = { now: () => (Number(player.getProgress()) || 0) / 1000, playing: () => !!player.isPlaying() };
    const stage = new Stage(this.root!, clock);
    stage.onError = (e) => {
      console.error("[wordplay]", e);
      this.stage = null;
      this.failed = true;
      this.note("The animation could not start. Check that hardware acceleration is on in Spotify's settings, then restart Spotify.", 0);
    };
    this.stage = stage;
  }

  private wire(root: HTMLElement) {
    const player = S().Player;
    const listen = (name: string, fn: (e?: any) => void) => {
      player.addEventListener(name, fn);
      this.undo.push(() => player.removeEventListener(name, fn));
    };
    listen("songchange", () => void this.change());
    listen("onplaypause", () => {
      this.stage?.wake();
      this.deck();
    });
    const touch = () => (this.touched = true);
    for (const kind of ["pointerdown", "keydown"] as const) {
      document.addEventListener(kind, touch, { capture: true, once: true });
      this.undo.push(() => document.removeEventListener(kind, touch, { capture: true }));
    }
    // Opening another page in Spotify steps aside, the same way Spotify's own lyrics do.
    const stop = S().Platform?.History?.listen?.(() => this.touched && this.close());
    if (typeof stop === "function") this.undo.push(stop);

    this.timers.push(
      window.setInterval(() => this.attach(), 1000),
      window.setInterval(() => document.fullscreenElement === root && this.deck(), 250),
      window.setInterval(() => this.consider(), 1000),
    );
    const awake = () => {
      root.classList.remove("wp-idle");
      clearTimeout(this.idle);
      this.idle = window.setTimeout(() => !root.querySelector(".wp-menu.open") && root.classList.add("wp-idle"), 2200);
    };
    root.addEventListener("pointermove", awake);
    root.addEventListener("pointerleave", () => !root.querySelector(".wp-menu.open") && root.classList.add("wp-idle"));
    awake();

    const menu = root.querySelector<HTMLElement>(".wp-menu")!;
    const opener = root.querySelector<HTMLElement>("[data-do=menu]")!;
    const setMenu = (open: boolean) => {
      menu.classList.toggle("open", open);
      if (open) root.classList.remove("wp-idle");
      opener.setAttribute("aria-expanded", String(open));
    };
    root.addEventListener("click", (e) => {
      const el = (e.target as Element).closest<HTMLElement>("[data-do],[data-style],[data-intensity],[data-nudge],[data-ai],[data-quality],[data-limit],.wp-line");
      if (!el) return (e.target as Element).closest(".wp-menu") ? undefined : setMenu(false);
      // Choices apply behind the open menu, so different ones can be tried in a row.
      if (el.dataset.style) return this.apply(() => this.set.setStyle(el.dataset.style as Lock));
      if (el.dataset.intensity) return this.apply(() => this.set.setIntensity(el.dataset.intensity as Intensity));
      if (el.dataset.ai) return this.aiAction(el.dataset.ai);
      if (el.dataset.quality) {
        this.ai.setQuality(el.dataset.quality as Quality);
        this.aiStopped = false;
        this.aiNote = "";
        return this.apply(() => this.consider());
      }
      if (el.dataset.limit) return this.apply(() => (this.ai.stepLimit(Number(el.dataset.limit)), this.consider()));
      const id = this.track?.id;
      if (el.dataset.nudge) return id && this.apply(() => this.set.nudge(id, Number(el.dataset.nudge)));
      if (el.classList.contains("wp-line")) {
        const b = el.getBoundingClientRect();
        player.seek(Math.round(((e.clientX - b.left) / b.width) * player.getDuration()));
        return;
      }
      const act = el.dataset.do;
      if (act === "menu") return setMenu(!menu.classList.contains("open"));
      if (act === "steady") return this.apply(() => this.set.setSteady(!this.set.steady));
      if (act === "share") return id && this.apply(() => this.set.shareDelay(id));
      if (act === "unshift") return id && this.apply(() => this.set.resetDelay(id));
      if (act === "original") return id && this.apply(() => this.set.setRemix(id, 0));
      if (act === "remix") return this.remix();
      setMenu(false);
      if (act === "full") this.fullscreen();
      else if (act === "close") this.close();
      else if (act === "prev") player.back();
      else if (act === "next") player.next();
      else if (act === "play") player.togglePlay();
    });
    const form = root.querySelector<HTMLFormElement>(".wp-setup")!;
    // Typing a key must not trigger Spotify's own shortcuts.
    for (const kind of ["keydown", "keyup", "keypress"] as const) form.addEventListener(kind, (e) => (e as KeyboardEvent).key !== "Escape" && e.stopPropagation());
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      this.saveKey(form);
    });
    root.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || !menu.classList.contains("open")) return;
      e.stopPropagation();
      setMenu(false);
      opener.focus();
    });
    root.addEventListener("dblclick", (e) => !(e.target as Element).closest(".wp-bar,.wp-deck") && this.fullscreen());
    const onFull = () => {
      this.deck();
      this.stage?.wake();
    };
    document.addEventListener("fullscreenchange", onFull);
    this.undo.push(() => document.removeEventListener("fullscreenchange", onFull));
    this.labels();
  }

  fullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else this.root?.requestFullscreen().catch(() => this.note("Spotify did not allow full screen."));
  }

  private apply(change: () => void) {
    change();
    this.perform();
  }

  /** A new version of this song's edit. Remembered, so the song keeps it next time. */
  private remix() {
    const t = this.track;
    if (!t) return;
    if (!this.song?.lyrics || this.song.lyrics.sync === "none") return this.note("Remix needs synced lyrics, and this song has none.");
    this.set.setRemix(t.id, this.set.remix(t.id) + 1);
    const edit = this.perform();
    if (!edit) return;
    const looks = [...new Set(edit.scenes.filter((s) => s.kind !== "break").map((s) => STYLES[s.style].name))];
    this.note(`Version ${this.set.remix(t.id) + 1}: ${looks.join(" + ")}`, 2600);
  }

  /** Loads whatever is playing now. Shows the cover right away and swaps in the edit when it is ready. */
  private async change() {
    const t = currentTrack();
    const stage = this.stage;
    if (!stage || !this.root) return;
    if (!t) return this.note("Play a song to start.", 0);
    if (t.uri === this.track?.uri) return;
    this.track = t;
    this.startedAt = performance.now();
    this.plan = null;
    this.aiNote = "";
    this.song = null;
    delete this.root.dataset.sync;
    this.palette = fallbackPalette(hash(t.id));
    this.note("");
    this.deck();
    const still = () => this.track?.uri === t.uri && !!this.root;

    const cover = loadCover(t.cover).then((img) => {
      if (!still()) return;
      this.stage?.setCover(img);
      const px = img && pixels(img);
      if (px) this.palette = paletteFromPixels(px, hash(t.id));
      this.perform();
    });
    try {
      const song = await study(t);
      if (!still()) return;
      this.song = song;
      this.plan = this.ai.on && song.lyrics ? this.ai.saved(t, song.lyrics) : null;
      this.root!.dataset.sync = song.lyrics?.sync ?? "none";
      this.perform();
      if (!song.lyrics || song.lyrics.sync === "none") this.note(song.lyrics?.instrumental ? "Instrumental: following the music." : "No synced lyrics found for this song, so here is the visualizer.");
    } catch (e) {
      console.warn("[wordplay]", e);
      if (still()) this.note("Could not load this song's lyrics.");
    }
    await cover;
    // Get the next song ready so its edit starts on the first beat.
    const next = nextTrack();
    if (still() && next && next.uri !== t.uri) void study(next).catch(() => {});
  }

  private perform(): Edit | undefined {
    const { track, song, palette, set } = this;
    if (!track || !palette) return;
    const duration = track.duration || (S().Player.getDuration?.() ?? 0) / 1000;
    const t = { ...track, duration };
    const edit = direct({
      track: t,
      lyrics: song?.lyrics ?? null,
      analysis: song?.analysis ?? buildAnalysis(null, null, null, duration),
      genres: song?.genres ?? [],
      only: set.style === "auto" ? undefined : set.style,
      avoid: this.recent.filter((r) => r.uri !== track.uri).map((r) => r.style),
      intensity: set.intensity,
      remix: set.remix(track.id),
      plan: this.plan,
    });
    if (edit.main !== "pulse") this.recent = [{ uri: track.uri, style: edit.main }, ...this.recent.filter((r) => r.uri !== track.uri)].slice(0, 4);
    this.stage?.play({ track: t, edit, analysis: song?.analysis ?? buildAnalysis(null, null, null, duration), palette: this.colours(palette), intensity: set.intensity, steady: set.steady, delay: set.delay(track.id) });
    this.directed = !!edit.directed;
    this.labels(edit.main);
    if (song) console.info(`[wordplay] ${edit.why} Lyrics: ${song.lyrics?.source ?? "none"} (${song.lyrics?.sync ?? "none"}). Beats: ${song.analysis.source}, ${Math.round(song.analysis.tempo)} bpm.`);
    return edit;
  }

  /** The cover's colours, unless Claude chose others. */
  private colours(p: Palette): Palette {
    const { color, accent } = this.plan ?? {};
    if (!color && !accent) return p;
    const main = color ? COLORS[color] : p.h1;
    return steer(p, main, 0.9, accent ? COLORS[accent] : color ? main + 150 : p.h2);
  }

  private aiAction(what: string) {
    const { ai, track, song } = this;
    if (what === "on") {
      ai.setOn(!ai.on);
      this.aiStopped = false;
      this.aiNote = "";
      if (!ai.on) for (const a of this.asking.values()) a.abort();
      this.plan = ai.on && track && song?.lyrics ? ai.saved(track, song.lyrics) : null;
      this.apply(() => this.consider());
      if (ai.on && !ai.key) this.root?.querySelector<HTMLInputElement>(".wp-setup input")?.focus();
    } else if (what === "forget") {
      ai.setKey("");
      this.aiStopped = false;
      this.aiNote = "";
      this.labels(this.main);
    } else if (what === "again" && track && song?.lyrics) {
      this.aiStopped = false;
      void this.ask(track, song, true);
    } else if (what === "copy" && track && song?.lyrics && this.plan) {
      const text = notes(track, song.lyrics, this.plan, ai.quality);
      const done = () => this.note("Notes copied.");
      const native = S().Platform?.ClipboardAPI?.copy;
      if (native) Promise.resolve(S().Platform.ClipboardAPI.copy(text)).then(done, () => this.note("Could not copy the notes."));
      else navigator.clipboard.writeText(text).then(done, () => this.note("Could not copy the notes."));
    }
  }

  private saveKey(form: HTMLFormElement) {
    const input = form.querySelector("input")!;
    const say = form.querySelector(".wp-keymsg")!;
    const key = input.value.trim();
    if (key.startsWith("sk-ant-admin")) say.textContent = "That is an admin key. Make a normal API key instead.";
    else if (!/^sk-ant-[\w-]{20,}$/.test(key)) say.textContent = "That does not look like a Claude API key. They start with sk-ant-.";
    else {
      this.ai.setKey(key);
      input.value = "";
      say.textContent = "";
      this.aiStopped = false;
      this.apply(() => this.consider());
    }
  }

  /** Runs every second: decides whether a song is worth asking Claude about right now. */
  private consider() {
    const { ai, track, song } = this;
    if (!ai.on || !ai.key || this.aiStopped || ai.full || !track || !this.root) return;
    if (song?.lyrics && !this.plan && performance.now() - this.startedAt > SETTLE_MS && S().Player.isPlaying()) void this.ask(track, song);
    const p = S().Player;
    const left = (p.getDuration() - p.getProgress()) / 1000;
    const next = nextTrack();
    if (left < AHEAD_S && next && next.uri !== track.uri && songs.has(next.uri)) void study(next).then((s) => this.ask(next, s), () => {});
  }

  private readonly asked = new Set<string>();
  /** Gets a plan for one song. `again` replaces the saved one. */
  private async ask(t: Track, song: Song, again = false) {
    const { ai } = this;
    const { lyrics } = song;
    const now = () => this.track?.uri === t.uri && !!this.root;
    if (!ai.key || !lyrics || lyrics.sync === "none" || this.asking.has(t.uri)) return;
    if (!again && (this.asked.has(t.uri) || ai.saved(t, lyrics))) return;
    if (ai.full) {
      if (now()) this.labels(this.main);
      return;
    }
    // One try per song: a failure is not repeated every second.
    this.asked.add(t.uri);
    const stop = new AbortController();
    this.asking.set(t.uri, stop);
    if (now()) {
      this.aiNote = "Claude is reading the lyrics…";
      this.labels(this.main);
    }
    try {
      const recent = this.recent.filter((r) => r.uri !== t.uri).map((r) => r.style);
      const { plan } = await askClaude({ track: t, lyrics, analysis: song.analysis, genres: song.genres, recent }, ai.key, ai.quality, stop.signal, (usd) => ai.spend(usd));
      ai.save(t, lyrics, plan);
      if (!now() || !ai.on) return;
      // Let the line being sung finish before the look changes.
      await sleep(this.lineLeft(lyrics) * 1000);
      if (!now() || !ai.on) return;
      this.plan = plan;
      this.aiNote = "";
      this.perform();
      this.note(`Claude: ${plan.note}`, 6000);
    } catch (e) {
      if (stop.signal.aborted) {
        this.asked.delete(t.uri);
        return;
      }
      if (e instanceof DirectorError && e.stop) this.aiStopped = true;
      if (now()) {
        this.aiNote = e instanceof Error ? e.message : String(e);
        this.labels(this.main);
      }
    } finally {
      this.asking.delete(t.uri);
      if (now()) this.labels(this.main);
    }
  }
  private lineLeft(lyrics: Lyrics): number {
    const p = S().Player;
    if (!p.isPlaying()) return 0;
    const at = p.getProgress() / 1000 - this.set.delay(this.track?.id ?? "");
    const line = lyrics.lines.find((l) => l.start <= at && at < l.end + 0.2);
    return line ? Math.min(4, line.end + 0.2 - at) : 0;
  }

  private main: StyleId | undefined;
  private directed = false;
  private labels(main?: StyleId) {
    this.main = main;
    const { root, set, song } = this;
    if (!root) return;
    const id = this.track?.id ?? "";
    const auto = set.style === "auto";
    const name = main && main !== "pulse" ? STYLES[main].name : "";
    root.querySelector(".wp-name")!.textContent = auto && this.directed ? "Directed by Claude" : auto ? (name ? `Auto: ${name}` : "Auto") : STYLES[set.style as StyleId].name;
    const press = (sel: string, on: (el: HTMLElement) => boolean) => root.querySelectorAll<HTMLElement>(sel).forEach((el) => el.setAttribute("aria-pressed", String(on(el))));
    press("[data-style]", (el) => el.dataset.style === set.style);
    press("[data-intensity]", (el) => el.dataset.intensity === set.intensity);
    root.querySelector("[data-do=steady]")!.setAttribute("aria-checked", String(set.steady));
    const show = (sel: string, on: boolean) => root.querySelector<HTMLElement>(sel)!.toggleAttribute("hidden", !on);
    const remix = set.remix(id);
    show(".wp-ver", remix > 0);
    root.querySelector(".wp-ver span")!.textContent = `Remix: version ${remix + 1}`;
    const late = set.delay(id);
    root.querySelector(".wp-time output")!.textContent = late ? `${late > 0 ? "+" : "−"}${Math.abs(late).toFixed(1)} s` : "In time";
    show(".wp-late", late !== 0 || set.ownDelay(id));
    show("[data-do=share]", set.ownDelay(id));
    const { ai } = this;
    const lyr = !!song?.lyrics && song.lyrics.sync !== "none";
    root.querySelector("[data-ai=on]")!.setAttribute("aria-checked", String(ai.on));
    show(".wp-ai", ai.on);
    show(".wp-setup", !ai.key);
    show(".wp-ready", !!ai.key);
    press("[data-quality]", (el) => el.dataset.quality === ai.quality);
    const m = MODELS[ai.quality];
    root.querySelector(".wp-cost")!.textContent = `${m.model}, estimated at ${m.guess}.`;
    root.querySelector(".wp-idea")!.textContent =
      this.aiNote || (this.plan ? `“${this.plan.note}”${remix ? " This remix keeps Claude's words and colours but picks its own looks." : ""}` : ai.full ? "Paused: this month's limit is reached." : song && !lyr ? "This song has no synced lyrics to read." : "Claude reads a song once it has played for a few seconds.");
    show(".wp-ready .wp-row", lyr);
    const again = root.querySelector<HTMLButtonElement>("[data-ai=again]")!;
    again.disabled = this.asking.has(this.track?.uri ?? "") || ai.full;
    again.textContent = this.plan ? "Plan this song again" : "Plan this song now";
    show("[data-ai=copy]", !!this.plan);
    root.querySelector(".wp-limit output")!.textContent = `$${ai.limit} a month`;
    const usd = ai.spent;
    root.querySelector(".wp-spent")!.textContent = `Spent this month: ${usd && usd < 0.01 ? "under $0.01" : `$${usd.toFixed(2)}`} on ${ai.songs} ${ai.songs === 1 ? "song" : "songs"}. Counted by Wordplay from Claude's token reports, so your bill is the exact figure.`;
    const words = { word: "word by word", line: "line by line", none: "not synced" };
    const beat = { analysis: "real beats from Spotify", tempo: "tempo from Spotify", guess: "estimated" };
    root.querySelector(".wp-info")!.textContent = song
      ? `Lyrics: ${song.lyrics ? `${song.lyrics.source}, ${song.lyrics.instrumental ? "instrumental" : words[song.lyrics.sync]}` : "none found"}. Beat: ${beat[song.analysis.source]}, ${Math.round(song.analysis.tempo)} bpm.`
      : "";
  }
  private deck() {
    const root = this.root;
    if (!root) return;
    const p = S().Player;
    root.querySelector(".wp-song b")!.textContent = this.track?.title ?? "";
    root.querySelector(".wp-song span")!.textContent = this.track?.artist ?? "";
    const btn = root.querySelector("[data-do=play]")!;
    const want = p.isPlaying() ? "pause" : "play";
    if (btn.getAttribute("data-icon") !== want) {
      btn.setAttribute("data-icon", want);
      btn.innerHTML = ICON[want];
    }
    root.querySelector<HTMLElement>(".wp-line i")!.style.setProperty("--p", `${Math.min(100, (p.getProgress() / (p.getDuration() || 1)) * 100)}%`);
  }
  private note(text: string, ms = 4500) {
    const el = this.root?.querySelector(".wp-note");
    if (!el || (this.failed && ms)) return;
    clearTimeout(this.noteTimer);
    el.classList.toggle("on", !!text);
    if (text) el.textContent = text;
    if (text && ms) this.noteTimer = window.setTimeout(() => el.classList.remove("on"), ms);
  }
}
