import { Player } from "./shell/player.ts";
import { S, sleep, store } from "./shell/spotify.ts";

// Letters stepping up like a tiny stage: the button in Spotify's bottom bar.
const BUTTON = `<svg role="img" height="16" width="16" aria-hidden="true" viewBox="0 0 16 16" fill="currentColor"><path d="M1 12.500h14V14H1zM3.700 5h1.700l2.300 6H6l-.4-1.200H3.400L3 11H1.400zm-.100 3.500h1.700L4.500 6.300zM8.900 2h1.600l2.900 9h-1.700l-.5-1.700H8.300L7.800 11H6.900l-.4-1zm-.2 5.800h2.100L9.700 4.200z"/></svg>`;

(async () => {
  const w = globalThis as any;
  if (w.__wordplay) return;
  w.__wordplay = true;
  while (!S()?.Player?.addEventListener || !S()?.Playbar?.Button || !S()?.CosmosAsync || !S()?.Platform || !document.body) await sleep(150);
  const player = new Player();
  const button = new (S().Playbar.Button)("Wordplay", BUTTON, () => player.toggle(), false, false);
  player.onToggle = (on) => {
    button.active = on;
    button.element?.setAttribute("aria-pressed", String(on));
  };
  // Say hello once. After a Marketplace install nothing else shows that there is a new button.
  if (!store.get("hello")) {
    store.set("hello", "1");
    if (store.get("on") === null) S().showNotification?.("Wordplay is ready. Press its button in the bottom bar, next to the lyrics button.", false, 8000);
  }
  if (store.get("on") !== "1") return;
  // It was on last time, so come back once Spotify has a song and a page to show it over.
  for (let i = 0; i < 200 && !(S().Player.data?.item && document.querySelector(".Root__main-view, #main-view")); i++) await sleep(150);
  if (store.get("on") === "1" && !player.on) player.open(true);
})();
