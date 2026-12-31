import assert from "node:assert/strict";
import { test } from "node:test";
import { buildAnalysis, guessTempo, loudAt, pulseAt } from "../src/engine/analysis.ts";
import { type Palette, lch, loud, night, paletteFromPixels } from "../src/engine/color.ts";
import { develop, pickGrade } from "../src/engine/grade.ts";
import { type WorldId, identify } from "../src/engine/identity.ts";
import { languages, meaning } from "../src/engine/language.ts";
import { readLines } from "../src/engine/reader.ts";
import { LYRIC_STYLES, type LyricStyle, cutLine, direct, findChorus, rankStyles, sceneAt } from "../src/engine/director.ts";
import { type RawLine, buildLyrics, parseLrc, parseLyricsfile, splitWords, syllables } from "../src/engine/lyrics.ts";
import { Xf, rand } from "../src/engine/math.ts";
import type { Edit, Intensity, Track } from "../src/engine/types.ts";
import { iconFor } from "../src/engine/words.ts";
import { PROFILES, shares } from "../dev/shares.ts";
import { ACTS, GRADES, PLAN_SCHEMA, markLines, readPlan } from "../src/engine/plan.ts";
import { actPose } from "../src/styles/common.ts";

const track = (o: Partial<Track> = {}): Track => ({ uri: "spotify:track:a", id: "a", title: "Test Song (feat. X)", artist: "Someone", album: "", duration: 120, cover: null, ...o });
const near = (a: number, b: number, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
const flat = (l: { words: { text: string }[] }[]) => l.flatMap((x) => x.words.map((w) => w.text));

test("LRC: line stamps, repeated stamps, both decimal styles, headers ignored", () => {
  const l = parseLrc("[ar:Someone]\n[00:10.50]Hello there\r\n[00:05:25][01:00.00]Again\n\n[00:12.00]");
  assert.deepEqual(l.map((x) => [x.start, x.text]), [[5.25, "Again"], [10.5, "Hello there"], [12, ""], [60, "Again"]]);
});
test("LRC: word marks become word timing", () => {
  const l = buildLyrics(parseLrc("[00:01.00]<00:01.00>One <00:01.50>two <00:02.25>three"), "x", 10);
  assert.equal(l.sync, "word");
  assert.deepEqual(l.lines[0]!.words.map((w) => [w.text, w.start]), [["One", 1], ["two", 1.5], ["three", 2.25]]);
});
test("lyricsfile: syllables are joined into words", () => {
  const { lines } = parseLyricsfile({ version: "1.0", lines: [{ text: "beauti ful day", start_ms: 0, words: [{ text: "beau", start_ms: 0, end_ms: 200 }, { text: "ti ", start_ms: 200, end_ms: 400 }, { text: "day", start_ms: 500, end_ms: 900 }] }] });
  const w = buildLyrics(lines, "x", 5).lines[0]!.words;
  assert.deepEqual(w.map((x) => [x.text, x.start, x.end]), [["beauti", 0, 0.4], ["day", 0.5, 0.9]]);
});
test("lyricsfile: bad input is refused or skipped, never crashes later", () => {
  assert.throws(() => parseLyricsfile(null));
  assert.throws(() => parseLyricsfile({ version: "2.0" }));
  assert.equal(parseLyricsfile({ version: "1.0", metadata: { instrumental: true } }).instrumental, true);
  const { lines } = parseLyricsfile({ version: "1.0", lines: [null, { text: 5, start_ms: 1 }, { text: "ok", start_ms: -4 }, { text: "ok", start_ms: 10, words: [{ start_ms: 1 }, "x"] }] });
  assert.equal(lines.length, 1);
});
test("line timing: words are spread in order, inside the line, and not stretched over a long gap", () => {
  const l = buildLyrics([{ text: "a wonderful little evening", start: 10 }, { text: "♪", start: 12 }, { text: "next", start: 40 }], "x", 60);
  assert.equal(l.sync, "line");
  const w = l.lines[0]!.words;
  assert.equal(w[0]!.start, 10);
  for (let i = 1; i < w.length; i++) assert.ok(w[i]!.start > w[i - 1]!.start);
  assert.ok(w.at(-1)!.end <= 12);
  assert.ok(w[1]!.end - w[1]!.start > w[0]!.end - w[0]!.start);
  assert.ok(l.lines[1]!.end < 43);
});
test("ad-libs are marked and lose their brackets", () => {
  const w = buildLyrics([{ text: "Run (so fast) now", start: 0 }], "x", 5).lines[0]!.words;
  assert.deepEqual(w.map((x) => [x.text, x.echo]), [["Run", false], ["so", true], ["fast", true], ["now", false]]);
});
test("overlapping voices end up as one ordered line of words", () => {
  const line = (start: number, text: string, step = 0.4): RawLine => ({ text, start, words: text.split(" ").map((w, i, all) => ({ text: w + (i < all.length - 1 ? " " : ""), start: start + i * step })) });
  const ordered = (raw: RawLine[]) => {
    const l = buildLyrics(raw, "x", 60).lines;
    const w = l.flatMap((x) => x.words);
    for (let i = 1; i < w.length; i++) assert.ok(w[i]!.start > w[i - 1]!.start, `${w[i - 1]!.text} then ${w[i]!.text}`);
    return l.map((x) => x.text);
  };
  // The next line cuts in early: both are kept, and the first hurries.
  assert.deepEqual(ordered([line(1, "one two three four"), line(2, "five six seven eight")]), ["one two three four", "five six seven eight"]);
  // A backing vocal under the lead goes, in brackets or not.
  assert.deepEqual(ordered([line(1, "one two three four five"), line(1.5, "ooh ooh"), line(4, "next line")]), ["one two three four five", "next line"]);
  assert.deepEqual(ordered([line(1, "one two three four"), line(2, "(hey hey hey hey hey)"), line(6, "next line")]), ["one two three four", "next line"]);
  // Two voices at once: the fuller line wins.
  assert.deepEqual(ordered([line(1, "la la"), line(1.02, "one two three four"), line(6, "next line")]), ["one two three four", "next line"]);
});
test("empty and symbol-only lyrics count as none", () => {
  assert.equal(buildLyrics([], "x", 5).sync, "none");
  assert.equal(buildLyrics([{ text: "♪ ♪", start: 0 }], "x", 5).sync, "none");
});
test("scripts without spaces are split into words; joined scripts keep theirs", () => {
  assert.ok(splitWords("夜空に星が光る").length > 2);
  assert.equal(splitWords("夜空に星が光る").join(""), "夜空に星が光る");
  assert.deepEqual(splitWords("रात की चाँदनी"), ["रात", "की", "चाँदनी"]);
  assert.ok(syllables("वाह") >= 1 && syllables("") >= 1);
  assert.equal(syllables("butterfly"), 3);
});
test("pictures: plain, plural, punctuated and non-English words", () => {
  assert.equal(iconFor("Stars,"), "star");
  assert.equal(iconFor("heart's"), "heart");
  assert.equal(iconFor("constructor"), undefined);
  // However accents and Hindi marks were typed, it is the same word.
  for (const w of ["corazón", "corazon", "Corazón".normalize("NFD")]) assert.equal(iconFor(meaning(w, "es")), "heart", w);
  for (const w of ["दिल", "इश्क़", "इश्क", "dil", "ishq", "pyaar", "pyar", "ਪਿਆਰ"]) assert.equal(iconFor(meaning(w, "hi")), "heart", w);
  for (const w of ["चाँद", "चांद", "रात", "raat", "raatein", "chaand"]) assert.equal(iconFor(meaning(w, "hi")), "moon", w);
  const ice = buildLyrics([{ text: "Ice cream and ice", start: 0 }], "x", 5).lines[0]!.words;
  assert.deepEqual(ice.map((w) => w.icon), ["ice-cream", "ice-cream", undefined, "snowflake"]);
});
test("languages: Hindi in English letters is read as Hindi, line by line", () => {
  const lines = ["Hum tere bin ab reh nahi sakte", "Tujhse door jaa rahi hoon main", "Chain bhi mera dard bhi", "Sun mere dil ki baat", "Knock on the door and run", "I see the sun in the rain", "Baby this is our party tonight", "Quiero respirar tu cuello despacito", "Je ne veux pas que tu partes", "Ich liebe dich und die Nacht"];
  assert.deepEqual(languages(lines), ["hi", "hi", "hi", "hi", "en", "en", "en", "es", "fr", "other"]);
  const said = (w: string, l: Parameters<typeof meaning>[1]) => meaning(w, l);
  // The same letters, two languages.
  const pairs: [string, string][] = [["door", "far"], ["chain", "peace"], ["sun", "listen"], ["gum", "sorrow"], ["man", "heart"], ["rain", "night"], ["log", "people"], ["shore", "noise"], ["bus", "-"], ["main", "-"], ["hum", "-"], ["tune", "-"]];
  for (const [w, hindi] of pairs) assert.deepEqual([said(w, "hi"), said(w, "en")], [hindi, w], w);
  // Spelling is up to whoever typed the lyrics.
  for (const [w, m] of [["zindagi", "life"], ["jindagee", "life"], ["mohabbat", "love"], ["muhabbat", "love"], ["aankhon", "eyes"], ["ankhein", "eyes"], ["khwabon", "dream"], ["दूर", "far"], ["बारिश", "rain"], ["ਦਿਲ", "heart"]] as const) assert.equal(said(w, "hi"), m, w);
  // Hinglish borrows English words, and those stay English.
  for (const w of ["party", "phone", "game", "full", "lambo", "dance"]) assert.equal(said(w, "hi"), w);
  assert.equal(said("die", "other"), "", "a German article is not a death");
});
test("languages: a far-away line shows distance, not a door; an English one still gets its door", () => {
  const show = (texts: string[], world: WorldId) => readLines(buildLyrics(texts.map((text, i) => ({ text, start: 2 + i * 5 })), "x", 60).lines, 7, world).map((x) => x.cast.map((a) => a.thing));
  const hindi = show(["Tu mujhse door hai kahin", "Door jaana nahi mere dil se"], "filmisad").flat();
  assert.ok(!hindi.includes("door"), String(hindi));
  assert.ok(hindi.some((x) => x === "far-apart" || x === "couple-parting"), String(hindi));
  assert.ok(show(["I am standing at your door"], "pop").flat().includes("door"));
});
test("identity: known artists, genres, language, and a guess only when there is nothing else", () => {
  const who = (artist: string, genres: string[] = [], texts = ["one two three four", "five six seven eight"], features: object | null = null) => {
    const lyrics = buildLyrics(texts.map((text, i) => ({ text, start: 5 + i * 5 })), "x", 60);
    return identify({ track: { ...track(), artist }, lyrics, genres, analysis: buildAnalysis(null, features, lyrics, 60) });
  };
  const hindi = ["Tere bina main reh nahi sakta", "Dil mera toota hai aansu aaye", "Dard hi dard hai mere dil me"];
  assert.deepEqual([who("The Weeknd").world, who("Metallica").world, who("BTS").world, who("Diljit Dosanjh").world, who("Kendrick Lamar, SZA").world], ["synth", "metal", "kpop", "punjabi", "hiphop"]);
  assert.equal(who("Arijit Singh", [], hindi).world, "filmisad");
  assert.equal(who("Arijit Singh", [], ["Aaj ki party meri taraf se", "Nacho nacho saari raat"], { energy: 0.9, tempo: 128 }).world, "filmiparty");
  assert.deepEqual([who("Nobody Known", ["Bollywood"]).world, who("Nobody Known", ["Hip-Hop/Rap"]).world, who("Nobody Known", ["Heavy Metal"]).world, who("Nobody Known", ["Punjabi Pop"]).world], ["filmi", "hiphop", "metal", "punjabi"]);
  assert.deepEqual([who("Nobody Known", [], hindi).world, who("Nobody Known", [], hindi).from], ["filmisad", "language"]);
  assert.equal(who("Nobody Known").from, "mood");
  assert.equal(who("constructor").from, "mood");
  // Two songs of one artist share a leaning, two artists do not.
  assert.equal(who("Adele").artist, who("ADELE").artist);
  assert.notEqual(who("Adele").artist, who("Queen").artist);
});
test("grades: chosen by artist and cover, and never the same for everybody", () => {
  const lyrics = buildLyrics([{ text: "one two three", start: 1 }], "x", 60);
  const grade = (artist: string, pal: Partial<Palette> = {}) => pickGrade(identify({ track: { ...track(), artist }, lyrics, genres: [], analysis: buildAnalysis(null, null, lyrics, 60) }), { h1: 20, h2: 200, vivid: 0.8, light: 0.5, ...pal }, 5);
  const seen = new Set(["Metallica", "Arijit Singh", "Daft Punk", "Clairo", "Frank Sinatra", "Blackpink", "Billie Eilish", "Bob Marley"].map((a) => grade(a)));
  assert.ok(seen.size >= 5, [...seen].join(" "));
  assert.ok(!["acid", "neon", "pastel"].includes(grade("Billie Eilish", { mono: true, vivid: 0.16 })));
  for (const g of GRADES) for (const mono of [false, true]) for (const v of Object.values(develop(g, { h1: 90, h2: 10, vivid: 1, light: 0.4, mono }, false)).flat()) assert.ok(Number.isFinite(v) && Math.abs(v) < 4, `${g}: ${v}`);
});
test("cuts never lose or reorder words, and stay short", () => {
  const text = "Started with a dollar and a dream in my shoe running down the avenue with nothing left to lose";
  const words = buildLyrics([{ text, start: 0 }], "x", 30).lines[0]!.words;
  const cuts = cutLine(words);
  assert.equal(cuts.flat().map((w) => w.text).join(" "), text);
  for (const c of cuts) assert.ok(c.length <= 6 && c.some((w) => w.weight > 0.3), c.map((w) => w.text).join(" "));
});

const chorus = ["burn the paper moon tonight", "never let the morning in"];
const song = (): RawLine[] => ["first line goes here", "second line follows on", ...chorus, "third verse line now", "fourth verse line here", ...chorus].map((text, i) => ({ text, start: 10 + i * 4 + (i > 5 ? 20 : 0) }));
test("chorus is found by repetition; a line repeated back to back is not a chorus", () => {
  assert.deepEqual(findChorus(buildLyrics(song(), "x", 120).lines), [false, false, true, true, false, false, true, true]);
  assert.ok(findChorus(buildLyrics([{ text: "na na na", start: 0 }, { text: "na na na", start: 2 }, { text: "other words here", start: 4 }], "x", 9).lines).every((x) => !x));
});
test("an edit covers the whole song with no gaps, keeps every word, and is repeatable", () => {
  const lyrics = buildLyrics(song(), "x", 120);
  const brief = { track: track(), lyrics, analysis: buildAnalysis(null, null, lyrics, 120), genres: [] };
  const e = direct(brief);
  assert.equal(e.scenes[0]!.start, 0);
  assert.equal(e.scenes.at(-1)!.end, 120);
  for (let i = 1; i < e.scenes.length; i++) near(e.scenes[i]!.start, e.scenes[i - 1]!.end, 1e-3);
  assert.deepEqual(e.scenes.filter((s) => s.kind === "verse" || s.kind === "chorus").flatMap((s) => flat(s.shots)), flat(lyrics.lines));
  assert.ok(e.scenes.some((s) => s.kind === "break" && s.style === "pulse"));
  assert.notEqual(e.main, e.chorus);
  assert.deepEqual(direct(brief), e);
  assert.equal(sceneAt(e, 0).kind, "title");
  assert.deepEqual(flat(e.scenes[0]!.shots).slice(0, 2), ["Test", "Song"]);
});
test("style lock, last-song avoidance and no-lyrics fallback", () => {
  const lyrics = buildLyrics(song(), "x", 120);
  const base = { track: track(), lyrics, analysis: buildAnalysis(null, null, lyrics, 120), genres: [] };
  assert.ok(direct({ ...base, only: "tower" }).scenes.every((s) => s.style === "tower" || s.style === "pulse"));
  const top = rankStyles(base)[0]!;
  assert.ok(rankStyles({ ...base, avoid: [top.id] }).find((s) => s.id === top.id)!.score < top.score);
  for (const l of [null, buildLyrics([], "x", 9)]) assert.deepEqual(direct({ ...base, lyrics: l }).scenes.map((s) => s.style), ["pulse"]);
});
test("every style is at home somewhere, and a playlist of one kind still varies", () => {
  const home: Partial<Record<LyricStyle, string>> = { blocks: "rap", torn: "metal", laser: "techno", neon: "r&b", petals: "bollywood", pixel: "lo-fi", story: "any, plain words" };
  for (const [style, p] of Object.entries(home)) {
    const share = shares(PROFILES[p]!, 200, true)[style]!;
    assert.ok(share > 0.1, `${style} leads only ${(share * 100).toFixed(0)}% of "${p}"`);
  }
  for (const [p, profile] of Object.entries(PROFILES)) {
    const all = shares(profile, 200, true);
    assert.ok(Object.values(all).filter((v) => v > 0.02).length >= 2, `"${p}" uses only one style`);
  }
  // Leading is one thing; every style must also turn up somewhere in the songs of some world.
  const used = new Set<string>();
  let led = 0;
  for (const p of Object.values(PROFILES)) {
    const lyrics = buildLyrics([...Array(6).fill(p.text ?? "we were walking through the open door again"), ...chorus, "another line that nobody sings twice", ...chorus].map((text, i) => ({ text, start: 5 + i * 6 })), "x", 90);
    for (let i = 0; i < 40; i++) {
      const e = direct({ track: { ...track(), id: `n${i}`, artist: `a${i}` }, lyrics, analysis: buildAnalysis(null, p.f ?? null, lyrics, 90), genres: p.g ?? [] });
      if (e.main === "portrait") led++;
      for (const x of e.scenes) used.add(x.style);
    }
  }
  assert.equal(led, 0, "the artist's picture is a highlight and never leads");
  assert.deepEqual(LYRIC_STYLES.filter((x) => !used.has(x)), []);
});
test("remix: each version differs from the one before, comes back the same, and respects a locked style", () => {
  const lyrics = buildLyrics(song(), "x", 120);
  const base = { track: track(), lyrics, analysis: buildAnalysis(null, null, lyrics, 120), genres: [] };
  let last = direct(base);
  for (let remix = 1; remix < 12; remix++) {
    const e = direct({ ...base, remix });
    assert.notEqual(e.main, last.main);
    assert.deepEqual(direct({ ...base, remix }), e);
    assert.deepEqual(flat(e.scenes.filter((s) => s.kind === "verse" || s.kind === "chorus").flatMap((s) => s.shots)), flat(lyrics.lines));
    last = e;
  }
  const locked = (remix: number) => direct({ ...base, only: "torn", remix });
  assert.equal(locked(1).main, "torn");
  assert.notEqual(locked(1).scenes[1]!.seed, locked(2).scenes[1]!.seed);
});
test("intensity: calm keeps one look and longer phrases, wild cuts faster and changes every chorus", () => {
  const raw = [...song(), ...chorus.map((text, i) => ({ text, start: 70 + i * 4 }))];
  const lyrics = buildLyrics(raw, "x", 120);
  const at = (intensity: Intensity) => direct({ track: track(), lyrics, analysis: buildAnalysis(null, null, lyrics, 120), genres: [], intensity });
  const cuts = (e: Edit) => e.scenes.reduce((a, s) => a + (s.kind === "title" ? 0 : s.shots.length), 0);
  const looks = (e: Edit) => new Set(e.scenes.filter((s) => s.style !== "pulse").map((s) => s.style)).size;
  assert.ok(cuts(at("calm")) < cuts(at("normal")) && cuts(at("normal")) < cuts(at("wild")));
  assert.equal(looks(at("calm")), 1);
  assert.ok(looks(at("normal")) >= 2 && looks(at("normal")) <= 4);
  assert.ok(looks(at("wild")) >= 3);
});
test("settings: saved, per song where it should be, and safe against rubbish", async () => {
  const disk = new Map<string, string>();
  Object.assign(globalThis, {
    localStorage: { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => void disk.set(k, v) },
    matchMedia: () => ({ matches: false }),
  });
  const { Settings } = await import("../src/shell/settings.ts");
  let s = new Settings();
  assert.deepEqual([s.style, s.intensity, s.steady, s.delay("a"), s.remix("a")], ["auto", "normal", false, 0, 0]);
  s.setStyle("neon");
  s.setIntensity("wild");
  s.setSteady(true);
  s.setRemix("a", 2);
  for (let i = 0; i < 3; i++) s.nudge("a", 1);
  s = new Settings();
  assert.deepEqual([s.style, s.intensity, s.steady, s.delay("a"), s.remix("a"), s.delay("b"), s.ownDelay("a")], ["neon", "wild", true, 0.3, 2, 0, true]);
  s.shareDelay("a");
  assert.deepEqual([s.delay("a"), s.delay("b"), s.ownDelay("a"), s.remix("a")], [0.3, 0.3, false, 2]);
  s.nudge("b", -5);
  assert.deepEqual([new Settings().delay("b"), new Settings().delay("a")], [-0.2, 0.3]);
  s.resetDelay("b");
  assert.deepEqual([s.delay("a"), s.delay("b")], [0, 0]);
  for (let i = 0; i < 200; i++) s.nudge("c", 1);
  assert.equal(s.delay("c"), 5);
  for (let i = 0; i < 450; i++) s.setRemix(`song${i}`, 1);
  assert.ok(JSON.parse(disk.get("wordplay:songs")!).length <= 400);
  disk.set("wordplay:songs", "{broken");
  disk.set("wordplay:style", "constructor");
  disk.set("wordplay:delay", "NaN");
  s = new Settings();
  assert.deepEqual([s.style, s.delay("a"), s.remix("a")], ["auto", 0, 0]);
  disk.set("wordplay:songs", '[["a","x",null],[5],null]');
  assert.equal(new Settings().remix("a"), 0);
});

const answer = (o: object = {}) => ({
  note: "A slow burn.", color: "purple", accent: "cover",
  sections: [
    { first_line: 1, style: "rain", energy: 2, is_hook: false },
    { first_line: 3, style: "neon", energy: 5, is_hook: true },
    { first_line: 5, style: "rain", energy: 3, is_hook: false },
    { first_line: 7, style: "neon", energy: 5, is_hook: true },
  ],
  moments: [
    { line: 3, word: "burn", act: "shake", color: "red" },
    { line: 3, word: "moon", act: "none", color: "blue" },
    { line: 4, word: "missing", act: "fall", color: "none" },
  ],
  scenes: [{ first_line: 1, place: "room", show: "person-alone", lost: false }, { first_line: 5, place: "room", show: "boat", lost: false }, { first_line: 7, place: "sea", show: "couple", lost: true }],
  ...o,
});
test("plan: an answer becomes sections that cover every line once, and marked words", () => {
  const lyrics = buildLyrics(song(), "x", 120);
  const p = readPlan(answer(), 8)!;
  assert.deepEqual(p.sections.map((s) => [s.from, s.to, s.style, s.hook]), [[0, 1, "rain", false], [2, 3, "neon", true], [4, 5, "rain", false], [6, 7, "neon", true]]);
  assert.deepEqual([p.color, p.accent, p.sections[1]!.energy], ["purple", undefined, 1]);
  const { lines, found } = markLines(lyrics.lines, p);
  assert.equal(found, 2, "a word that is not in its line is ignored");
  const burn = lines[2]!.words.find((w) => w.text === "burn")!;
  assert.deepEqual([burn.act, burn.icon, burn.hue], ["shake", "fire", 25]);
  assert.ok(burn.weight >= 0.85);
  assert.equal(lyrics.lines[2]!.words[0]!.act, undefined, "the original lyrics are untouched");
});
test("plan: nonsense is refused or repaired, never trusted", () => {
  for (const bad of [null, 5, "hi", [], {}, { sections: "x" }, { sections: [] }, answer({ sections: [{ first_line: 99, style: "rain" }, { first_line: 1, style: "constructor" }] })]) assert.equal(readPlan(bad, 8), null);
  assert.equal(readPlan(answer(), 0), null);
  const p = readPlan(answer({
    note: `x\n\u0000${"y".repeat(900)}`, color: "__proto__",
    sections: [{ first_line: 6, style: "torn", energy: 99 }, { first_line: 3, style: "pixel", energy: "x" }, { first_line: 3, style: "rain", energy: 1 }, null, { first_line: NaN, style: "rain" }],
    moments: [null, { line: 0, word: "a", act: "slam" }, { line: 2, word: "", act: "slam" }, { line: 2, word: "second", act: "explode", picture: "toString", color: "beige" }, { line: 2, word: { a: 1 }, act: "slam" }, ...Array(500).fill({ line: 1, word: "first", act: "slam" })],
  }), 8)!;
  assert.deepEqual(p.sections.map((s) => [s.from, s.to, s.style, s.energy]), [[0, 4, "pixel", 0.5], [5, 7, "torn", 1]]);
  assert.ok(p.note.length <= 140 && !/[\u0000-\u001f]/.test(p.note));
  assert.equal(p.color, undefined);
  assert.ok(p.moments.length <= 80 && p.moments.every((m) => m.word === "first"));
});
test("plan: a hook always gets a look of its own", () => {
  const same = (o: object) => readPlan(answer({ sections: [{ first_line: 1, style: "rain", energy: 2, is_hook: false }, { first_line: 3, style: "rain", energy: 5, is_hook: true }], ...o }), 8)!.sections.map((s) => s.style);
  assert.deepEqual(same({ hook_look: "laser" }), ["rain", "laser"]);
  assert.deepEqual(same({ hook_look: "rain" }), ["rain", "neon"]);
  assert.deepEqual(same({}), ["rain", "neon"]);
  assert.deepEqual(readPlan(answer({ sections: [{ first_line: 1, style: "rain", energy: 2, is_hook: false }] }), 8)!.sections.map((s) => s.style), ["rain"], "no hook, nothing to lift");
});
test("plan: the edit follows it, keeps every word, and gives way to the listener's own choices", () => {
  const lyrics = buildLyrics(song(), "x", 120);
  const plan = readPlan(answer(), 8);
  const base = { track: track(), lyrics, analysis: buildAnalysis(null, null, lyrics, 120), genres: [], plan };
  const sung = (e: Edit) => e.scenes.filter((s) => s.kind === "verse" || s.kind === "chorus");
  const e = direct(base);
  assert.deepEqual(sung(e).map((s) => [s.style, s.kind]), [["rain", "verse"], ["neon", "chorus"], ["rain", "verse"], ["neon", "chorus"]]);
  assert.equal(e.scenes[0]!.style, "rain", "the title card matches the verses");
  assert.deepEqual(flat(sung(e).flatMap((s) => s.shots)), flat(lyrics.lines));
  for (let i = 1; i < e.scenes.length; i++) near(e.scenes[i]!.start, e.scenes[i - 1]!.end, 1e-3);
  assert.ok(sung(e)[1]!.energy! > sung(e)[0]!.energy!);
  assert.ok(sung(direct({ ...base, only: "torn" })).every((s) => s.style === "torn"));
  assert.equal(new Set(sung(direct({ ...base, intensity: "calm" })).map((s) => s.style)).size, 1);
  const remix = direct({ ...base, remix: 1 });
  assert.ok(sung(remix).flatMap((s) => s.shots).flatMap((s) => s.words).some((w) => w.act === "shake"), "a remix keeps the marked words");
  assert.notDeepEqual(sung(remix).map((s) => s.style), sung(e).map((s) => s.style));
});
test("plan: the format sent to Claude is strict and matches what is read back", () => {
  const walk = (s: any): void => {
    if (s.type === "object") {
      assert.equal(s.additionalProperties, false);
      assert.deepEqual([...s.required].sort(), Object.keys(s.properties).sort());
      Object.values(s.properties).forEach(walk);
    } else if (s.type === "array") walk(s.items);
    // The API rejects these in a schema.
    for (const k of ["minimum", "maximum", "minLength", "maxLength", "minItems", "maxItems", "nullable"]) assert.ok(!(k in s), k);
  };
  walk(PLAN_SCHEMA);
  const { style } = PLAN_SCHEMA.properties.sections.items.properties;
  assert.deepEqual([...style.enum], [...LYRIC_STYLES]);
});
test("acting: every act gives sane numbers for any word, at any time", () => {
  for (const act of ACTS) {
    const w = { text: "hello", start: 5, end: 5.4, weight: 1, echo: false, act };
    for (let t = 5; t < 9; t += 0.05) {
      for (let i = 0; i < 5; i++) {
        const p = actPose({ t, motion: 1.8, steady: false } as any, w, i, 5);
        for (const v of Object.values(p)) assert.ok(Number.isFinite(v) && Math.abs(v as number) < 12, `${act} at ${t}: ${JSON.stringify(p)}`);
        assert.ok((p.alpha ?? 1) >= 0 && (p.scale ?? 1) > 0);
      }
    }
    // It stays readable for the first moment, whatever happens after.
    const early = actPose({ t: 5.35, motion: 1, steady: false } as any, w, 2, 5);
    assert.ok((early.alpha ?? 1) > 0.5 && Math.abs(early.y ?? 0) < 0.6, act);
  }
});
test("AI settings: request text, whose key it is, saved plans, old secrets removed, damaged storage", async () => {
  const disk = new Map<string, string>([["wordplay:ai-key", "sk-ant-old"], ["wordplay:ai-spent", "[]"]]);
  Object.assign(globalThis, { __VERSION__: "test", localStorage: { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => void disk.set(k, v), removeItem: (k: string) => void disk.delete(k) } });
  const { Director, describe, notes, readKey } = await import("../src/shell/ai.ts");
  const lyrics = buildLyrics([...song(), { text: "last one (fading out)", start: 90 }], "x", 120);
  const text = describe({ track: track(), lyrics, analysis: buildAnalysis(null, { tempo: 97, energy: 0.4 }, lyrics, 120), genres: ["soul"], recent: ["neon"] });
  assert.match(text, /^1 \[0:10\] first line goes here$/m);
  assert.match(text, /^9 \[1:30\] last one \(fading\) \(out\)$/m);
  assert.match(text, /Tempo: 97 bpm/);
  assert.doesNotMatch(text, /undefined|NaN|null/);

  assert.deepEqual(readKey(` gsk_${"a1B2".repeat(13)} `), { service: "groq" });
  assert.deepEqual(readKey(`AIza${"b-_C".repeat(9)}`), { service: "gemini" });
  assert.deepEqual(readKey(`AQ.Ab8${"x_-9".repeat(10)}`), { service: "gemini" });
  const problem = (k: string) => (readKey(k) as { problem: string }).problem;
  assert.match(problem("xai-abcdefghijklmnopqrstuvwxyz"), /Groq, with a q/);
  assert.match(problem("sk-ant-api03-abcdefghijklmnop"), /paid service/);
  for (const k of ["", "hello", "gsk_", "AIza short"]) assert.match(problem(k), /does not look like/);

  const { waitIn } = (await import("../src/shell/ai.ts")).forTests;
  assert.equal(waitIn({ message: "Please try again in 7.66s. Need more?" }), 7.66);
  assert.equal(waitIn({ message: "Please retry in 1h2m3s." }), 3723);
  assert.equal(waitIn({ message: "try again in 450ms" }), 0);
  assert.equal(waitIn({ details: [{ retryDelay: "31s" }] }), 31);
  assert.equal(waitIn(null), 0);

  let d = new Director();
  assert.deepEqual([d.on, d.key, d.service, d.resting], [false, "", null, false], "off, with no key, until asked for");
  assert.deepEqual([...disk.keys()], [], "the key from the paid version is gone");
  d.setKey(`gsk_${"a".repeat(40)}`);
  assert.equal(new Director().service, "groq");
  d.setKey("");
  assert.equal(disk.has("wordplay:ai-free-key"), false);

  const plan = readPlan(answer(), lyrics.lines.length)!;
  d.save(track(), lyrics, { plan, model: "test-model" });
  d = new Director();
  assert.deepEqual(d.saved(track(), lyrics), plan, "a saved plan comes back exactly");
  assert.equal(d.author(track(), lyrics), "test-model");
  assert.equal(d.saved(track(), buildLyrics(song().slice(1), "x", 120)), null, "different lyrics need a new plan");
  assert.match(notes(track(), lyrics, plan, "test-model"), /test-model[\s\S]*Lines 3 to 4: Neon night, energy 5, hook/);
  for (let i = 0; i < 320; i++) d.save(track({ id: `s${i}` }), lyrics, { plan, model: "m" });
  assert.ok(JSON.parse(disk.get("wordplay:scenes")!).length <= 300);
  disk.set("wordplay:scenes", "{oops");
  disk.set("wordplay:ai-model", "toString");
  assert.equal(new Director().saved(track(), lyrics), null);
});

test("beats: real data first, then known tempo, then a guess", () => {
  const beats = Array.from({ length: 40 }, (_, i) => ({ start: i * 0.5 }));
  const a = buildAnalysis({ beats, bars: [{ start: 0 }, { start: 2 }], segments: [{ start: 1, loudness_max: -4, loudness_max_time: 0 }] }, null, null, 20);
  assert.equal(a.source, "analysis");
  near(a.tempo, 120, 0.5);
  near(pulseAt(a, 2), 1);
  near(pulseAt(a, 0.5), 0.6);
  assert.ok(pulseAt(a, 2.4) < 0.1 && pulseAt(a, -1) === 0);
  assert.ok(loudAt(a, 1) > 0.8);
  assert.equal(buildAnalysis(null, { tempo: 90 }, null, 20).source, "tempo");
  assert.equal(buildAnalysis({ beats: "?" }, { tempo: "x" }, null, 20).source, "guess");
});
test("tempo guess lands on the grid the words were sung on", () => {
  const b = 60 / 96;
  const raw: RawLine[] = Array.from({ length: 12 }, (_, i) => {
    const at = 4 + i * 4 * b;
    const steps = i % 2 ? [0, 0.5, 1, 2, 2.5] : [0, 1, 1.5, 2, 3];
    return { text: "one two three four five", start: at, words: steps.map((s, k) => ({ text: ["one ", "two ", "three ", "four ", "five"][k]!, start: at + s * b })) };
  });
  const got = guessTempo(buildLyrics(raw, "x", 60));
  assert.ok([96, 48, 192].some((x) => Math.abs(got - x) <= 2), String(got));
});

test("colours stay on screen and the palette finds the cover's hues", () => {
  for (let h = 0; h < 360; h += 15) for (const c of [lch(0.5, 0.3, h), lch(0.95, 0.3, h), loud(h), lch(0.2, 0.05, night(h))]) assert.ok(c.every((v) => v >= 0 && v <= 1));
  const px = (list: number[][]) => new Uint8ClampedArray(list.flatMap((p) => [...p, 255]));
  const p = paletteFromPixels(px([...Array(60).fill([220, 30, 30]), ...Array(30).fill([30, 60, 220])]), 1);
  assert.ok(p.h1 > 10 && p.h1 < 45, String(p.h1));
  assert.ok(p.h2 > 245 && p.h2 < 285, String(p.h2));
  const grey = paletteFromPixels(px(Array(50).fill([90, 90, 90])), 1);
  assert.ok(grey.mono && grey.vivid < 0.2, "a grey cover stays grey");
});
test("placement maths: rotations are right-handed and random is repeatable", () => {
  const [x, y] = Xf.id.t(1, 0).rz(Math.PI / 2).point(1, 0);
  near(x, 1);
  near(y, 1);
  const z = Xf.id.ry(Math.PI / 2).point(1, 0);
  near(z[2], -1);
  assert.equal(rand(5, 9), rand(5, 9));
  const avg = Array.from({ length: 4000 }, (_, i) => rand(77, i)).reduce((a, b) => a + b) / 4000;
  assert.ok(Math.abs(avg - 0.5) < 0.03, String(avg));
});
