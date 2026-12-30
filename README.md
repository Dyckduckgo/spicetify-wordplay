<p align="center">
  <img src="media/hero.webp" alt="Wordplay turning lyrics into 3D blocks, torn paper, rain on glass, lasers, petals, neon, pixel art and a tower of words" width="840">
</p>

<h1 align="center">Wordplay</h1>

<p align="center"><b>Every song gets its own lyric edit, live inside Spotify.</b></p>

You know those edits where the lyrics slam, glow and fall apart in time with the song? Wordplay makes them while the song plays. It reads the lyrics, beat, mood and album cover, picks a look that fits, and performs it word by word.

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

## Eleven looks

Auto picks for each song, gives the chorus its own look, and avoids repeating itself. You can also lock a favorite. The twelfth is a visualizer for songs without lyrics.

<table>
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
- **Words become pictures.** Over 100 drawings, matched in English and in common Hindi and Spanish song words.
- **It follows the song.** Word-by-word timing when it exists, real beats when Spotify provides them, colors from the cover.
- **Remix.** One button gives the same song a different edit.
- **Your pace.** Calm, normal or wild. Nudge the lyrics if your Bluetooth lags. Reduce flashing if you need to.
- **Off means off.** When it is closed it draws nothing and requests nothing.

## AI director (optional, experimental)

Turn this on and Claude reads a song's lyrics once, then plans the edit around what the words mean: which look each section gets, when it erupts, and which words deserve a moment.

It is off by default and needs your own [Claude API key](https://platform.claude.com), which is billed to you. The menu shows three quality levels with estimated prices, from well under 1¢ to about 5¢ a song. Plans are saved, so each song is paid for once, and everything stops at a monthly limit you set ($2 to start with).

Your key is stored unencrypted in Spotify on your computer, where other Spicetify extensions could read it. Use a key made just for this, with a low spending limit. Wordplay only sends it to Claude.

<details>
<summary>More about the AI director</summary>

- A song must play for five seconds before Claude is asked, so skipping is free. The next song is planned in the last 40 seconds of the current one.
- Claude receives the title, artist, genres, tempo, Spotify's energy and mood figures, the lyrics, and which styles you saw recently. Claude Opus 5.6 needs Anthropic's standard 30-day data retention.
- If a safety check declines a song on Best or Good, another Claude model may answer in the same request. If anything fails, the built-in rules carry on.
- A locked style, Calm and Remix override the looks Claude picked, but keep its words and colors.
- **Copy notes** copies the plan as text, with single words and line numbers instead of the lyrics.
</details>

## Privacy

There is no tracking and no Wordplay server. While Wordplay is open, it looks up lyrics by sending the title, artist, album, length and recording code of the current and next song to [LRCLIB](https://lrclib.net) and [lrc.red](https://lrc.red). Lyrics, beat and mood data also come from Spotify. The AI director sends more, as described above, and only if you turn it on.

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

New styles are welcome: each one is a single file in `src/styles`.

## Credits

Lyrics by the [LRCLIB](https://lrclib.net) and [lrc.red](https://lrc.red) communities. Icons by [Phosphor](https://phosphoricons.com). Fonts and other parts are listed in [NOTICE.md](NOTICE.md).

Wordplay is a fan project. It is not affiliated with or endorsed by Spotify, Spicetify or Anthropic. Its code is under the [MIT License](LICENSE).
