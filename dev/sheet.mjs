// node dev/sheet.mjs out.jpg WxH "song,style,t[,json options]" ... -> contact sheet of exact frames, drawn side by side.
// t is in seconds, or "@2+0.1" for a tenth of a second into the third scene.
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
const [out, dims, ...shots] = process.argv.slice(2);
const [w, h] = dims.split("x").map(Number);
const srv = createServer(async (q, r) => {
  try { const p = new URL(q.url, "http://x").pathname; r.setHeader("content-type", p.endsWith("html") ? "text/html" : "text/javascript"); r.end(await readFile(join(root, p))); } catch { r.statusCode = 404; r.end(); }
}).listen(0);
const code = (await build({ absWorkingDir: root, entryPoints: ["dev/bench.ts"], bundle: true, write: false, format: "iife", loader: { ".woff2": "binary", ".css": "text" }, define: { __VERSION__: '"sheet"' } })).outputFiles[0].text;
const browser = await chromium.launch();
const dir = mkdtempSync(join(tmpdir(), "sheet-"));
const jobs = shots.map((s, i) => [i, s.match(/^([^,]*),([^,]*),([^,]*)(?:,(.*))?$/).slice(1)]);
await Promise.all([0, 1, 2].map(async () => {
  const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
  page.on("pageerror", (e) => console.log("pageerror:", e.message));
  page.on("console", (m) => (m.type() === "error" || /\[wordplay\]/.test(m.text())) && !/404/.test(m.text()) && console.log("console:", m.text().slice(0, 600)));
  await page.goto(`http://localhost:${srv.address().port}/dev/index.html?fresh&paused`);
  // SONGS=file.json adds songs of your own: { key: { title, artist, bpm, cover, features, genres, lines } }.
  if (process.env.SONGS) await page.evaluate((x) => { for (const [k, s] of Object.entries(x)) {
    // `art` is a list of colours, painted as a simple cover: a wash, a big shape and a few small ones.
    let { cover } = fake.songs[s.cover] ?? {};
    if (s.art) {
      const c = document.createElement("canvas"); c.width = c.height = 320; const x = c.getContext("2d");
      const g = x.createLinearGradient(0, 0, 90, 320); g.addColorStop(0, s.art[0]); g.addColorStop(1, s.art[1]); x.fillStyle = g; x.fillRect(0, 0, 320, 320);
      x.fillStyle = s.art[2]; x.beginPath(); x.arc(200, 150, 78, 0, 7); x.fill(); x.fillStyle = s.art[3] ?? s.art[2]; x.fillRect(20, 230, 190, 34); x.fillRect(40, 60, 46, 46);
      cover = c.toDataURL("image/jpeg", 0.92);
    }
    fake.songs[k] = { ...s, cover, photo: fake.songs.comet.photo };
  }; }, JSON.parse(await readFile(process.env.SONGS, "utf8")));
  await page.addScriptTag({ content: code });
  while (jobs.length) {
    const [i, [song, style, t, o]] = jobs.shift();
    try {
      const [jpg, err] = await page.evaluate(async ([k, s, W, H, T, O]) => {
        const b = await window.bench(k, s === "auto" ? undefined : s, W, H, O);
        if (typeof T === "string") {
          const [n, d] = T.slice(1).split("+").map(Number);
          T = (b.edit.scenes[n]?.start ?? 0) + (d || 0);
        }
        // Letters are prepared a few per frame, so draw a moment earlier first.
        b.draw(T - 0.05);
        const j = b.jpeg(T);
        const e = b.error();
        b.done();
        return [j, e];
      }, [song, style, w, h, t.startsWith("@") ? t : Number(t), o ? JSON.parse(o) : {}]);
      if (err) console.log(`GL error ${err} in ${song},${style},${t}`);
      writeFileSync(join(dir, `${String(i).padStart(3, "0")}.jpg`), Buffer.from(jpg.split(",")[1], "base64"));
    } catch (e) { console.log(`${song},${style},${t}:`, String(e.message).slice(0, 900)); }
  }
}));
await browser.close();
srv.close();
const cols = Math.min(Number(process.env.COLS ?? 4), shots.length);
execFileSync("ffmpeg", ["-v", "error", "-y", "-i", join(dir, "%03d.jpg"), "-vf", `tile=${cols}x${Math.ceil(shots.length / cols)}:padding=6:color=white`, "-frames:v", "1", "-q:v", "3", out]);
rmSync(dir, { recursive: true });
