// node dev/props.mjs out.jpg [filter] -> contact sheet of story mode's props.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
const { chromium } = createRequire("/")("playwright");
const P = [-1.2, -0.15, 2.4, 1.65];
const people = (m, place, ground, foot = -0.75, scale = 1.2) => ["people", place, m, foot, scale, P, ground];
const ALL = [
  people(0, "night", 0), people(1, "desert", 5), people(2, "field", 0), people(3, "night", 0), people(4, "snow", 3), people(5, "stage", 6), people(6, "sky", -1, -0.5), people(7, "stage", 6),
  people(8, "heaven", 4), people(9, "sea", 1), people(10, "room", -1, -0.8), people(11, "storm", 0), people(12, "forest", -1), people(13, "field", 0), people(14, "heaven", 4), people(15, "underwater", -1, -0.5),
  people(16, "palace", 7), people(17, "field", 0), people(18, "mountains", 1), people(19, "club", 6, -0.75), people(20, "street", -1, -0.8), people(21, "beach", -1, -0.8), people(22, "street", -1, -0.8), people(23, "field", -1, -0.7), people(24, "train", -1, -0.85),
  ["bike", "road", 0, -0.8, 1.05, [-1.1, -0.2, 3, 1.4], -1], ["kites", "sky", 0, 0, 1, null, -1], ["candles", "palace", 0, -0.8, 1.2, [-1.6, -0.4, 3.2, 1.2], 7],
  ["car", "road", 0, -0.75, 0.75, [-1.2, -0.25, 2.4, 1.2], -1], ["car", "city", 1, -0.82, 0.7, [-1.6, -0.2, 4, 1.1], -1], ["train", "field", 0, -0.35, 1.2, [-2.4, -0.2, 4.8, 0.6], -1], ["plane", "sky", 0, 0.4, 0.9, [-3, -0.4, 3.6, 0.8], -1], ["rocket", "space", 0, 0.1, 1, [-0.7, -1.4, 1.4, 2.1], -1], ["birds", "sea", 0, 0, 1, null, -1], ["boat", "sea", 0, -0.35, 0.9, [-0.8, -0.7, 1.6, 1.9], -1], ["house", "snow", 0, -0.62, 0.9, [-0.8, -0.05, 1.8, 1.7], 3],
  ["door", "night", 0, -0.7, 1, [-1.6, -0.8, 3.2, 2.3], 0], ["lanterns", "night", 0, 0, 1, null, -1], ["balloons", "sky", 0, 0, 1, null, -1], ["fireworks", "city", 0, 0, 1, null, -1], ["fall", "city", 0, 0, 1, null, -1], ["fall", "heaven", 1, 0, 1, null, -1], ["fall", "forest", 2, 0, 1, null, -1], ["fall", "sky", 3, 0, 1, null, -1], ["fall", "stage", 4, 0, 1, null, -1],
  ["flowers", "field", 0, 0, 1, null, -1], ["butterflies", "field", 0, 0, 1, null, -1], ["fish", "underwater", 0, 0, 1, null, -1], ["tree", "desert", 0, -0.7, 1.15, [-0.9, -0.1, 1.8, 1.6], 5], ["disco", "stage", 0, 0, 1, null, -1], ["clock", "night", 0, 0.25, 1, [-1.4, -1.2, 2.8, 2.4], -1], ["phone", "room", 0, 0, 1, [-1.2, -1, 2.4, 2], -1], ["eye", "sky", 0, 0.1, 1.2, [-1.3, -0.8, 2.6, 1.6], -1],
  ["smoke", "city", 0, 0, 1, null, -1], ["campfire", "forest", 0, -0.75, 1, [-1.4, -0.5, 2.8, 2], 0], ["bolt", "storm", 0, 0, 1, null, -1], ["crack", "room", 0, 0, 1, null, -1], ["meteors", "night", 0, 0, 1, null, -1],
];
const [out, filter, t = "7.3", age] = process.argv.slice(2);
const list = ALL.filter((x) => !filter || filter === "all" || filter.split(",").some((f) => f === x[0] || f === `${x[0]}${x[2]}`));
const code = (await build({ absWorkingDir: new URL("..", import.meta.url).pathname, entryPoints: ["dev/props.ts"], bundle: true, write: false, format: "iife", loader: { ".woff2": "binary" } })).outputFiles[0].text;
const b = await chromium.launch();
const dir = mkdtempSync(join(tmpdir(), "props-"));
const jobs = list.map((x, i) => [x, i]);
await Promise.all([0, 1, 2, 3].map(async () => {
  const p = await b.newPage();
  p.on("console", (m) => m.type() !== "log" && !/ReadPixels/.test(m.text()) && console.log(m.text().slice(0, 300)));
  await p.addScriptTag({ content: code });
  while (jobs.length) {
    const [[id, place, mode, foot, scale, box, ground], i] = jobs.shift();
    try {
      const [jpg, err] = await p.evaluate((a) => window.prop(...a), [id, place, mode, foot, scale, box, 480, 290, Number(t), age ? Number(age) : id === "bolt" ? 0.1 : id === "crack" ? 0.6 : 3.1, ground]);
      if (err) console.log(id, "GL error", err);
      writeFileSync(join(dir, `${String(i).padStart(3, "0")}.jpg`), Buffer.from(jpg.split(",")[1], "base64"));
    } catch (e) { console.log(id, String(e.message).slice(0, 700)); }
  }
}));
await b.close();
const cols = Math.min(Number(process.env.COLS ?? 6), list.length);
execFileSync("ffmpeg", ["-v", "error", "-y", "-i", join(dir, "%03d.jpg"), "-vf", `tile=${cols}x${Math.ceil(list.length / cols)}:padding=4:color=white`, "-frames:v", "1", "-q:v", "3", out]);
rmSync(dir, { recursive: true });
