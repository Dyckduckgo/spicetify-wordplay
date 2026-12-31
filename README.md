<p align="center">
  <img src="media/hero.webp" alt="Wordplay painting lyrics as scenes: a couple under the moon, a figure with an umbrella in a storm, a car driving into the sunset, words made of stars, comic panels and neon" width="840">
</p>

<h1 align="center">Wordplay</h1>

<p align="center"><b>Every song gets its own lyric edit, live inside Spotify.</b></p>

You know those edits where the lyrics slam, glow and fall apart in time with the song? Wordplay makes them while the song plays. It reads the lyrics, paints scenes that show what they are about, and performs them word by word, in time with the beat and in the colors of the album cover.

Everything you see on this page was drawn by the plugin.

## Get it

1. Install [Spicetify](https://spicetify.app/docs/getting-started) with its Marketplace.
2. In Spotify, open **Marketplace**, go to **Extensions** and search for **Wordplay**.
3. Press install and reload when asked.
4. Play a song and press the Wordplay button in the bottom bar.

Double-click the animation for full screen.

<details>
<summary>Install by hand instead</summary>

Put [`dist/wordplay.js`](dist/wordplay.js) in your Spicetify `Extensions` folder (`spicetify config-dir` opens it), then run:

```bash
spicetify config extensions wordplay.js
```

```bash
spicetify apply
```

If you later install it from the Marketplace, remove this copy with `spicetify config extensions wordplay.js-` and `spicetify apply`, or it will hide the newer one.
</details>

## It shows what the song is about

<p align="center"><img src="media/scenes.webp" alt="A couple under the moon, a car driving into the sunset, a person falling through the clouds, and lanterns rising at night" width="840"></p>

**Story** reads each line and paints it: 24 places, from a rainy hill to a palace courtyard, and more than 55 people and things to put in them. "Love" can be two people under the moon. "Broken" cracks the picture like glass. When the lyrics move somewhere else, so does the scene.

It works with built-in rules in English, Hindi, Punjabi and Spanish. Hindi in English letters is read as Hindi, so "door" means far away and not a door. Turn on the [AI director](#ai-director-optional-free) and it understands the song itself, in many languages.

## It looks like the artist

Wordplay knows a few hundred artists and places everyone else by genre, language and lyrics. Bollywood romance gets palaces, river lamps and script lettering. Metal gets a cathedral and blackletter. Every song takes its colors from its cover and is graded like a film, from faded stock to neon. The last line of the menu says what a song was taken for.

## Fifteen looks

Auto mixes several in every song, saves one for the chorus, and avoids repeating itself. You can also lock a favorite. The sixteenth is a visualizer for songs without lyrics. **Spotlight** prints the artist's own picture from Spotify in the song's colors.

<table>
<tr>
<td align="center" width="33%"><img src="media/story.webp" width="270" alt="A figure on a cliff by the sea"><br><b>Story</b><br>songs with something to see</td>
<td align="center" width="33%"><img src="media/stardust.webp" width="270" alt="Words made of glowing specks"><br><b>Stardust</b><br>big emotions, night</td>
<td align="center" width="33%"><img src="media/comic.webp" width="270" alt="Comic book panels"><br><b>Comic</b><br>playful, confident</td>
</tr>
<tr>
<td align="center" width="33%"><img src="media/blocks.webp" width="270" alt="3D letters over the album cover"><br><b>Cover blocks</b><br>rap, high energy</td>
<td align="center" width="33%"><img src="media/torn.webp" width="270" alt="Letters cut from magazines"><br><b>Torn paper</b><br>rock, metal, punk</td>
<td align="center" width="33%"><img src="media/laser.webp" width="270" alt="Glowing outlines over a grid"><br><b>Laser grid</b><br>dance, house, techno</td>
</tr>
<tr>
<td align="center" width="33%"><img src="media/neon.webp" width="270" alt="A neon sign lighting up word by word"><br><b>Neon night</b><br>R&amp;B, soul, city nights</td>
<td align="center" width="33%"><img src="media/rain.webp" width="270" alt="Words written on a foggy window"><br><b>Rain window</b><br>sad songs, ballads</td>
<td align="center" width="33%"><img src="media/petals.webp" width="270" alt="Gold script on silk with petals"><br><b>Petals</b><br>romance, Bollywood</td>
</tr>
<tr>
<td align="center" width="33%"><img src="media/pixel.webp" width="270" alt="A pixel-art room with a speech box"><br><b>Pixel room</b><br>lo-fi, chill</td>
<td align="center" width="33%"><img src="media/tower.webp" width="270" alt="Words stacking into a tower"><br><b>Word tower</b><br>fast vocals</td>
<td align="center" width="33%"><img src="media/tunnel.webp" width="270" alt="Words rushing past"><br><b>Depth tunnel</b><br>night drives, electronic</td>
</tr>
<tr>
<td align="center" width="33%"><img src="media/doodle.webp" width="270" alt="Typed words with little drawings"><br><b>Doodle</b><br>love songs, acoustic</td>
<td align="center" width="33%"><img src="media/cutout.webp" width="270" alt="Bold paper posters"><br><b>Cutout poster</b><br>happy, playful pop</td>
<td align="center" width="33%"><img src="media/pulse.webp" width="270" alt="The album cover inside a moving ring"><br><b>Cover pulse</b><br>songs without lyrics</td>
</tr>
</table>

## What it does

- **Words act.** "Fall" drops, "shake" trembles, "break" comes apart, and "blue" turns the whole scene blue.
- **Scenes change like an edit.** Zooms, ink, irises, rips and glitches, each chosen to suit the look it leads to.
- **It follows the song.** Word-by-word timing when it exists, real beats when Spotify provides them, colors from the cover.
- **Remix.** One button gives the same song a different edit.
- **Your pace.** Calm, normal or wild. Nudge the lyrics if your Bluetooth lags. Reduce flashing if you need to.
- **Off means off.** When it is closed it draws nothing and requests nothing.

## AI director (optional, free)

Turn this on and an AI reads a song's lyrics once, then directs the edit around what the song means: who and what is in each scene, where it happens, which look each section gets, and which words deserve a moment. It understands many languages, and it reads between the lines, so "you're my sunshine" can be a couple rather than the weather.

It is off by default and runs on a free key of your own:

| | Get a key | Good to know |
|---|---|---|
| **Google Gemini** | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) | Free while billing is off. Google may use what you send to improve its products, and people may review it. Google's terms only allow paid keys for apps offered in the EEA, Switzerland and the UK, so use Groq there. |
| **Groq** (not Grok) | [console.groq.com/keys](https://console.groq.com/keys) | Has a smaller daily limit. |

Paste the key in the menu under **AI director**. Wordplay works out which service it belongs to.

<details>
<summary>More about the AI director</summary>

- The service receives the title, artist, genres, tempo, Spotify's energy and mood figures, the lyrics, and which styles you saw recently.
- Your key is stored unencrypted in Spotify on your computer, where other Spicetify extensions could read it. Wordplay only sends it to the service it belongs to.
- Free plans have daily limits. Plans are saved, so each song is asked about once, and songs you skip within five seconds are not asked about at all. The next song is planned in the last 40 seconds of the current one.
- When the limit is reached, a model is busy or anything else fails, the built-in rules carry on.
- A locked style, Calm and Remix override the looks the AI picked, but keep its scenes, words and colors.
- **Copy notes** copies the plan as text, with single words and line numbers instead of the lyrics.
</details>

## Privacy

There is no tracking and no Wordplay server. While Wordplay is open, it looks up lyrics by sending the title, artist, album, length and recording code of the current and next song to [LRCLIB](https://lrclib.net) and [lrc.red](https://lrc.red). Lyrics, beat and mood data, genres and the artist's picture also come from Spotify. The AI director sends more to the service you choose, as described above, and only if you turn it on.

## Flashing lights

Some styles are bright and fast. Every style is tested to stay within three flashes a second, the limit in the web accessibility guideline (WCAG 2.3.1), and **Reduce flashing** in the menu brings that down to one at most. These are automated measurements, not a medical guarantee. If you are sensitive to flashing light, please be careful.

## Help

| Problem | Try |
|---|---|
| No button in the bottom bar | Restart Spotify. After a Spotify update, run `spicetify backup apply`. |
| Words are early or late | Menu, then **Lyrics timing**. It can apply to one song or all of them. |
| "The animation could not start" | Turn on hardware acceleration in Spotify's settings and restart it. |
| A song only shows the cover | No synced lyrics were found. You can add them at [LRCLIB](https://lrclib.net). |

For anything else, please [open an issue](https://github.com/Dyckduckgo/spicetify-wordplay/issues) with your Spotify version and the last line of Wordplay's menu.

## Build it yourself

```bash
npm install && npm run build
```

`npm test` runs the logic tests. `npm run test:browser` runs the plugin against a stand-in Spotify in `dev/` and needs Playwright. `node dev/media.mjs` redraws the pictures on this page.

New styles are welcome: each one is a single file in `src/styles`. The places and people of Story are in `src/engine/places.ts` and `src/engine/props.ts`, and `node dev/props.mjs sheet.jpg` draws them all.

## Credits

Lyrics by the [LRCLIB](https://lrclib.net) and [lrc.red](https://lrc.red) communities. Fonts and other parts are listed in [NOTICE.md](NOTICE.md).

Wordplay is a fan project. It is not affiliated with or endorsed by Spotify, Spicetify, Google or Groq. Its code is under the [MIT License](LICENSE).
