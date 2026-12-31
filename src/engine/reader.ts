import type { IconName } from "../generated/icons.ts";
import { WORLDS, type WorldId } from "./identity.ts";
import { hash, pick } from "./math.ts";
import type { Line } from "./types.ts";
import { type Mood, MOODS, bare, sense } from "./words.ts";

/** Where a line happens. */
export const PLACES = ["night", "sea", "road", "city", "field", "forest", "sky", "space", "fire", "storm", "snow", "room", "stage", "heaven", "underwater", "desert", "palace", "river", "mountains", "street", "beach", "cathedral", "club", "train"] as const;
export type Place = (typeof PLACES)[number];

/** Anywhere a person can stand. */
const OPEN = "night sea city field forest sky space fire storm snow stage heaven desert room road palace river mountains street beach cathedral club train";
/** Everything that can appear there, and the places it belongs in, most natural first. */
const HOMES = {
  "person-alone": `night sea mountains ${OPEN}`,
  "person-walking": `road desert snow street beach ${OPEN}`,
  "person-running": `street road field city ${OPEN}`,
  "person-sitting": `room train sea storm ${OPEN}`,
  "person-falling": "sky night space storm city heaven fire mountains",
  "person-floating": "underwater space",
  "person-waving": `train field sea road ${OPEN}`,
  "person-praying": `river cathedral heaven night ${OPEN}`,
  "arms-wide": `mountains sea field sky beach ${OPEN}`,
  "under-umbrella": "storm street city night forest road",
  "one-umbrella": "storm street city road night",
  couple: `night beach palace field sea ${OPEN}`,
  hug: `beach night river storm ${OPEN}`,
  "couple-parting": `train snow storm road ${OPEN}`,
  "far-apart": "mountains sea night sky storm desert snow field river heaven space beach",
  scarf: `palace field mountains desert ${OPEN}`,
  dancer: `stage club night city palace sea field room street beach`,
  bhangra: `field stage palace club street road mountains city beach night desert`,
  singer: "stage club cathedral palace street",
  guitarist: `stage mountains beach field ${OPEN}`,
  dj: "club stage beach city",
  rapper: "street stage city road club night fire",
  headphones: "train room street city beach night",
  swing: "field palace forest beach mountains night",
  king: "palace heaven city fire desert stage night sky cathedral",
  ghost: "forest room cathedral night storm snow field train",
  car: "road city",
  motorbike: "road city mountains desert beach street field",
  train: "mountains field night snow desert storm",
  plane: "sky sea city night desert heaven field beach mountains",
  rocket: "space night sky desert city",
  boat: "sea",
  birds: "sky sea field heaven desert road snow mountains beach river",
  butterflies: "field forest heaven sky night palace",
  fish: "underwater",
  house: "night snow field mountains storm sea desert forest beach",
  door: "night desert field snow heaven sky space storm fire forest mountains",
  tree: "field night desert snow storm heaven sky mountains",
  flowers: "field forest night palace",
  kites: "sky field beach mountains city",
  lanterns: "river night palace sea heaven city forest snow road field desert sky mountains beach street",
  candles: "palace river cathedral room night stage beach",
  balloons: "sky field heaven sea city beach",
  fireworks: "city palace night sea stage road beach river mountains",
  "shooting-stars": "night mountains sea desert road space city snow forest beach river",
  campfire: "forest mountains beach night sea desert snow field",
  lightning: "storm city sea night road desert forest field cathedral mountains street",
  "disco-ball": "club stage",
  clock: "night sky space heaven desert sea city storm snow mountains cathedral",
  eye: "sky night space storm heaven desert fire sea mountains",
  phone: "room night city train street",
  smoke: "city room night stage road forest fire street club cathedral",
  "falling-money": `street city stage club road ${OPEN}`,
  "falling-petals": `palace field heaven night river ${OPEN}`,
  "falling-leaves": `forest field road mountains ${OPEN}`,
  "falling-feathers": `heaven sky night ${OPEN}`,
  "falling-gold": `palace stage club heaven desert ${OPEN}`,
  "broken-glass": `room storm night cathedral street underwater ${OPEN}`,
} as const satisfies Record<string, string>;
export type Thing = keyof typeof HOMES;
export const THINGS = Object.keys(HOMES) as Thing[];
const HOME = Object.fromEntries(Object.entries(HOMES).map(([k, v]) => [k, [...new Set(v.split(" "))]])) as Record<Thing, Place[]>;
export const fits = (thing: Thing, place: Place) => HOME[thing].includes(place);
/** Things that fill the air or the whole picture. They can share it with something on the ground. */
const AIR: ReadonlySet<Thing> = new Set<Thing>(["plane", "birds", "butterflies", "fish", "flowers", "lanterns", "balloons", "kites", "fireworks", "shooting-stars", "lightning", "smoke", "falling-money", "falling-petals", "falling-leaves", "falling-feathers", "falling-gold", "broken-glass"]);
export const inAir = (t: Thing) => AIR.has(t);

export interface Actor {
  thing: Thing;
  /** The line says it is lost or missing, so it crumbles away. */
  gone: boolean;
  /** Seconds: when it comes on. */
  at: number;
}
/** One line of a song, staged. */
export interface Tableau {
  place: Place;
  /** An actor kept over several lines is the same object in each, so it stays on instead of coming back. */
  cast: Actor[];
  /** Words that move the camera. */
  jolt?: { how: "shake" | "spin" | "up" | "down"; at: number };
  start: number;
  end: number;
  seed: number;
}

// Everything below is looked up by meaning, in English, whatever language the line is in.
const list = (s: string) => s.split(/\s+/).filter(Boolean).map(bare);
const PLACE_WORDS: Record<Place, string> = {
  night: "night nights tonight midnight moon moonlight star stars dark darkness evening",
  sea: "sea ocean wave waves ship sail sailing tide sailor coast boat",
  road: "road roads drive driving drove car cars highway ride riding miles way traffic wheel journey",
  city: "city town downtown building buildings skyline tower taxi hotel paris london york",
  field: "field fields grass garden flower flowers spring sun sunshine sunny morning butterfly green village rose season",
  forest: "forest woods tree trees wild wolf leaves leaf autumn jungle",
  sky: "sky skies cloud clouds fly flying flew wings plane airplane bird birds wind breeze dream dreams dreaming kite",
  space: "space universe galaxy planet planets rocket mars saturn cosmic astronaut gravity comet comets satellite",
  fire: "fire fires flame flames burn burning burned burns ashes heat blaze gasoline anger war enemy",
  storm: "rain raining rainy storm thunder lightning tears cry crying cried tear flood pouring cloudburst",
  snow: "snow winter cold ice frozen freeze christmas december frost",
  room: "room bed home house window floor wall walls kitchen phone mirror pillow sofa chair sleep",
  stage: "crowd music song sing singing band show beat bass speaker speakers celebrate drum flute",
  heaven: "heaven god angel angels soul holy lord faith forever eternity miracle",
  underwater: "drown drowning drowned underwater sinking sink depths breathe diving",
  desert: "desert sand dust dry thirsty thirst sahara mirage cactus shade",
  palace: "palace castle king queen crown throne royal wedding jewelry scarf festival princess kingdom",
  river: "river rivers stream lake pray prayer flowing water",
  mountains: "mountain mountains hill hills valley peak summit climb far echo",
  street: "street streets block hood ghetto alley corner lane neon lights concrete gun",
  beach: "beach shore island palm summer vacation paradise surf",
  cathedral: "church cathedral altar grave funeral hell devil demon demons blood vampire coffin death",
  club: "club party dj floor rave drunk vip disco dance dancing dancin dancer bottles",
  train: "train trains railway station goodbye window leaving",
};
const PLACE_OF = new Map<string, Place>();
for (const [place, words] of Object.entries(PLACE_WORDS)) for (const w of list(words)) if (!PLACE_OF.has(w)) PLACE_OF.set(w, place as Place);

/** What a word's little picture turns into here. Later uses move down the list, so ten "love"s are not ten couples. */
const FROM_PICTURE: Partial<Record<IconName, readonly Thing[]>> = {
  heart: ["couple", "falling-petals", "hug", "lanterns", "couple", "scarf"], "heart-break": ["couple-parting", "broken-glass", "far-apart"], bandaids: ["person-sitting", "person-alone"], "smiley-sad": ["person-sitting", "under-umbrella", "person-alone"], drop: ["under-umbrella", "person-sitting"],
  baby: ["couple", "dancer"], users: ["couple"], star: ["shooting-stars", "lanterns"], "shooting-star": ["shooting-stars"], lamp: ["lanterns", "candles"], hourglass: ["clock", "person-alone"], clock: ["clock", "person-alone", "train"], alarm: ["birds", "clock"],
  car: ["car", "motorbike"], motorcycle: ["motorbike"], "steering-wheel": ["car"], "gas-pump": ["car"], siren: ["car", "person-running"], train: ["train"], "airplane-tilt": ["birds", "plane"], rocket: ["rocket"], "flying-saucer": ["rocket"], alien: ["rocket"], boat: ["boat"], sailboat: ["boat"], anchor: ["boat"], island: ["boat", "birds"],
  sneaker: ["person-running"], "person-simple-run": ["person-running"], footprints: ["person-walking"], compass: ["person-walking", "door"], "road-horizon": ["motorbike", "person-walking", "car"], "person-simple-swim": ["person-floating", "fish"], waves: ["boat", "person-alone"], fish: ["fish"],
  crown: ["king"], trophy: ["king", "fireworks", "falling-gold"], diamond: ["falling-gold"], "coin-vertical": ["falling-gold"], money: ["falling-money", "falling-gold"], handbag: ["falling-money"], sparkle: ["falling-gold"], "magic-wand": ["falling-gold", "lanterns"],
  "disco-ball": ["dancer", "disco-ball"], confetti: ["fireworks", "balloons"], bomb: ["fireworks"], balloon: ["balloons"], cake: ["balloons"], gift: ["balloons"], smiley: ["butterflies", "swing", "balloons", "flowers"], "hands-clapping": ["fireworks"], "person-arms-spread": ["arms-wide"], "hand-peace": ["arms-wide"],
  "music-notes": ["singer", "dancer"], microphone: ["singer"], guitar: ["guitarist"], "piano-keys": ["singer"], "speaker-high": ["dj", "singer"], headphones: ["headphones"], "vinyl-record": ["dj", "dancer"], radio: ["headphones", "dancer"],
  bird: ["birds"], butterfly: ["butterflies"], feather: ["falling-feathers"], flower: ["flowers", "falling-petals"], "flower-tulip": ["falling-petals", "flowers"], plant: ["flowers"], tree: ["tree"], leaf: ["falling-leaves"], wind: ["scarf", "falling-leaves", "falling-feathers"], cherries: ["falling-petals"],
  house: ["house"], door: ["door"], key: ["door"], lock: ["door"], ladder: ["door"], bed: ["person-sitting"], couch: ["person-sitting"], phone: ["phone"], envelope: ["phone"], eye: ["eye", "person-alone", "couple"],
  fire: ["campfire", "candles"], cigarette: ["smoke"], lightning: ["lightning"], umbrella: ["under-umbrella"], skull: ["ghost"], ghost: ["ghost"], brain: ["ghost", "person-alone"], "hands-praying": ["person-praying", "candles", "lanterns"], cross: ["person-praying", "lanterns"], "hand-waving": ["person-waving"], knife: ["broken-glass"],
  cloud: ["lanterns", "person-floating", "birds"], moon: ["person-alone", "lanterns"], "moon-stars": ["lanterns"],
};
/** Words with no picture of their own that still say plainly what is happening. */
const HAPPENS: [readonly Thing[], string][] = [
  [["far-apart", "couple-parting", "train", "person-alone"], "far away distance distant apart separated between miles faraway"],
  [["broken-glass"], "break breaks breaking broke broken shatter shattered shattering glass"],
  [["person-falling"], "fall falling fallin fell"],
  [["birds", "arms-wide", "plane"], "fly flying flyin flew flown soar soaring wings"],
  [["lanterns", "candles"], "rise rising wish hope hoping light"],
  [["person-floating"], "drown drowning drowned sinking sink breathe underwater"],
  [["dancer", "disco-ball"], "dance dancing dancin dancer spin spinning twirl sway groove"],
  [["person-running"], "run running runnin ran chase chasing escape thief"],
  [["person-walking", "motorbike"], "walk walking walked wander wandering journey"],
  [["car", "motorbike"], "drive driving drivin drove ride riding ridin"],
  [["flowers", "butterflies"], "grow growing bloom blooming blossom spring season"],
  [["fireworks"], "explode exploding explosion boom bang celebrate celebration fireworks firework dynamite festival"],
  [["falling-gold"], "shine shining shines glitter sparkle glow glowing gold"],
  [["couple", "hug", "one-umbrella", "dancer"], "hold holding hug kiss kissing touch together arms closer near lips darling meet lover"],
  [["couple-parting", "person-walking"], "leave leaving goodbye betrayal"],
  [["person-alone", "person-sitting"], "alone lonely lonesome nobody empty silence peace"],
  [["person-sitting", "under-umbrella"], "cry crying cried tears tear weep sad sorrow pain"],
  [["under-umbrella", "one-umbrella", "lightning"], "rain raining rainy storm"],
  [["ghost", "person-alone"], "ghost fade fading faded disappear vanish forgot forget forgotten memory memories lost"],
  [["person-alone", "clock", "headphones"], "wait waiting thinking miss missing listen"],
  [["person-praying", "candles"], "pray prayer praying believe faith beg begging god promise"],
  [["arms-wide", "swing"], "free freedom alive jump jumping young happy laugh childhood life"],
  [["singer"], "sing singing sang song melody flute"],
  [["dancer", "singer"], "drum drums"],
  [["phone"], "text texting message messages letter"],
  [["smoke"], "smoke smoking smokin haze"],
  [["house"], "home"],
  [["scarf", "couple", "falling-gold"], "beautiful hair scarf jewelry girl face woman lady princess"],
  [["scarf", "falling-petals", "fireworks"], "wedding bride"],
  [["kites"], "kite kites"],
  [["swing"], "swing playground"],
  [["king"], "king boss crown throne lion"],
  [["guitarist", "person-walking"], "friend friends brother"],
  [["king", "lightning"], "enemy war sword gun anger poison"],
  [["shooting-stars", "lanterns"], "star stars world universe"],
  [["scarf", "kites", "birds"], "wind"],
  [["candles", "lanterns"], "soul flame lamp candle candles night-long"],
];
const HAPPENING = new Map<string, readonly Thing[]>();
for (const [things, words] of HAPPENS) for (const w of list(words)) if (!HAPPENING.has(w)) HAPPENING.set(w, things);
const LOST = new Set(list("no not never without gone lost losing lose dont don't didnt didn't aint ain't cant can't wont won't nothing नहीं ना बिना nahi nahin bina sin nunca sans jamais"));
const JOLTS: [NonNullable<Tableau["jolt"]>["how"], string][] = [
  ["shake", "shake shaking shook tremble trembling earthquake thunder crash crashing bang boom punch kick smash drum"],
  ["spin", "spin spinning dizzy round around twist twisted upside turn turning drunk dance"],
  ["up", "up higher high rise rising climb above fly sky"],
  ["down", "down fall falling low lower deep deeper under drown"],
];
const JOLT = new Map(JOLTS.flatMap(([how, words]) => list(words).map((w) => [w, how] as const)));

/** What a mood adds to the places a world already has. */
const MOOD_PLACES: Partial<Record<Mood, readonly Place[]>> = { sad: ["storm", "train", "room"], night: ["night", "street"], party: ["club", "stage"], playful: ["field", "beach"] };
/** Who or what is there when a line names nothing and the song's own world has nobody who fits. */
const OWN: Record<Place, readonly Thing[]> = {
  night: ["person-alone", "shooting-stars", "tree"], sea: ["boat", "birds", "person-alone"], road: ["car", "motorbike"], city: ["person-alone", "smoke", "car"], field: ["tree", "butterflies", "swing"], forest: ["person-walking", "falling-leaves"], sky: ["birds", "plane", "kites"], space: ["shooting-stars", "person-alone", "person-floating"],
  fire: ["person-alone", "smoke"], storm: ["under-umbrella", "lightning", "person-sitting"], snow: ["person-walking", "house", "tree"], room: ["person-sitting", "person-alone"], stage: ["singer", "dancer"], heaven: ["falling-feathers", "person-praying", "birds"], underwater: ["fish", "person-floating"], desert: ["person-walking", "tree", "birds"],
  palace: ["scarf", "candles", "falling-petals"], river: ["person-praying", "lanterns", "candles"], mountains: ["arms-wide", "birds", "person-alone"], street: ["person-walking", "one-umbrella"], beach: ["couple", "birds", "person-walking"], cathedral: ["candles", "person-praying"], club: ["dj", "dancer", "disco-ball"], train: ["person-sitting", "headphones"],
};
/** Worlds where a giant eye in the sky would be out of place. */
const TENDER: ReadonlySet<WorldId> = new Set<WorldId>(["filmi", "filmisad", "sufi", "ballad", "folk", "country", "rnb", "indie", "jazz", "lofi", "punjabi", "latin", "afro", "filmiparty"]);
/** The shortest time something stays before something else may take over. */
const DWELL = 1.7;

/** The palace and the river with its lamps are Indian places. Songs from elsewhere have their own. */
const DESI: ReadonlySet<WorldId> = new Set<WorldId>(["filmi", "filmisad", "filmiparty", "sufi", "punjabi"]);
const settle = (p: Place, world: WorldId): Place => (DESI.has(world) ? p : p === "palace" ? "heaven" : p === "river" ? "mountains" : p);

/** The same idea looks different in another kind of music. */
function inWorld(thing: Thing, world: WorldId, n: number): Thing {
  const w = WORLDS[world];
  const players = w.players as readonly Thing[];
  if (thing === "singer" || (thing === "guitarist" && !players.includes("guitarist")) || (thing === "dj" && !players.includes("dj"))) return players[n % players.length]!;
  if (thing === "dancer" && players.includes("bhangra")) return n % 3 === 2 ? "dancer" : "bhangra";
  if (thing === "eye" && TENDER.has(world)) return (["scarf", "couple", "person-alone"] as const)[n % 3]!;
  if (thing === "car" && world === "punjabi" && n % 2) return "motorbike";
  if (thing === "king" && ["folk", "indie", "lofi", "ballad"].includes(world)) return "arms-wide";
  if (thing === "falling-money" && !["hiphop", "trap", "punjabi", "filmiparty", "latin", "pop", "kpop", "afro"].includes(world)) return "falling-gold";
  return thing;
}

/** Things a line's words point to, in the order they are sung. `turn` counts earlier uses, to vary repeats. */
function named(line: Line, turn: Map<string, number>, world: WorldId): Actor[] {
  const words = line.words.map(sense);
  const raw = line.words.map((w) => bare(w.text));
  const out: Actor[] = [];
  line.words.forEach((w, i) => {
    const from = HAPPENING.get(words[i]!) ?? (w.icon ? FROM_PICTURE[w.icon] : undefined);
    if (!from) return;
    const n = turn.get(from[0]!) ?? 0;
    const thing = inWorld(from[n % from.length]!, world, n);
    if (out.some((a) => a.thing === thing)) return;
    const gone = [1, 2, 3].some((d) => LOST.has(words[i - d] ?? "") || LOST.has(raw[i - d] ?? ""));
    // "I lost my love" is two people parting, not a couple.
    out.push(gone && (thing === "couple" || thing === "hug" || thing === "one-umbrella") ? { thing: "couple-parting", gone: false, at: w.start } : { thing, gone, at: w.start });
    turn.set(from[0]!, n + 1);
  });
  return out;
}

export interface Staging {
  line: number;
  place: Place;
  show?: Thing;
  lost: boolean;
}
/** Stages every line from what it means and the kind of song it is. The AI director replaces lines it has a better idea for. */
export function readLines(lines: Line[], seed: number, world: WorldId = "pop", planned: readonly Staging[] = []): Tableau[] {
  const n = Math.max(1, lines.flatMap((l) => l.words).length);
  const strong = (Object.keys(MOOD_PLACES) as Mood[]).filter((m) => lines.reduce((a, l) => a + l.words.filter((w) => MOODS[m].has(sense(w))).length, 0) / n > 0.035);
  const votes = new Map<Place, number>();
  const cue = lines.map((l) => {
    const seen = l.words.map((w) => PLACE_OF.get(sense(w))).filter((p): p is Place => !!p);
    for (const p of seen) votes.set(p, (votes.get(p) ?? 0) + 1);
    // The last named place wins: "from my room to the sea" ends at the sea. Night can fall anywhere, so it only counts alone.
    return seen.filter((p) => p !== "night").pop() ?? seen[0];
  });
  const common = [...votes].filter(([, v]) => v > 1).sort((a, b) => b[1] - a[1]).map(([p]) => p);
  const homes: Place[] = [...new Set<Place>([...common.slice(0, 1), ...WORLDS[world].homes.slice(0, 3), ...strong.flatMap((m) => MOOD_PLACES[m]!.slice(0, 1)), ...WORLDS[world].homes.slice(3)])].slice(0, 6);
  const own = (p: Place, s: number): Thing => {
    const mine = (WORLDS[world].cast as readonly Thing[]).filter((x) => fits(x, p));
    return mine.length && s % 5 ? pick(mine, s, 2) : inWorld(pick(OWN[p], s, 2), world, s % 3);
  };
  const turn = new Map<string, number>();
  let place: Place = settle(cue[0] ?? homes[seed % 2]!, world);
  let since = 0;
  let held: Actor[] = [];
  let quiet = 0;
  const jolted = (l: Line) => {
    const w = l.words.find((x) => JOLT.has(sense(x)));
    return w && { how: JOLT.get(sense(w))!, at: w.start };
  };
  return lines.map((l, i) => {
    const s = hash(`${seed}/${i}`);
    const scene = planned.filter((x) => x.line <= i).pop();
    if (scene) {
      if (scene.line === i) {
        // The thing decides where it can be. A boat in a bedroom is a boat at sea.
        place = scene.show && !fits(scene.show, scene.place) ? HOME[scene.show][0]! : scene.place;
        const last = held[0];
        held = !scene.show ? [] : last?.thing === scene.show && last.gone === scene.lost ? held : [{ thing: scene.show, gone: scene.lost, at: l.start }];
      }
      // A scene that was asked to last longer than a couple of lines still follows the words.
      const more = i - scene.line >= 2 ? named(l, turn, world).find((a) => fits(a.thing, place) && a.thing !== held[0]?.thing) : undefined;
      if (more) held = [more];
      return { place, cast: held, jolt: jolted(l), start: l.start, end: l.end, seed: s };
    }
    const wanted = named(l, turn, world);
    const was = place;
    since++;
    if (cue[i]) place = cue[i]!;
    // Nothing says where this is, so go where the first thing belongs, in this kind of song if it can.
    else if (wanted[0] && !fits(wanted[0].thing, place)) place = homes.find((h) => fits(wanted[0]!.thing, h)) ?? pick(HOME[wanted[0].thing].filter((h) => settle(h, world) === h).slice(0, 2), s, 1);
    else if (since > 2) place = homes[(homes.indexOf(place) + 1) % homes.length]!;
    place = settle(place, world);
    if (place !== was) since = 0;
    const ok = wanted.filter((a) => fits(a.thing, place));
    const main = ok[0];
    const second = main && ok.find((a) => AIR.has(a.thing) !== AIR.has(main.thing));
    const fresh = held.length && place === was && l.start - held[0]!.at < DWELL;
    if (main && !fresh) {
      const same = place === was && held.find((h) => h.thing === main.thing && h.gone === main.gone);
      held = [same || main, ...(second ? [second] : [])];
      quiet = 0;
    } else if (place !== was || !held.length || (++quiet > 1 && !fresh)) {
      held = [{ thing: own(place, s), gone: false, at: Math.max(0, l.start - 0.1) }];
      quiet = 0;
    }
    return { place, cast: held, jolt: jolted(l), start: l.start, end: l.end, seed: s };
  });
}

/** How much there is to see in these lyrics, 0..1. */
export const vividness = (lines: Line[]) => (lines.length ? lines.filter((l) => l.words.some((w) => HAPPENING.has(sense(w)) || PLACE_OF.has(sense(w)) || (w.icon && FROM_PICTURE[w.icon]))).length / lines.length : 0);
