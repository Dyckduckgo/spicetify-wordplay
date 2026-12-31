// Draws exact frames without Spotify or a clock. Used by the tests and to make preview clips.
import { buildAnalysis } from "../src/engine/analysis.ts";
import { paletteFromPixels } from "../src/engine/color.ts";
import { direct } from "../src/engine/director.ts";
import { loadFonts } from "../src/engine/fonts.ts";
import { buildLyrics, parseLyricsfile } from "../src/engine/lyrics.ts";
import { hash } from "../src/engine/math.ts";
import { readPlan } from "../src/engine/plan.ts";
import { PLACES, THINGS, fits } from "../src/engine/reader.ts";
import { Stage } from "../src/engine/stage.ts";
import { loadCover, pixels } from "../src/shell/sources.ts";

(window as any).things = THINGS.map((x) => [x, PLACES.filter((p) => fits(x, p))]);
(window as any).bench = async (key: string, only: any, w: number, h: number, o: any = {}) => {
  const s = (window as any).fake.songs[key];
  await loadFonts();
  const box = document.createElement("div");
  box.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px;z-index:99;background:#000`;
  document.body.append(box);
  const track = { uri: `x:${key}`, id: key, title: s.title, artist: s.artist, album: "", duration: 95, cover: s.cover };
  const { lines } = parseLyricsfile({ version: "1.0", lines: s.lines });
  const lyrics = buildLyrics(lines, "bench", 95);
  const b = 60 / s.bpm;
  const n = Math.floor(95 / b);
  const full = {
    track: { tempo: s.bpm },
    beats: Array.from({ length: n }, (_, i) => ({ start: i * b })),
    bars: Array.from({ length: n / 4 }, (_, i) => ({ start: i * b * 4 })),
    segments: Array.from({ length: n * 4 }, (_, i) => ({ start: (i * b) / 4, loudness_max: i % 4 === 0 ? -4 : i % 2 ? -22 : -13, loudness_max_time: 0.02 })),
  };
  const analysis = buildAnalysis(full, s.features, lyrics, 95);
  const img = await loadCover(s.cover);
  const palette = paletteFromPixels(pixels(img!)!, hash(key));
  const edit = direct({ track, lyrics, analysis, genres: s.genres, only, intensity: o.intensity, remix: o.remix, plan: o.plan ? readPlan(o.plan, lyrics.lines.length) : null });
  const stage = new Stage(box, { now: () => 0, playing: () => false });
  stage.setCover(img);
  if (s.photo) stage.setPhoto(await loadCover(s.photo));
  stage.play({ track, edit, analysis, palette, intensity: o.intensity ?? "normal", steady: !!o.steady, delay: o.delay ?? 0, grade: o.grade });
  return {
    edit,
    draw: (t: number) => stage.draw(t),
    error: () => stage.error,
    frame: (t: number) => (stage.draw(t), stage.canvas),
    jpeg: (t: number) => (stage.draw(t), stage.canvas.toDataURL("image/jpeg", 0.93)),
    done: () => (stage.dispose(), box.remove()),
  };
};
