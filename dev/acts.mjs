// node dev/acts.mjs out.jpg -> every act on one word, in a few styles, at three moments.
import { execFileSync } from "node:child_process";
const [out, ...styles] = process.argv.slice(2);
const acts = ["slam", "fall", "rise", "shake", "grow", "scatter", "wave", "spin", "whisper"];
const shots = [];
for (const style of styles) for (const act of acts) {
  const o = JSON.stringify({ plan: { note: "x", color: "cover", accent: "cover", sections: [{ first_line: 1, style, energy: 3, is_hook: false }], moments: [{ line: 12, word: "Watch", act, picture: "none", color: act === "rise" ? "blue" : "none" }, { line: 12, word: "go", act, picture: "none", color: "none" }] } });
  // "Watch it go boom" starts at beat 62 of 128 bpm.
  shots.push(`comet,,${(62 * 60) / 128 + ({ slam: 0.09, spin: 0.35, fall: 1.05, scatter: 1.1 }[act] ?? 0.75)},${o}`);
}
execFileSync("node", ["dev/sheet.mjs", out, "480x300", ...shots.map((s) => s.replace("comet,,", "comet,auto,"))], { stdio: "inherit", env: { ...process.env, COLS: "9" } });
