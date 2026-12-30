import { readFileSync } from "node:fs";
import { build } from "esbuild";
const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const root = new URL("..", import.meta.url).pathname;
export const options = {
  absWorkingDir: root,
  entryPoints: ["src/main.ts"],
  outfile: "dist/wordplay.js",
  bundle: true,
  minify: true,
  format: "iife",
  target: "chrome110",
  charset: "utf8",
  legalComments: "none",
  loader: { ".woff2": "binary", ".css": "text" },
  define: { __VERSION__: JSON.stringify(version) },
  banner: { js: `// NAME: Wordplay\n// VERSION: ${version}\n// DESCRIPTION: Live animated lyric edits inside Spotify.\n// https://github.com/Dyckduckgo/spicetify-wordplay\n// Contains the Anthropic SDK (Apache 2.0), js-yaml (MIT), Phosphor Icons (MIT) and OFL fonts. Full texts: THIRD-PARTY-LICENCES.txt.` },
  alias: { standardwebhooks: "./src/stubs.ts" },
};
await build(options);
const { size } = await import("node:fs").then((f) => f.statSync(new URL("../dist/wordplay.js", import.meta.url)));
console.log(`dist/wordplay.js ${(size / 1024).toFixed(0)} KB`);
