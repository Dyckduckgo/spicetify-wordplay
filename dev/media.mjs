// node dev/media.mjs [name ...] -> the moving pictures used by the README and the Marketplace card, drawn by the real plugin.
// The "lyrics" are the pitch, so every picture shows what it says.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
const { chromium } = createRequire("/")("playwright");
const root = new URL("..", import.meta.url).pathname;

/** [style, words, seconds, [place, thing]?] in the order they play. The last part is what story mode paints. */
const HERO = [
  ["story", "Love songs", 1.6, ["night", "couple"]], ["story", "Sad songs", 1.6, ["storm", "under-umbrella"]], ["blocks", "Loud songs", 1.4], ["story", "Road trip songs", 1.8, ["road", "car"]],
  ["stardust", "Big feelings", 1.7], ["comic", "Bold lines", 1.5], ["story", "Party songs", 1.6, ["stage", "dancer"]], ["neon", "City songs", 1.4], ["story", "All inside Spotify", 2, ["sea", "arms-wide"]],
];
const CARD = [["story", "Your lyrics", 1.5, ["night", "couple"]], ["stardust", "come alive", 1.4], ["story", "in every", 1.2, ["road", "car"]], ["comic", "single", 1.1], ["story", "song", 1.3, ["sea", "arms-wide"]]];
const GALLERY = {
  blocks: "Louder than the drums", tower: "Every word adds another floor", tunnel: "Straight past you into the night", doodle: "A star and a heart", cutout: "Sunshine on a Sunday",
  rain: "Come back home", neon: "Meet me downtown", laser: "Hands up tonight", torn: "Never say sorry", petals: "Forever yours", pixel: "One more quiet night", stardust: "Made of stars", comic: "Here comes trouble",
};
const SCENES = [["story", "Meet me under the moon", 2.4, ["night", "couple"]], ["story", "Drive until the sunrise", 2.4, ["road", "car"]], ["story", "I was falling for you", 2.4, ["sky", "person-falling"]], ["story", "Make a wish tonight", 2.4, ["night", "lanterns"]]];
const JOBS = {
  hero: { script: HERO, w: 840, h: 420, fps: 18, q: 50, first: 1 },
  card: { script: CARD, w: 400, h: 400, fps: 18, q: 62, first: 0.8 },
  reel: { script: [...HERO, ["cutout", "Wordplay", 1.6], ["blocks", "Free on Spicetify", 2.2]], w: 720, h: 1280, fps: 30, video: true },
  ...Object.fromEntries(Object.entries(GALLERY).map(([style, words]) => [style, { script: [[style, words, 3.3]], w: 400, h: 250, fps: 15, q: 55, first: 1.75 }])),
  scenes: { script: SCENES, w: 840, h: 380, fps: 16, q: 55, first: 1.5 },
  story: { script: [["story", "Alone by the ocean", 3.3, ["sea", "person-alone"]]], w: 400, h: 250, fps: 15, q: 55, first: 1.75 },
  pulse: { script: [["pulse", "Wordplay", 3.87]], w: 400, h: 250, fps: 15, q: 55, first: 1.5 },
};
const wanted = process.argv.slice(2);
const names = wanted.length ? wanted : Object.keys(JOBS);

const srv = createServer(async (q, r) => {
  try { const p = new URL(q.url, "http://x").pathname; r.setHeader("content-type", p.endsWith("html") ? "text/html" : "text/javascript"); r.end(await readFile(join(root, p))); } catch { r.statusCode = 404; r.end(); }
}).listen(0);
const code = (await build({ absWorkingDir: root, entryPoints: ["dev/bench.ts"], bundle: true, write: false, format: "iife", loader: { ".woff2": "binary", ".css": "text" }, define: { __VERSION__: '"media"' } })).outputFiles[0].text;
const browser = await chromium.launch();
const dir = mkdtempSync(join(tmpdir(), "media-"));
/** Work is cut into short stretches so that several browsers can share one long picture. */
const chunks = [];
for (const name of names) {
  const job = JOBS[name];
  const total = Math.round(job.script.reduce((a, s) => a + s[2], 0) * job.fps);
  for (let a = 0; a < total; a += 30) chunks.push([name, a, Math.min(total, a + 30)]);
}
await Promise.all([0, 1, 2, 3].map(async () => {
  const page = await browser.newPage({ viewport: { width: 1000, height: 1300 } });
  page.on("pageerror", (e) => console.log("pageerror:", e.message));
  await page.goto(`http://localhost:${srv.address().port}/dev/index.html?fresh&paused`);
  // Film grain looks good on screen but triples the size of a picture.
  await page.evaluate(() => {
    const p = WebGL2RenderingContext.prototype;
    const set = p.shaderSource;
    p.shaderSource = function (s, src) { set.call(this, s, src.replace("return c + (h21(gl_FragCoord.xy + fract(t) * 91.7) - .5) * k;", "return c;")); };
  });
  await page.addScriptTag({ content: code });
  let open = "";
  while (chunks.length) {
    const [name, a, b] = chunks.shift();
    const job = JOBS[name];
    if (open !== name) {
      open = name;
      await page.evaluate(async ([script, w, h]) => {
        window.b?.done();
        let at = 0.12;
        const lines = script.map(([, text, secs]) => {
          const ws = text.split(" ");
          const step = Math.min(0.42, (secs * (script.length > 1 ? 0.62 : 0.42)) / ws.length);
          const line = { text, start_ms: Math.round(at * 1000), words: ws.map((x, i) => ({ text: x + (i < ws.length - 1 ? " " : ""), start_ms: Math.round((at + i * step) * 1000), end_ms: Math.round((at + (i + 1) * step) * 1000) })) };
          at += secs;
          return line;
        });
        fake.songs.pitch = { title: "Wordplay", artist: "your song", bpm: 124, cover: fake.songs.comet.cover, features: {}, genres: [], lines };
        const plan = { note: "", color: "cover", accent: "cover", sections: script.map(([style], i) => ({ first_line: i + 1, style: style === "pulse" ? "blocks" : style, energy: 4, is_hook: i % 2 === 1 && script.some(([s]) => s !== script[0][0]) })), scenes: script.flatMap(([, , , at], i) => (at ? [{ first_line: i + 1, place: at[0], show: at[1], lost: false }] : [])), moments: [] };
        window.b = await window.bench("pitch", undefined, w, h, { plan });
        if (script[0][0] === "pulse") window.b.edit.scenes.splice(0, 99, { style: "pulse", start: -3, end: 95, shots: [], kind: "break", seed: 5 });
      }, [job.script, job.w, job.h]);
    }
    const shots = await page.evaluate(([from, n, f]) => Array.from({ length: n }, (_, j) => window.b.jpeg(0.06 + (from + j) / f)), [a, b - a, job.fps]);
    // Loops open on a finished phrase, because the first frame is all some people see.
    const total = Math.round(job.script.reduce((x, s) => x + s[2], 0) * job.fps);
    const shift = Math.round((job.first ?? 0) * job.fps);
    shots.forEach((s, j) => writeFileSync(join(dir, `${name}-${String((a + j - shift + total) % total).padStart(4, "0")}.jpg`), Buffer.from(s.split(",")[1], "base64")));
  }
  await page.close();
}));
await browser.close();
srv.close();
for (const name of names) {
  const { fps, q, video } = JOBS[name];
  const out = join(root, video ? `${name}.mp4` : `media/${name}.webp`);
  const input = ["-v", "error", "-y", "-framerate", String(fps), "-i", join(dir, `${name}-%04d.jpg`)];
  execFileSync("ffmpeg", video ? [...input, "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out] : [...input, "-c:v", "libwebp_anim", "-loop", "0", "-quality", String(q), "-compression_level", "4", out]);
  console.log(name, `${(statSync(out).size / 1024).toFixed(0)} KB`);
}
rmSync(dir, { recursive: true });
