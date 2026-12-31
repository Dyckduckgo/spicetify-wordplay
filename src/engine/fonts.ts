import typed from "@fontsource/special-elite/files/special-elite-latin-400-normal.woff2";
import gothic from "@fontsource/pirata-one/files/pirata-one-latin-400-normal.woff2";
import filmi from "@fontsource/shrikhand/files/shrikhand-latin-400-normal.woff2";
import retro from "@fontsource/righteous/files/righteous-latin-400-normal.woff2";
import rozha from "@fontsource/rozha-one/files/rozha-one-devanagari-400-normal.woff2";
import tall from "@fontsource/anton/files/anton-latin-400-normal.woff2";
import comic from "@fontsource/bangers/files/bangers-latin-400-normal.woff2";
import tower from "@fontsource/abril-fatface/files/abril-fatface-latin-400-normal.woff2";
import block from "@fontsource/archivo-black/files/archivo-black-latin-400-normal.woff2";
import poster from "@fontsource/dm-serif-display/files/dm-serif-display-latin-400-italic.woff2";
import script from "@fontsource/pinyon-script/files/pinyon-script-latin-400-normal.woff2";
import slant from "@fontsource/rubik/files/rubik-latin-900-italic.woff2";
import foggy from "@fontsource/reenie-beanie/files/reenie-beanie-latin-400-normal.woff2";
import tube from "@fontsource/tilt-neon/files/tilt-neon-latin-400-normal.woff2";
import sign from "@fontsource/sacramento/files/sacramento-latin-400-normal.woff2";
import vow from "@fontsource/great-vibes/files/great-vibes-latin-400-normal.woff2";
import yatra from "@fontsource/yatra-one/files/yatra-one-devanagari-400-normal.woff2";
import pixel from "@fontsource/pixelify-sans/files/pixelify-sans-latin-600-normal.woff2";
import wide from "@fontsource/unbounded/files/unbounded-latin-900-normal.woff2";

let ready: Promise<void> | null = null;
/** Fonts ship inside the plugin, so this never touches the network. */
export function loadFonts(): Promise<void> {
  ready ??= Promise.all(
    (
      [
        ["WP Block", block, {}],
        ["WP Slant", slant, { style: "italic", weight: "900" }],
        ["WP Script", script, {}],
        ["WP Tower", tower, {}],
        ["WP Poster", poster, { style: "italic" }],
        ["WP Wide", wide, { weight: "900" }],
        ["WP Foggy", foggy, {}],
        ["WP Tube", tube, {}],
        ["WP Sign", sign, {}],
        ["WP Vow", vow, {}],
        ["WP Yatra", yatra, {}],
        ["WP Pixel", pixel, { weight: "600" }],
        ["WP Tall", tall, {}],
        ["WP Typed", typed, {}],
        ["WP Gothic", gothic, {}],
        ["WP Filmi", filmi, {}],
        ["WP Retro", retro, {}],
        // One heavy cut, so the browser must not thicken it again.
        ["WP Rozha", rozha, { weight: "100 900" }],
        ["WP Comic", comic, {}],
      ] as const
    ).map(async ([name, bytes, desc]) => {
      const face = new FontFace(name, bytes, desc);
      document.fonts.add(await face.load());
    }),
  ).then(
    () => undefined,
    (e) => console.warn("[wordplay] a font did not load; using system fonts", e),
  );
  return ready;
}
