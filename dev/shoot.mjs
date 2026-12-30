// node dev/shoot.mjs out.png WxH "song,style,t" ...  -> contact sheet of real plugin frames
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const { chromium } = createRequire("/")("playwright");
const root = new URL("..", import.meta.url).pathname;
const type = { html: "text/html; charset=utf-8", js: "text/javascript" };
const srv = createServer(async (q, r) => {
  try { const p = new URL(q.url, "http://x").pathname; const b = await readFile(join(root, p)); r.setHeader("content-type", type[p.split(".").pop()] ?? "application/octet-stream"); r.end(b); } catch { r.statusCode = 404; r.end(); }
}).listen(0);
const [out, dims, ...shots] = process.argv.slice(2);
const [w, h] = dims.split("x").map(Number);
const port = srv.address().port;
const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: w + 276, height: h + 96 } });
page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && !/GPU stall|GL Driver/.test(m.text()) && console.log("console:", m.text()));
page.on("pageerror", (e) => console.log("pageerror:", e.message));
const dir = mkdtempSync(join(tmpdir(), "shoot-"));
let i = 0, prev = "";
for (const s of shots) {
  const [song, style, t] = s.split(",");
  if (prev !== song + style) {
    await page.goto(`http://localhost:${port}/dev/index.html?on&paused&song=${song}&style=${style}&t=${t}`);
    await page.waitForFunction(() => document.querySelector(".wp-canvas"));
    await page.waitForTimeout(900);
    prev = song + style;
  }
  await page.evaluate((x) => { document.querySelector(".wp").classList.add("wp-idle"); fake.seek(Number(x)); }, t);
  await page.waitForTimeout(650);
  await page.locator(".wp").screenshot({ path: join(dir, `${String(i++).padStart(3, "0")}.png`) });
}
await b.close(); srv.close();
const cols = Math.min(Number(process.env.COLS ?? 3), i);
execFileSync("ffmpeg", ["-v", "error", "-y", "-i", join(dir, "%03d.png"), "-vf", `tile=${cols}x${Math.ceil(i / cols)}:padding=6:color=white`, "-frames:v", "1", out]);
rmSync(dir, { recursive: true });
