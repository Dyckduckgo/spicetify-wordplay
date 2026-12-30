// node dev/clip.mjs out.mp4 -> silent preview clip. Each part is "song,style,from,seconds[,json options]".
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
const { chromium } = createRequire("/")("playwright");
const root = new URL("..", import.meta.url).pathname;
const [out, ...args] = process.argv.slice(2);
const parts = (args.length ? args : ["comet,torn,15.2,4", "tide,rain,6.3,4", "comet,laser,15.2,4", "comet,neon,9.4,4", "lemon,pixel,4.2,4", "lemon,petals,9.4,4"]).map((p) => p.match(/^([^,]*),([^,]*),([^,]*),([^,]*)(?:,(.*))?$/).slice(1));
const FPS = 30;
const srv = createServer(async (q, r) => {
  try {
    const p = new URL(q.url, "http://x").pathname;
    r.setHeader("content-type", p.endsWith("html") ? "text/html" : "text/javascript");
    r.end(await readFile(join(root, p)));
  } catch {
    r.statusCode = 404;
    r.end();
  }
}).listen(0);
const code = (await build({ absWorkingDir: root, entryPoints: ["dev/bench.ts"], bundle: true, write: false, format: "iife", loader: { ".woff2": "binary", ".css": "text" }, define: { __VERSION__: '"clip"' } })).outputFiles[0].text;
const browser = await chromium.launch();
const dir = mkdtempSync(join(tmpdir(), "clip-"));
const jobs = parts.map((p, i) => async () => {
  const [song, style, from, secs, options] = p;
  const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
  await page.goto(`http://localhost:${srv.address().port}/dev/index.html?fresh&paused&song=${song}`);
  await page.addScriptTag({ content: code });
  await page.evaluate(async ([k, s, o]) => {
    window.b = await window.bench(k, s === "pulse" || s === "auto" ? undefined : s, 960, 540, o);
    if (s === "pulse") window.b.edit.scenes.splice(0, 99, { style: "pulse", start: 0, end: 95, shots: [], kind: "break", seed: 5 });
  }, [song, style, options ? JSON.parse(options) : {}]);
  const n = Math.round(secs * FPS);
  for (let a = 0; a < n; a += 15) {
    const batch = await page.evaluate(([t0, k, f]) => Array.from({ length: k }, (_, j) => window.b.jpeg(t0 + j / f)), [Number(from) + a / FPS, Math.min(15, n - a), FPS]);
    batch.forEach((b, j) => writeFileSync(join(dir, `${i}-${String(a + j).padStart(4, "0")}.jpg`), Buffer.from(b.split(",")[1], "base64")));
  }
  await page.close();
});
await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) await jobs.shift()(); }));
await browser.close();
srv.close();
const inputs = parts.flatMap((_, i) => ["-framerate", String(FPS), "-i", join(dir, `${i}-%04d.jpg`)]);
execFileSync("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", `${parts.map((_, i) => `[${i}:v]`).join("")}concat=n=${parts.length}:v=1,format=yuv420p`, "-c:v", "libx264", "-crf", "27", "-preset", "fast", "-movflags", "+faststart", out]);
rmSync(dir, { recursive: true });
