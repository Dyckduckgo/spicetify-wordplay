// Runs the real plugin file against the fake Spotify page. Groups run side by side.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join } from "node:path";
import { build } from "esbuild";
const { chromium } = createRequire("/")("playwright");
const root = new URL("..", import.meta.url).pathname;
const type = { html: "text/html; charset=utf-8", js: "text/javascript" };
const srv = createServer(async (q, r) => {
  try {
    const p = new URL(q.url, "http://x").pathname;
    const b = await readFile(join(root, p));
    r.setHeader("content-type", type[p.split(".").pop()] ?? "application/octet-stream");
    r.end(b);
  } catch {
    r.statusCode = 404;
    r.end();
  }
}).listen(0);
const base = `http://localhost:${srv.address().port}/dev/index.html`;
const bench = (await build({ absWorkingDir: root, entryPoints: ["dev/bench.ts"], bundle: true, write: false, format: "iife", loader: { ".woff2": "binary", ".css": "text" }, define: { __VERSION__: '"test"' } })).outputFiles[0].text;
const browser = await chromium.launch();
// `node test/browser.mjs flashes menu` runs only the groups whose names contain one of those words.
const only = process.argv.slice(2);
const results = [];
// A few at a time: each page draws in software here, and too many at once starve each other.
const lanes = { heavy: { free: 4, queue: [] }, light: { free: 6, queue: [] } };
const group = async (name, fn, { expect = null, light = false, ...opts } = {}) => {
  if (only.length && !only.some((w) => name.includes(w))) return;
  const lane = lanes[light ? "light" : "heavy"];
  if (lane.free > 0) lane.free--;
  else await new Promise((r) => lane.queue.push(r));
  const from = performance.now();
  const ctx = await browser.newContext({ viewport: light ? { width: 640, height: 420 } : { width: 820, height: 480 }, ...opts });
  const page = await ctx.newPage();
  const noise = [];
  page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && !/GPU stall|GL Driver|favicon|404/.test(m.text()) && noise.push(m.text()));
  page.setDefaultTimeout(12000);
  page.on("pageerror", (e) => noise.push(e.message));
  try {
    await fn(page);
    assert.deepEqual(noise.filter((n) => !expect?.test(n)), [], "console should be clean");
    results.push(`ok   ${name}`);
  } catch (e) {
    results.push(`FAIL ${name}\n     ${String(e.stack ?? e).split("\n").slice(0, 9).join("\n     ")}`);
    process.exitCode = 1;
  }
  await ctx.close();
  results[results.length - 1] += ` (${((performance.now() - from) / 1000).toFixed(1)} s)`;
  if (lane.queue.length) lane.queue.shift()();
  else lane.free++;
};
const ready = (page) => page.waitForSelector(".wp[data-sync]", { timeout: 15000 });
/** Clicks the way a person does: move the mouse there first, which wakes the hidden controls. */
const press = async (page, sel) => {
  const b = await page.locator(sel).boundingBox();
  await page.mouse.move(b.x + b.width / 2 - 3, b.y + b.height / 2);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.up();
};
const button = 'button[title="Wordplay"]';
/** How many different colours the visible canvas has, from a real screenshot. */
const colours = async (page, sel = ".wp-canvas") => {
  const png = (await page.locator(sel).screenshot()).toString("base64");
  return page.evaluate(async (b) => {
    const i = new Image();
    i.src = `data:image/png;base64,${b}`;
    await i.decode();
    const c = document.createElement("canvas");
    c.width = c.height = 40;
    const x = c.getContext("2d");
    x.drawImage(i, 0, 0, 40, 40);
    const d = x.getImageData(0, 0, 40, 40).data;
    return new Set(Array.from({ length: 1600 }, (_, k) => `${d[k * 4] >> 4},${d[k * 4 + 1] >> 4},${d[k * 4 + 2] >> 4}`)).size;
  }, png);
};

const ALL = ["blocks", "tower", "tunnel", "doodle", "cutout", "rain", "neon", "laser", "torn", "petals", "pixel", "story", "stardust", "comic", "portrait"];
const frames = (key, styles, sizes, o = {}) => group(`draws without graphics errors: ${key}, ${styles.join(" ")}`, async (page) => {
  await page.goto(`${base}?fresh&paused&song=${key}`);
  await page.addScriptTag({ content: bench });
  const out = await page.evaluate(async ([k, list, dims, opt]) => {
    const bad = [];
    let n = 0;
    const cost = [];
    for (const style of list) {
      for (const [w, h] of dims) {
        const b = await window.bench(k, style, w, h, opt);
        for (let t = 0; t < 95; t += 1.37) {
          const a = performance.now();
          b.draw(t);
          cost.push(performance.now() - a);
          n++;
        }
        const e = b.error();
        if (e) bad.push(`${style} ${w}x${h}: GL error ${e}`);
        b.done();
      }
    }
    cost.sort((a, z) => a - z);
    return { bad, n, mid: cost[cost.length >> 1], late: cost[Math.floor(cost.length * 0.95)] };
  }, [key, styles, sizes, o]);
  assert.deepEqual(out.bad, []);
  assert.equal(out.n, styles.length * sizes.length * 70);
  results.push(`     ${out.n} frames, ${out.mid.toFixed(1)} ms of script time in the middle, ${out.late.toFixed(1)} ms at the 95th percentile`);
});
/** Story mode has far more to draw than one song shows, so every thing is drawn in every place it can be in. */
const things = () => group("story: every thing in every place it belongs draws without graphics errors", async (page) => {
  await page.goto(`${base}?fresh&paused`);
  await page.addScriptTag({ content: bench });
  const out = await page.evaluate(async () => {
    const all = window.things.flatMap(([thing, places]) => places.map((place) => ({ thing, place })));
    const b = await window.bench("comet", "story", 200, 120);
    const shot = b.edit.scenes.find((x) => x.shots.length).shots[0];
    const bad = [];
    all.forEach(({ thing, place }, i) => {
      const tableau = { place, cast: [{ thing, gone: i % 3 === 0, at: 0.3 }], start: 0, end: 90, seed: i * 7919 };
      b.edit.scenes.splice(0, 99, { style: "story", start: 0, end: 95, kind: "verse", seed: i, shots: [{ ...shot, start: 0, end: 90, tableau }] });
      b.draw(1.6);
      if (b.error()) bad.push(`${thing} in ${place}`);
    });
    b.done();
    return { bad, n: all.length };
  });
  assert.deepEqual(out.bad, []);
  assert.ok(out.n > 250);
});
/** Counts brightness swings the way the photosensitivity guideline does: pairs of opposite jumps of 10% or more. */
const flashes = (styles) => group(`flashes stay within three a second: ${styles.join(" ")}`, async (page) => {
  await page.goto(`${base}?fresh&paused`);
  await page.addScriptTag({ content: bench });
  const out = await page.evaluate(async (list) => {
    /** Flashes a second over at least a quarter of the screen. `lum` is frames of 96 patches, 30 frames a second. */
    const count = (lum) => {
      const turns = Array.from({ length: 96 }, (_, i) => {
        const at = [];
        let ref = lum[0][i];
        let dir = 0;
        for (let f = 1; f < lum.length; f++) {
          const v = lum[f][i];
          if ((dir > 0 && v > ref) || (dir < 0 && v < ref)) ref = v;
          else if (Math.abs(v - ref) >= 0.1 && Math.min(v, ref) < 0.8) {
            dir = Math.sign(v - ref);
            ref = v;
            at.push([f, dir]);
          }
        }
        return at;
      });
      // One flash: a quarter of the screen turns together, and those same patches then turn back together.
      let worst = 0;
      for (let from = 0; from + 30 <= lum.length; from += 2) {
        for (const first of [1, -1]) {
          let group = new Map(turns.map((_, p) => [p, from - 1]));
          let way = first;
          let swings = 0;
          for (let f = from; f < from + 30; f++) {
            const next = new Map();
            for (const [p, after] of group) {
              const k = turns[p].find(([at, d]) => d === way && at > after && at >= f && at < f + 4);
              if (k) next.set(p, k[0]);
            }
            if (next.size < 24) continue;
            group = next;
            way = -way;
            swings++;
          }
          worst = Math.max(worst, Math.floor(swings / 2));
        }
      }
      return worst;
    };
    // Prove the counter works before trusting it: a 5-a-second strobe, the same on a tenth of the screen, a slow fade, and a bright shape sweeping past.
    const fake = (fn) => Array.from({ length: 90 }, (_, f) => Array.from({ length: 96 }, (_, i) => fn(f, i)));
    const strobe = (f) => (f % 6 < 3 ? 0.9 : 0.05);
    const moving = (f, i) => ((i + f * 5) % 96 < 40 ? 0.9 : 0.05);
    const control = [count(fake(strobe)), count(fake((f, i) => (i < 10 ? strobe(f) : 0.2))), count(fake((f) => f / 90)), count(fake(moving))];
    const res = [];
    // The harshest thing a plan can do: every line in a new colour, every key word slamming, and story mode jumping between dark and glaring places.
    const jumps = [["night", "lightning"], ["heaven", "person-praying"], ["stage", "disco-ball"], ["snow", "house"], ["city", "fireworks"], ["storm", "lightning"], ["stage", "disco-ball"], ["night", "fireworks"]];
    const plan = { note: "x", scenes: jumps.map(([place, show], i) => ({ first_line: i + 1, place, show, lost: false })), sections: [{ first_line: 1, style: "blocks", energy: 5, is_hook: false }], moments: ["dollar", "avenue", "crown", "tower", "comets", "burn", "hands", "speakers"].map((word, i) => ({ line: i + 1, word, act: "slam", color: i % 2 ? "gold" : "blue" })) };
    for (const style of list) {
      for (const steady of [false, true]) {
        const b = await window.bench("comet", style, 240, 150, { intensity: "wild", steady, plan, grade: "acid" });
        const small = document.createElement("canvas");
        small.width = 12;
        small.height = 8;
        const x = small.getContext("2d", { willReadFrequently: true });
        const lum = [];
        // Verse into chorus, at 128 beats a minute.
        for (let t = 13.2; t < 18.2; t += 1 / 30) {
          x.drawImage(b.frame(t), 0, 0, 12, 8);
          const d = x.getImageData(0, 0, 12, 8).data;
          lum.push(Array.from({ length: 96 }, (_, i) => {
            const c = [0, 1, 2].map((j) => (d[i * 4 + j] / 255) ** 2.2);
            return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
          }));
        }
        b.done();
        res.push([style, steady, count(lum)]);
      }
    }
    return { res, control };
  }, styles);
  assert.ok(out.control[0] >= 4 && out.control[1] === 0 && out.control[2] === 0 && out.control[3] <= 1, `the counter itself is off: ${out.control}`);
  results.push(`     flashes a second at most (normal / reduced): ${styles.map((s) => `${s} ${out.res.filter((r) => r[0] === s).map((r) => r[2]).join("/")}`).join(", ")}`);
  for (const [style, steady, worst] of out.res) assert.ok(worst <= (steady ? 1 : 3), `${style}${steady ? " with reduced flashing" : ""}: ${worst} a second`);
});

const GEMINI = "AIzaMadeUpKeyForTestsMadeUpKeyForTests0";
const GROQ = "gsk_MadeUpKeyForTestsMadeUpKeyForTestsMadeUpKeyForTe";
const PLAN = {
  note: "Paper comets as teenage bravado.", color: "teal", accent: "gold",
  sections: [{ first_line: 1, style: "tower", energy: 3, is_hook: false }, { first_line: 5, style: "torn", energy: 5, is_hook: true }],
  moments: [{ line: 1, word: "dollar", act: "spin", color: "none" }, { line: 5, word: "comets", act: "fall", color: "blue" }],
};
const send = (status, body, headers = {}) => ({ status, headers: { "access-control-allow-origin": "*", "access-control-expose-headers": "retry-after", "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const plan = (text = JSON.stringify(PLAN), finish_reason = "stop") => send(200, { choices: [{ message: { content: text }, finish_reason }] });
/** Google sends errors in a list. */
const geminiError = (code, status, message = "no") => send(code, [{ error: { code, status, message } }]);
/** Stands in for both services. Returns what was asked. */
const service = async (page, answer = () => plan()) => {
  const asked = [];
  for (const host of ["generativelanguage.googleapis.com", "api.groq.com"]) {
    await page.route(`https://${host}/**`, async (route) => {
      const q = route.request();
      if (q.method() === "OPTIONS") return route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type" } });
      const body = q.postDataJSON();
      const item = { host, url: q.url(), headers: q.headers(), body, model: body.model, strict: !!body.response_format?.json_schema, song: body.messages[1].content };
      asked.push(item);
      await route.fulfill(answer(item, asked.length));
    });
  }
  return asked;
};
const withKey = (page, extra = {}) => page.addInitScript(([k, x]) => {
  if (localStorage.getItem("seeded")) return;
  for (const [a, b] of Object.entries({ seeded: "1", "wordplay:ai": "1", "wordplay:ai-free-key": k, "wordplay:on": "1", ...x })) if (b) localStorage.setItem(a, b);
}, [extra.key ?? GEMINI, { ...extra, key: undefined }]);
const idea = (page, re) => page.waitForFunction((r) => new RegExp(r).test(document.querySelector(".wp-idea")?.textContent ?? ""), re.source);
// These mostly wait for Claude's five-second delay, so more of them fit side by side.
const lightly = (name, fn, o = {}) => group(name, fn, { light: true, ...o });
const directorGroups = () => [
  lightly("AI director: off by default, takes a free key, then plans, applies and remembers", async (page) => {
    const asked = await service(page);
    const said = [];
    page.on("console", (m) => said.push(m.text()));
    await page.goto(`${base}?fresh&t=9`);
    await page.click(button);
    await ready(page);
    await press(page, "[data-do=menu]");
    assert.equal(await page.isVisible(".wp-ai"), false);
    await page.locator("[data-ai=on]").click();
    assert.equal(await page.isVisible(".wp-setup"), true);
    const typeKey = async (k) => {
      await page.locator(".wp-setup input").fill(k);
      await page.locator(".wp-setup button").click();
    };
    await typeKey("hello");
    assert.match(await page.textContent(".wp-keymsg"), /does not look like/);
    await typeKey("xai-abcdefghijklmnopqrstuvwxyz0123456789");
    assert.match(await page.textContent(".wp-keymsg"), /no free plan/);
    assert.equal(asked.length, 0);
    await typeKey(GEMINI);
    assert.equal(await page.isVisible(".wp-ready"), true);
    await idea(page, /Paper comets as teenage bravado/);
    assert.equal(asked.length, 1);
    assert.equal(asked[0].model, "gemini-3.5-flash-lite");
    assert.equal(asked[0].headers.authorization, `Bearer ${GEMINI}`);
    assert.ok(!asked[0].url.includes(GEMINI), "the key is not in the address");
    assert.match(asked[0].song, /^1 \[0:07\] Started with a dollar/m);
    assert.match(await page.textContent(".wp-by"), /Planned by gemini-3.5-flash-lite/);
    assert.equal(await page.textContent(".wp-name"), "Directed by AI");
    assert.ok(!said.join("\n").includes(GEMINI) && !(await page.content()).includes(GEMINI), "the key is never shown or logged");
    await page.goto(`${base}?t=9`);
    await ready(page);
    assert.equal(await page.textContent(".wp-name"), "Directed by AI", "the saved plan is there from the start");
    await page.waitForTimeout(6300);
    assert.equal(asked.length, 1, "a planned song uses no more of the free limit");
    await press(page, "[data-do=menu]");
    await page.locator("[data-ai=forget]").click();
    assert.equal(await page.evaluate(() => localStorage.getItem("wordplay:ai-free-key")), null);
    await typeKey(GROQ);
    await page.locator("[data-ai=again]").click();
    await page.waitForFunction(() => /gpt-oss/.test(document.querySelector(".wp-by").textContent));
    assert.equal(asked[1].host, "api.groq.com");
    assert.equal(asked[1].headers.authorization, `Bearer ${GROQ}`);
  }),
  lightly("AI director: skipping uses nothing, and the next song is planned near the end", async (page) => {
    const asked = await service(page);
    await withKey(page);
    await page.goto(`${base}?song=comet`);
    await ready(page);
    for (const k of ["lemon", "tide", "comet"]) {
      await page.waitForTimeout(700);
      await page.evaluate((x) => fake.load(x), k);
    }
    await page.waitForTimeout(3000);
    assert.equal(asked.length, 0);
    await idea(page, /teenage bravado/);
    const titles = () => asked.map((a) => a.song.match(/Title: (.*)/)[1]);
    assert.deepEqual(titles(), ["Paper Comets"]);
    await page.evaluate(() => fake.seek(70));
    await page.waitForFunction(() => localStorage.getItem("wordplay:scenes")?.split("sections").length === 3);
    assert.deepEqual(titles(), ["Paper Comets", "Slow Tide (Demo)"]);
  }),
  lightly("AI director: retired models are skipped, and the one that works is remembered", async (page) => {
    const asked = await service(page, (q) => (/3\.5/.test(q.model) ? geminiError(404, "NOT_FOUND") : plan()));
    await withKey(page);
    await page.goto(`${base}?song=comet`);
    await idea(page, /teenage bravado/);
    assert.deepEqual(asked.map((a) => a.model), ["gemini-3.5-flash-lite", "gemini-flash-lite-latest"]);
    await page.evaluate(() => fake.load("lemon"));
    await page.waitForFunction(() => localStorage.getItem("wordplay:scenes")?.split("sections").length === 3);
    assert.equal(asked[2].model, "gemini-flash-lite-latest");
  }, { expect: /404/ }),
  lightly("AI director: an answer rejected over one bad value is still used", async (page) => {
    const nearly = { ...PLAN, moments: [...PLAN.moments, { line: 2, word: "avenue", act: "explode", color: "none" }] };
    const asked = await service(page, () => send(400, { error: { code: "json_validate_failed", type: "invalid_request_error", message: "no", failed_generation: JSON.stringify(nearly) } }));
    await withKey(page, { key: GROQ });
    await page.goto(`${base}?song=comet`);
    await idea(page, /teenage bravado/);
    assert.equal(asked.length, 1);
  }, { expect: /400/ }),
  lightly("AI director: a busy model is passed over for this song only", async (page) => {
    const asked = await service(page, (q, n) => (n === 1 ? geminiError(503, "UNAVAILABLE") : plan()));
    await withKey(page);
    await page.goto(`${base}?song=comet`);
    await idea(page, /teenage bravado/);
    await page.evaluate(() => fake.load("lemon"));
    await page.waitForFunction(() => localStorage.getItem("wordplay:scenes")?.split("sections").length === 3);
    assert.deepEqual(asked.map((a) => a.model), ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.5-flash-lite"]);
  }, { expect: /503/ }),
  lightly("AI director: a model that cannot keep the strict format gets one looser try", async (page) => {
    const asked = await service(page, (q) => (q.strict ? send(400, { error: { code: "json_validate_failed", type: "invalid_request_error" } }) : plan(`Here you go:\n\`\`\`json\n${JSON.stringify(PLAN)}\n\`\`\``)));
    await withKey(page, { key: GROQ });
    await page.goto(`${base}?song=comet`);
    await idea(page, /teenage bravado/);
    assert.deepEqual(asked.map((a) => [a.model, a.strict]), [["openai/gpt-oss-120b", true], ["openai/gpt-oss-120b", false]]);
    assert.match(asked[1].body.messages[0].content, /JSON Schema/);
  }, { expect: /400/ }),
  lightly("AI director: a short break is waited out, then the song is planned", async (page) => {
    const asked = await service(page, (q, n) => (n === 1 ? send(429, { error: { code: "rate_limit_exceeded", message: "Rate limit reached. Please try again in 2.4s." } }) : plan()));
    await withKey(page, { key: GROQ });
    await page.goto(`${base}?song=comet`);
    await idea(page, /short break/);
    await idea(page, /teenage bravado/);
    assert.equal(asked.length, 2);
  }, { expect: /429/ }),
  ...[
    ["a rejected key", () => geminiError(400, "INVALID_ARGUMENT", "Please pass a valid API key"), /did not accept this key/, 1],
    ["a used-up daily limit", () => geminiError(429, "RESOURCE_EXHAUSTED", "You exceeded your current quota. Please retry in 7h12m3.2s."), /limit is used up/, 1],
    ["a blocked country", () => geminiError(400, "FAILED_PRECONDITION"), /try a free Groq key/, 1],
    ["a refusal", () => plan("", "content_filter: PROHIBITED_CONTENT"), /declined to plan/, 1],
    ["nonsense twice", () => plan("I would rather not"), /could not be used/, 2],
    ["an outage", () => geminiError(503, "UNAVAILABLE"), /busy right now/, 4],
    ["every model retired", () => geminiError(404, "NOT_FOUND"), /Look for an update/, 4],
  ].map(([what, answer, says, tries]) =>
    lightly(`AI director: ${what} falls back to the rules and does not hammer the service`, async (page) => {
      const asked = await service(page, answer);
      await withKey(page);
      await page.goto(`${base}?song=comet&t=8`);
      await ready(page);
      const before = await page.textContent(".wp-name");
      await idea(page, says);
      await page.waitForTimeout(2500);
      assert.equal(asked.length, tries);
      assert.equal(await page.textContent(".wp-name"), before);
      assert.ok((await colours(page)) > 8);
    }, { expect: /4\d\d|503/ }),
  ),
];
await Promise.all(directorGroups());
await Promise.all([
  group("button turns it on and off, and off leaves nothing behind", async (page) => {
    await page.goto(`${base}?fresh&t=8`);
    await page.waitForSelector(button);
    assert.equal(await page.locator(".wp").count(), 0, "starts off");
    const before = await page.evaluate(() => {
      window.frames_ = 0;
      const raf = window.requestAnimationFrame;
      window.requestAnimationFrame = (f) => (window.frames_++, raf(f));
      return fake.calls.length;
    });
    assert.equal(before, 0, "no requests while off");
    await page.click(button);
    await ready(page);
    assert.equal(await page.evaluate(() => document.querySelector(".wp").parentElement.className), "Root__main-view");
    assert.equal(await page.getAttribute(button, "aria-pressed"), "true");
    assert.ok((await colours(page)) > 8, "canvas shows a picture");
    await page.click(button);
    assert.equal(await page.locator(".wp, .wp-canvas").count(), 0);
    assert.equal(await page.evaluate(() => fake.listeners.size), 0, "page listener removed");
    const n = await page.evaluate(() => window.frames_);
    await page.waitForTimeout(700);
    assert.equal(await page.evaluate(() => window.frames_), n, "no frames drawn while off");
    assert.equal(await page.evaluate(() => document.querySelector(".Root__main-view").style.position), "");
  }),
  group("loaded late and twice, as the Marketplace does: one button, one hello", async (page) => {
    await page.goto(`${base}?fresh`);
    await page.waitForSelector(button);
    assert.match(await page.evaluate(() => fake.told.join("|")), /^Wordplay is ready[^|]*$/);
    await page.evaluate(() => new Promise((done) => {
      const s = document.createElement("script");
      s.defer = true;
      s.src = `../dist/wordplay.js?time=${Date.now()}`;
      s.onload = done;
      document.body.append(s);
    }));
    await page.waitForTimeout(600);
    assert.equal(await page.locator(button).count(), 1);
    await page.goto(base);
    await page.waitForSelector(button);
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => fake.told.length), 0, "it does not greet people twice");
  }),
  group("remembers being on, and steps aside when you open another page", async (page) => {
    await page.goto(`${base}?fresh`);
    await page.click(button);
    await ready(page);
    await page.goto(base);
    await page.waitForSelector(".wp", { timeout: 8000 });
    await page.evaluate(() => fake.navigate());
    assert.equal(await page.locator(".wp").count(), 1, "ignores Spotify settling at startup");
    await page.mouse.click(120, 300);
    await page.evaluate(() => fake.navigate());
    assert.equal(await page.locator(".wp").count(), 0, "steps aside once the person navigates");
    await page.goto(base);
    await page.waitForSelector(button);
    await page.waitForTimeout(500);
    assert.equal(await page.locator(".wp").count(), 0, "stays off after being turned off");
  }),
  group("song changes: new edit, next song prepared, late answers ignored", async (page) => {
    await page.goto(`${base}?fresh&song=comet`);
    await page.click(button);
    await ready(page);
    await page.waitForFunction(() => fake.calls.some((c) => c.includes("Slow+Tide")));
    await page.evaluate(() => (fake.load("lemon"), fake.load("tide"), fake.load("mono")));
    await page.waitForSelector(".wp-note.on");
    assert.match(await page.textContent(".wp-note"), /No synced lyrics/);
    assert.equal(await page.textContent(".wp-name"), "Auto");
    await page.waitForTimeout(400);
    assert.equal(await page.textContent(".wp-name"), "Auto", "older songs must not take over");
    await page.evaluate(() => fake.load("lemon"));
    await page.waitForFunction(() => document.querySelector(".wp-name").textContent.startsWith("Auto: "));
  }),
  group("menu: style, intensity and flashing apply at once and are remembered", async (page) => {
    await page.goto(`${base}?fresh&t=9`);
    await page.click(button);
    await ready(page);
    await press(page, "[data-do=menu]");
    assert.equal(await page.locator("[data-style]").count(), 16);
    await press(page, "[data-style=tower]");
    assert.equal(await page.textContent(".wp-name"), "Word tower");
    assert.equal(await page.locator(".wp-menu.open").count(), 1, "stays open to try more");
    await press(page, "[data-style=neon]");
    await page.locator("[data-intensity=wild]").click();
    await page.locator("[data-do=steady]").click();
    assert.match(await page.textContent(".wp-info"), /LRCLIB, word by word.*real beats from Spotify, 128 bpm/);
    await page.goto(base);
    await ready(page);
    assert.equal(await page.textContent(".wp-name"), "Neon night");
    await press(page, "[data-do=menu]");
    assert.equal(await page.getAttribute("[data-intensity=wild]", "aria-pressed"), "true");
    assert.equal(await page.getAttribute("[data-do=steady]", "aria-checked"), "true");
    await page.keyboard.press("Escape");
    assert.equal(await page.locator(".wp-menu.open").count(), 0);
    await press(page, "[data-do=menu]");
    await page.mouse.click(300, 380);
    assert.equal(await page.locator(".wp-menu.open").count(), 0, "a click outside closes it");
  }),
  group("remix changes this song only, survives a restart, and can be undone", async (page) => {
    await page.goto(`${base}?fresh&t=9`);
    await page.click(button);
    await ready(page);
    const first = await page.textContent(".wp-name");
    await press(page, "[data-do=remix]");
    const second = await page.textContent(".wp-name");
    assert.notEqual(second, first);
    assert.match(await page.textContent(".wp-note"), /^Version 2: /);
    await page.goto(base);
    await ready(page);
    assert.equal(await page.textContent(".wp-name"), second);
    await press(page, "[data-do=menu]");
    await page.locator("[data-do=original]").click();
    assert.equal(await page.textContent(".wp-name"), first);
    assert.equal(await page.isVisible(".wp-ver"), false);
    await page.evaluate(() => fake.load("mono"));
    await page.waitForSelector(".wp[data-sync=none]");
    await press(page, "[data-do=remix]");
    assert.match(await page.textContent(".wp-note"), /needs synced lyrics/);
  }),
  group("lyrics timing: per song, then for all songs, then reset", async (page) => {
    await page.goto(`${base}?fresh&t=9`);
    await page.click(button);
    await ready(page);
    await press(page, "[data-do=menu]");
    assert.equal(await page.textContent(".wp-time output"), "In time");
    for (let i = 0; i < 3; i++) await page.locator("[data-nudge='1']").click();
    assert.equal(await page.textContent(".wp-time output"), "+0.3 s");
    await page.evaluate(() => fake.load("lemon"));
    await page.waitForFunction(() => document.querySelector(".wp-time output").textContent === "In time");
    await page.evaluate(() => fake.load("comet"));
    await page.waitForFunction(() => document.querySelector(".wp-time output").textContent === "+0.3 s");
    await page.locator("[data-do=share]").click();
    await page.evaluate(() => fake.load("lemon"));
    await page.waitForTimeout(300);
    assert.equal(await page.textContent(".wp-time output"), "+0.3 s");
    assert.equal(await page.isVisible("[data-do=share]"), false);
    await page.locator("[data-do=unshift]").click();
    assert.equal(await page.textContent(".wp-time output"), "In time");
  }),
  group("timing moves the words and leaves the beat alone", async (page) => {
    await page.goto(`${base}?fresh&paused`);
    await page.addScriptTag({ content: bench });
    const same = await page.evaluate(async () => {
      const at = async (style, t, delay) => {
        const b = await window.bench("comet", style, 200, 120, { delay });
        b.draw(t - 0.02);
        const j = b.jpeg(t);
        b.done();
        return j;
      };
      // Doodle's page ignores the beat apart from the camera, so half a beat bar apart it must match exactly.
      const bar = (60 / 128) * 4;
      return { moved: (await at("doodle", 9 + bar, bar)) === (await at("doodle", 9, 0)), still: (await at("doodle", 9, 0.5)) !== (await at("doodle", 9, 0)) };
    });
    assert.deepEqual(same, { moved: true, still: true });
  }),
  group("artist: the picture comes from Spotify once, and the menu says what the song was taken for", async (page) => {
    let asked = 0;
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
    await page.route("https://i.scdn.co/**", (r) => (asked++, r.fulfill({ status: 200, contentType: "image/png", headers: { "access-control-allow-origin": "*" }, body: png })));
    await page.goto(`${base}?fresh&picture&t=9`);
    await page.click(button);
    await ready(page);
    await press(page, "[data-do=menu]");
    assert.match(await page.textContent(".wp-info"), /Treated as trap, from the genre\./);
    await page.locator("[data-style=portrait]").click();
    await page.waitForTimeout(400);
    assert.equal(await page.textContent(".wp-name"), "Spotlight");
    assert.equal(asked, 1);
    assert.match(await page.evaluate(() => Object.entries(localStorage).find(([k]) => k.startsWith("wordplay:artist:"))?.[1] ?? ""), /i\.scdn\.co\/image\/ab67/);
    assert.equal(await page.evaluate(() => performance.getEntriesByType("resource").filter((x) => /elsewhere/.test(x.name)).length), 0, "only pictures from Spotify's own addresses are loaded");
  }),
  group("full screen shows controls that work", async (page) => {
    await page.goto(`${base}?fresh&t=9`);
    await page.click(button);
    await ready(page);
    assert.equal(await page.isVisible(".wp-deck"), false);
    await page.dblclick(".wp", { position: { x: 200, y: 250 } });
    await page.waitForFunction(() => document.fullscreenElement?.classList.contains("wp"));
    await page.mouse.move(300, 300);
    assert.equal(await page.isVisible(".wp-deck"), true);
    await press(page, ".wp-deck [data-do=play]");
    assert.equal(await page.evaluate(() => Spicetify.Player.isPlaying()), false);
    const line = await page.locator(".wp-line").boundingBox();
    await page.mouse.click(line.x + line.width / 2, line.y + 9);
    const at = await page.evaluate(() => Spicetify.Player.getProgress());
    assert.ok(Math.abs(at - 47500) < 900, `seek landed at ${at}`);
    await press(page, "[data-do=full]");
    await page.waitForFunction(() => !document.fullscreenElement);
  }),
  group("pause stops drawing; seeking while paused redraws", async (page) => {
    await page.goto(`${base}?fresh&t=9&style=blocks`);
    await page.click(button);
    await ready(page);
    await page.evaluate(() => {
      Spicetify.Player.togglePlay();
      const raf = window.requestAnimationFrame;
      window.frames_ = 0;
      window.requestAnimationFrame = (f) => (window.frames_++, raf(f));
    });
    await page.waitForTimeout(500);
    const n = await page.evaluate(() => window.frames_);
    await page.waitForTimeout(700);
    assert.equal(await page.evaluate(() => window.frames_), n, "still while paused");
    await page.evaluate(() => fake.seek(28));
    await page.waitForFunction((k) => window.frames_ > k, n);
  }),
  group("offline: still shows the cover, says why, and tries again later", async (page) => {
    await page.goto(`${base}?fresh&offline&paused&t=3`);
    await page.click(button);
    await page.waitForSelector(".wp-note.on");
    await page.waitForTimeout(500);
    assert.ok((await colours(page)) > 8);
    const n = await page.evaluate(() => fake.calls.length);
    await page.click(button);
    await page.click(button);
    await page.waitForFunction((k) => fake.calls.length > k, n);
  }),
  group("no beat data: falls back without fuss", async (page) => {
    const log = [];
    page.on("console", (m) => log.push(m.text()));
    await page.goto(`${base}?fresh&nobeats&t=9`);
    await page.click(button);
    await ready(page);
    assert.ok(log.some((l) => /Beats: tempo, 128 bpm/.test(l)), log.join("\n"));
    assert.ok(log.some((l) => /Lyrics: LRCLIB \(word\)/.test(l)), log.join("\n"));
  }),
  group("Spotify rebuilding its page brings the player back; a lost graphics context recovers", async (page) => {
    await page.goto(`${base}?fresh&t=9&style=tower`);
    await page.click(button);
    await ready(page);
    await page.evaluate(() => {
      const old = document.querySelector(".Root__main-view");
      const next = document.createElement("div");
      next.className = "Root__main-view";
      old.replaceWith(next);
    });
    await page.waitForFunction(() => document.querySelector(".Root__main-view > .wp > canvas"));
    await page.waitForTimeout(400);
    assert.ok((await colours(page)) > 8, "drawn again after moving");
    await page.evaluate(async () => {
      const gl = document.querySelector(".wp-canvas").getContext("webgl2");
      const x = gl.getExtension("WEBGL_lose_context");
      x.loseContext();
      await new Promise((r) => setTimeout(r, 300));
      x.restoreContext();
    });
    await page.waitForTimeout(900);
    assert.ok((await colours(page)) > 8, "drawn again after the context came back");
  }),
  group("no graphics acceleration: explains itself instead of a black box", async (page) => {
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (k, ...a) {
        return k === "webgl2" ? null : get.call(this, k, ...a);
      };
      const err = console.error;
      console.error = (...a) => !/wordplay/.test(String(a[0])) && err(...a);
    });
    await page.goto(`${base}?fresh`);
    await page.click(button);
    await page.waitForSelector(".wp-note.on");
    await page.waitForTimeout(400);
    assert.match(await page.textContent(".wp-note"), /hardware acceleration/);
  }),
  frames("comet", ALL.slice(0, 5), [[320, 200], [140, 260]]),
  frames("comet", ALL.slice(5, 11), [[320, 200], [140, 260]], { intensity: "wild" }),
  frames("comet", ALL.slice(11), [[320, 200], [140, 260]], { intensity: "wild" }),
  frames("hindi", ALL.slice(0, 5), [[300, 190]]),
  frames("hindi", ALL.slice(5, 11), [[500, 140]]),
  frames("hindi", ALL.slice(11), [[500, 140], [300, 190]]),
  things(),
  flashes(ALL.slice(0, 3)),
  flashes(ALL.slice(3, 6)),
  flashes(ALL.slice(6, 9)),
  flashes(ALL.slice(9, 12)),
  flashes(ALL.slice(12)),
]);
await browser.close();
srv.close();
console.log(results.join("\n"));
