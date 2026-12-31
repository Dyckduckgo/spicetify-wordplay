// A stand-in for Spotify + Spicetify, just big enough to run the plugin. Lyrics here are original.
(() => {
  const q = new URLSearchParams(location.search);
  const cover = (paint) => {
    const c = document.createElement("canvas");
    c.width = c.height = 640;
    paint(c.getContext("2d"));
    return c.toDataURL("image/jpeg", 0.92);
  };
  const blob = (x, cx, cy, r, col) => { x.fillStyle = col; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
  const covers = {
    comet: cover((x) => {
      const g = x.createLinearGradient(0, 0, 640, 640); g.addColorStop(0, "#5b1fb8"); g.addColorStop(0.55, "#d32a86"); g.addColorStop(1, "#ff8a3c"); x.fillStyle = g; x.fillRect(0, 0, 640, 640);
      for (let i = 0; i < 26; i++) { x.save(); x.translate((i * 149) % 640, (i * 211) % 640); x.rotate(i); x.fillStyle = ["#fff3d6", "#33d6c9", "#ffd23e", "#2a1161"][i % 4]; x.fillRect(-60, -7, 120, 14); x.restore(); blob(x, (i * 97) % 640, (i * 173) % 640, 8 + (i % 5) * 9, ["#33d6c9", "#2a1161", "#ffd23e"][i % 3]); }
      blob(x, 210, 260, 120, "#2a1161"); blob(x, 235, 240, 96, "#ffd23e"); blob(x, 262, 228, 60, "#ff6f59");
    }),
    tide: cover((x) => { const g = x.createLinearGradient(0, 0, 0, 640); g.addColorStop(0, "#0a1022"); g.addColorStop(1, "#1d4f7a"); x.fillStyle = g; x.fillRect(0, 0, 640, 640); blob(x, 420, 190, 80, "#e8ecd9"); for (let i = 0; i < 9; i++) { x.fillStyle = `rgba(120,180,220,${0.08 + i * 0.03})`; x.beginPath(); x.moveTo(0, 380 + i * 30); for (let a = 0; a <= 640; a += 20) x.lineTo(a, 380 + i * 30 + Math.sin(a / 60 + i) * 14); x.lineTo(640, 640); x.lineTo(0, 640); x.fill(); } }),
    lemon: cover((x) => { x.fillStyle = "#ffd84a"; x.fillRect(0, 0, 640, 640); blob(x, 320, 340, 190, "#ff7d55"); blob(x, 320, 340, 150, "#fff0b8"); x.fillStyle = "#1f8f5f"; x.fillRect(300, 80, 40, 120); blob(x, 380, 120, 50, "#1f8f5f"); }),
    mono: cover((x) => { x.fillStyle = "#111"; x.fillRect(0, 0, 640, 640); for (let i = 0; i < 12; i++) { x.strokeStyle = `rgba(255,255,255,${0.9 - i * 0.06})`; x.lineWidth = 6; x.strokeRect(60 + i * 22, 60 + i * 22, 520 - i * 44, 520 - i * 44); } }),
  };
  /** A drawn singer who does not exist, standing in for the artist's picture. */
  const photo = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 640; const x = c.getContext("2d");
    const g = x.createLinearGradient(0, 0, 640, 640); g.addColorStop(0, "#8d9aa8"); g.addColorStop(1, "#2b3038"); x.fillStyle = g; x.fillRect(0, 0, 640, 640);
    const oval = (cx, cy, rx, ry, col, rot = 0) => { x.fillStyle = col; x.beginPath(); x.ellipse(cx, cy, rx, ry, rot, 0, 7); x.fill(); };
    oval(320, 235, 172, 190, "#17151a"); oval(320, 690, 270, 210, "#22252c"); x.fillStyle = "#b98d74"; x.fillRect(272, 380, 96, 120);
    const f = x.createLinearGradient(210, 0, 430, 0); f.addColorStop(0, "#f0cdb4"); f.addColorStop(1, "#9a6f5a"); oval(320, 285, 112, 146, f);
    oval(320, 142, 142, 82, "#17151a"); oval(212, 262, 34, 140, "#17151a"); oval(428, 262, 34, 140, "#17151a");
    for (const s of [-1, 1]) { oval(320 + s * 46, 278, 24, 11, "#f4efe9"); oval(320 + s * 46, 278, 10, 10, "#2a1c16"); x.fillStyle = "#2a1c16"; x.fillRect(320 + s * 46 - 27, 247, 54, 9); }
    oval(320, 330, 13, 20, "#a97b64"); oval(320, 374, 36, 12, "#a2453f");
    return c.toDataURL("image/jpeg", 0.9);
  })();
  /** Lines of [start beat, "words", beats per word]. */
  const timed = (bpm, rows, words = true) => {
    const b = 60000 / bpm;
    return rows.map(([at, text, step = 0.5]) => {
      const ws = text.split(" ");
      const steps = Array.isArray(step) ? step : ws.map(() => step);
      let t = at;
      const list = ws.map((w, i) => { const s = Math.round(t * b); t += steps[i] ?? steps[steps.length - 1]; return { text: w + (i < ws.length - 1 ? " " : ""), start_ms: s, end_ms: Math.round(t * b) - 20 }; });
      return { text, start_ms: list[0].start_ms, end_ms: list.at(-1).end_ms, ...(words ? { words: list } : {}) };
    });
  };
  const shift = (rows, d) => rows.map(([a, ...r]) => [a + d, ...r]);
  const hook = [[0, "Paper comets over the city tonight", 0.5], [4, "We burn we burn we never land", 0.5], [8, "Throw your hands into the fire light", 0.5], [12, "Louder louder till the speakers stand", 0.5]];
  const songs = {
    comet: { title: "Paper Comets", artist: "Nova Arcade", bpm: 128, cover: covers.comet, features: { energy: 0.88, valence: 0.6, danceability: 0.7, acousticness: 0.05 }, genres: ["trap"], rows: [
      [16, "Started with a dollar and a dream in my shoe", 0.45], [20.5, "Running down the avenue with nothing to lose", 0.45], [25, "Mama said the crown is heavy (so heavy)", 0.5], [29, "I said good I got a neck like a tower", 0.4],
      ...shift(hook, 33), [50, "Diamonds on the window when the rain comes down", 0.45], [54.5, "Every little star is a coin I found", 0.5], [58.500, "Heart like a rocket", [0.5, 0.5, 0.5, 1.5]], [62, "Watch it go boom", [0.5, 0.5, 0.5, 2]], ...shift(hook, 66), ...shift(hook, 98)] },
    tide: { title: "Slow Tide (Demo)", artist: "Marlow & June", bpm: 74, cover: covers.tide, features: { energy: 0.2, valence: 0.15, danceability: 0.3, acousticness: 0.9 }, genres: ["sad", "ambient"], lineOnly: true, rows: [
      [8, "The moon forgot to call me home", 1], [16, "I left the light on by the door", 1], [24, "The ocean says your name so slow", 1], [32, "I do not swim there anymore", 1], [44, "Stay a little stay a little longer", 0.8], [52, "Stay until the tears are only water", 0.8]] },
    lemon: { title: "Lemonade Weather", artist: "The Porch Swings", bpm: 112, cover: covers.lemon, features: { energy: 0.6, valence: 0.95, danceability: 0.75, acousticness: 0.4 }, genres: ["indie pop"], rows: [
      [8, "Yellow bicycle and cherry ice cream", 0.75], [13, "Dancing in the kitchen with the radio on", 0.5], [18, "You smile like a sunshine machine", 0.7], [23, "Sweet talk butterfly balloon", 1], [28, "Oh we got lemonade weather", 0.75], [32, "Me and you together", 0.75], [40, "Oh we got lemonade weather", 0.75], [44, "Me and you together", 0.75]] },
    hindi: { title: "चाँदनी", artist: "Test Artist", bpm: 90, cover: covers.tide, features: { energy: 0.4, valence: 0.5 }, genres: [], rows: [[4, "रात की चाँदनी में हम चले", 0.8], [10, "दिल की बातें सुनो ज़रा", 0.9], [16, "夜空に星が光る", 1], [22, "Déjà vu señor Straße", 1]] },
    mono: { title: "Quiet Machinery", artist: "Glass Office", bpm: 100, cover: covers.mono, features: {}, genres: [], rows: [] },
  };
  const ids = Object.fromEntries(Object.keys(songs).map((k, i) => [k, `Fake${i}`.padEnd(22, "0")]));
  const keyOf = (id) => Object.keys(ids).find((k) => ids[k] === id);
  const LENGTH = 95;
  for (const s of Object.values(songs)) { s.lines = timed(s.bpm, s.rows, !s.lineOnly); s.photo = photo; }

  const item = (k) => ({ uri: `spotify:track:${ids[k]}`, metadata: { title: songs[k].title, artist_name: songs[k].artist, album_title: "Bench", duration: String(LENGTH * 1000), image_xlarge_url: songs[k].cover, artist_uri: `spotify:artist:${ids[k]}` } });
  const names = Object.keys(songs);
  let key = names.includes(q.get("song")) ? q.get("song") : "comet";
  let base = Number(q.get("t") ?? 0) * 1000, since = performance.now(), playing = q.get("paused") === null;
  const pos = () => Math.min(LENGTH * 1000, base + (playing ? performance.now() - since : 0));
  const target = new EventTarget();
  const emit = (n) => target.dispatchEvent(new Event(n));
  const calls = [];
  const Player = {
    addEventListener: (n, f) => target.addEventListener(n, f), removeEventListener: (n, f) => target.removeEventListener(n, f),
    getProgress: pos, getDuration: () => LENGTH * 1000, isPlaying: () => playing, data: null,
    seek: (ms) => { base = ms <= 1 ? ms * LENGTH * 1000 : ms; since = performance.now(); },
    togglePlay: () => { base = pos(); since = performance.now(); playing = !playing; emit("onplaypause"); },
    next: () => load(names[(names.indexOf(key) + 1) % names.length]), back: () => load(names[(names.indexOf(key) + names.length - 1) % names.length]),
  };
  const setData = () => { Player.data = { item: item(key), nextItems: [item(names[(names.indexOf(key) + 1) % names.length])] }; document.getElementById("now").textContent = `${songs[key].title} · ${songs[key].artist}`; };
  function load(k) { key = k; base = 0; since = performance.now(); setData(); emit("songchange"); }
  setData();

  const wait = (v, ms = 60) => new Promise((r) => setTimeout(() => r(v), ms));
  const history = new Set();
  const told = [];
  window.Spicetify = {
    showNotification: (m) => told.push(m),
    Player, Queue: { nextTracks: [] },
    Platform: { History: { listen: (f) => (history.add(f), () => history.delete(f)) } },
    CosmosAsync: { get: async (url) => {
      calls.push(url);
      const s = songs[keyOf(url.match(/([0-9A-Za-z]{22})/)?.[1])];
      if (!s || q.get("offline") !== null) throw new Error("offline");
      if (url.includes("audio-analysis")) {
        if (q.get("nobeats") !== null) throw new Error("Resolver not found!");
        const b = 60 / s.bpm, n = Math.floor(LENGTH / b);
        return wait({ track: { tempo: s.bpm }, beats: Array.from({ length: n }, (_, i) => ({ start: i * b })), bars: Array.from({ length: n / 4 }, (_, i) => ({ start: i * b * 4 })), segments: Array.from({ length: n * 4 }, (_, i) => ({ start: (i * b) / 4, loudness_max: i % 4 === 0 ? -4 : i % 2 ? -22 : -13, loudness_max_time: 0.02 })) });
      }
      if (url.includes("audio-features")) return wait({ tempo: s.bpm, ...s.features });
      if (url.includes("color-lyrics")) return wait(s.lines.length ? { lyrics: { syncType: "LINE_SYNCED", lines: s.lines.map((l) => ({ startTimeMs: String(l.start_ms), words: l.text })) } } : {});
      if (url.includes("/artists/")) return wait({ genres: s.genres, images: q.has("picture") ? [{ url: "https://i.scdn.co/image/ab67", width: 640, height: 640 }, { url: "https://elsewhere.example/x.jpg", width: 640 }] : [] });
      throw new Error(`unexpected ${url}`);
    } },
    Playbar: { Button: class {
      constructor(label, icon, onClick, _d, active) { this.element = document.createElement("button"); this.element.title = label; this.element.innerHTML = icon; this.element.className = "main-genericButton-button"; this.element.onclick = () => onClick(this); document.querySelector(".main-nowPlayingBar-right > div").prepend(this.element); this.active = active; }
      set active(v) { this._a = v; this.element.classList.toggle("main-genericButton-buttonActive", v); } get active() { return this._a; }
    } },
  };
  const realFetch = window.fetch;
  window.fetch = async (url, o) => {
    const u = String(url);
    if (!/lrclib\.net|lrc\.red/.test(u)) return realFetch(url, o);
    calls.push(u);
    if (q.get("offline") !== null) throw new TypeError("Failed to fetch");
    const s = Object.values(songs).find((x) => decodeURIComponent(u.replace(/\+/g, " ")).includes(x.title));
    if (!u.includes("lrclib.net/api/get") || !s?.lines.length || s.lineOnly) return new Response("{}", { status: 404 });
    return wait(new Response(JSON.stringify({ lyricsfile: JSON.stringify({ version: "1.0", metadata: { title: s.title, artist: s.artist }, lines: s.lines }) })));
  };
  if (q.get("on") !== null) localStorage.setItem("wordplay:on", "1"); else if (q.get("fresh") !== null) localStorage.clear();
  if (q.get("style")) localStorage.setItem("wordplay:style", q.get("style"));
  window.fake = { told, load, seek: (s) => Player.seek(s * 1000 + 2), calls, songs, names, navigate: () => history.forEach((f) => f({ pathname: "/x" })), listeners: history };
  document.querySelector("nav").append(...names.map((k) => { const b = document.createElement("button"); b.textContent = songs[k].title; b.onclick = () => load(k); return b; }));
  document.getElementById("pp").onclick = Player.togglePlay;
  setInterval(() => (document.getElementById("time").textContent = (pos() / 1000).toFixed(1) + " s"), 200);
})();
