// NAME: Wordplay (test channel)
// DESCRIPTION: Loads the newest Wordplay test build from GitHub each time Spotify starts.
// Install this as wordplay.js in place of the normal file. It only ever loads code from github.com/Dyckduckgo/spicetify-wordplay.
(async () => {
  const REPO = "Dyckduckgo/spicetify-wordplay";
  const LAST = "wordplay-test:last";
  if (window.__wordplay) return;
  // Keeps a Marketplace copy out, but lets in the build loaded below. Every copy asks this first, while its own script tag is running.
  Object.defineProperty(window, "__wordplay", { configurable: true, get: () => !document.currentScript?.dataset.wordplayTest, set() {} });

  /** The exact commit a branch points at, so the download can never be an old cached copy. */
  const newest = async (branch) => {
    const r = await fetch(`https://api.github.com/repos/${REPO}/commits/${branch}`, { headers: { accept: "application/vnd.github.sha" }, cache: "no-store", signal: AbortSignal.timeout(8000) });
    const id = r.ok ? (await r.text()).trim() : "";
    return /^[0-9a-f]{40}$/.test(id) ? id : null;
  };
  const load = (id) =>
    new Promise((done) => {
      const s = document.createElement("script");
      s.dataset.wordplayTest = "1";
      s.src = `https://cdn.jsdelivr.net/gh/${REPO}@${id}/dist/wordplay.js`;
      s.onload = () => done(true);
      s.onerror = () => (s.remove(), done(false));
      document.body.append(s);
    });

  while (!document.body) await new Promise((r) => setTimeout(r, 50));
  const last = localStorage.getItem(LAST);
  // The test build first, then the published one, then whatever worked last time.
  for (const find of [() => newest("test"), () => newest("main"), () => last]) {
    const id = await Promise.resolve(find()).catch(() => null);
    if (!id || !(await load(id))) continue;
    localStorage.setItem(LAST, id);
    if (id !== last) window.Spicetify?.showNotification?.(`Wordplay updated (${id.slice(0, 7)})`, false, 5000);
    return;
  }
  console.warn("[wordplay] could not reach GitHub, so Wordplay is off until the next start.");
})();
