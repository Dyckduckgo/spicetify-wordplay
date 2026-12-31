// node dev/places.mjs out.jpg [t] [hue1] [hue2] [names] -> contact sheet of story mode's places.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
const { chromium } = createRequire("/")("playwright");
const [out, t = "7", h1 = "300", h2 = "40", names] = process.argv.slice(2);
const all = names?.split(",") ?? ["night", "sea", "road", "city", "field", "forest", "sky", "space", "fire", "storm", "snow", "room", "stage", "heaven", "underwater", "desert", "palace", "river", "mountains", "street", "beach", "cathedral", "club", "train"];
const code = (await build({ absWorkingDir: new URL("..", import.meta.url).pathname, entryPoints: ["dev/places.ts"], bundle: true, write: false, format: "iife", loader: { ".woff2": "binary" } })).outputFiles[0].text;
const b = await chromium.launch();
const dir = mkdtempSync(join(tmpdir(), "places-"));
const chunks = [0, 1, 2, 3].map((k) => all.map((n, i) => [n, i]).filter((_, i) => i % 4 === k)).filter((x) => x.length);
await Promise.all(chunks.map(async (list) => {
  const p = await b.newPage();
  p.on("pageerror", (e) => console.log("pageerror", e.message.slice(0, 1500)));
  await p.addScriptTag({ content: code });
  for (const [n, i] of list) {
    try {
      const [[jpg, err]] = await p.evaluate((a) => window.place(...a), [[n], 640, 380, Number(t), Number(h1), Number(h2)]);
      if (err) console.log(n, "GL error", err);
      writeFileSync(join(dir, `${String(i).padStart(3, "0")}.jpg`), Buffer.from(jpg.split(",")[1], "base64"));
    } catch (e) { console.log(n, String(e.message).slice(0, 900)); }
  }
}));
await b.close();
execFileSync("ffmpeg", ["-v", "error", "-y", "-i", join(dir, "%03d.jpg"), "-vf", `tile=${Math.min(4, all.length)}x${Math.ceil(all.length / 4)}:padding=5:color=white`, "-frames:v", "1", "-q:v", "3", out]);
rmSync(dir, { recursive: true });
