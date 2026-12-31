import type { IconName } from "../generated/icons.ts";
import { hash, pick } from "./math.ts";
import type { Line } from "./types.ts";
import { type Mood, MOODS, bare } from "./words.ts";

/** Where a line happens. */
export const PLACES = ["night", "sea", "road", "city", "field", "forest", "sky", "space", "fire", "storm", "snow", "room", "stage", "heaven", "underwater", "desert"] as const;
export type Place = (typeof PLACES)[number];

const OPEN = "night sea city field forest sky space fire storm snow stage heaven desert room road";
/** Everything that can appear there, and the places it belongs in, most natural first. */
const HOMES = {
  "person-alone": `night sea storm ${OPEN}`,
  "person-walking": `road desert snow ${OPEN}`,
  "person-running": `field road city ${OPEN}`,
  "person-sitting": `room sea storm ${OPEN}`,
  "person-falling": "sky night space storm city heaven fire",
  "person-floating": "underwater space",
  "person-waving": `field sea road ${OPEN}`,
  "person-praying": `heaven night sea ${OPEN}`,
  "arms-wide": `sea field sky ${OPEN}`,
  "under-umbrella": "storm city night forest road",
  couple: `night sea field ${OPEN}`,
  "couple-parting": `snow storm road ${OPEN}`,
  dancer: `stage night city sea field room`,
  singer: "stage",
  king: "heaven city fire desert stage night sky",
  ghost: "forest night room storm snow field",
  car: "road city",
  train: "field night snow desert storm",
  plane: "sky sea city night desert heaven field",
  rocket: "space night sky desert city",
  boat: "sea",
  birds: "sky sea field heaven desert road snow",
  butterflies: "field forest heaven sky night",
  fish: "underwater",
  house: "night snow field storm sea desert forest",
  door: "night desert field snow heaven sky space storm fire forest",
  tree: "field night desert snow storm heaven sky",
  flowers: "field forest night",
  lanterns: "night sea heaven city forest snow road field desert sky",
  balloons: "sky field heaven sea city",
  fireworks: "city night sea stage road",
  "shooting-stars": "night sea desert road space city snow forest",
  campfire: "forest night sea desert snow field",
  lightning: "storm city sea night road desert forest field",
  "disco-ball": "stage",
  clock: "night sky space heaven desert sea city storm snow",
  eye: "sky night space storm heaven desert fire sea",
  phone: "room night city",
  smoke: "city room night stage road forest fire",
  "falling-money": `city stage road ${OPEN}`,
  "falling-petals": `field heaven night ${OPEN}`,
  "falling-leaves": `forest field road ${OPEN}`,
  "falling-feathers": `heaven sky night ${OPEN}`,
  "falling-gold": `stage heaven desert ${OPEN}`,
  "broken-glass": `room storm night underwater ${OPEN}`,
} as const satisfies Record<string, string>;
export type Thing = keyof typeof HOMES;
export const THINGS = Object.keys(HOMES) as Thing[];
const HOME = Object.fromEntries(Object.entries(HOMES).map(([k, v]) => [k, [...new Set(v.split(" "))]])) as Record<Thing, Place[]>;
export const fits = (thing: Thing, place: Place) => HOME[thing].includes(place);
/** Things that fill the air or the whole picture. They can share it with something on the ground. */
const AIR: ReadonlySet<Thing> = new Set<Thing>(["plane", "birds", "butterflies", "fish", "flowers", "lanterns", "balloons", "fireworks", "shooting-stars", "lightning", "smoke", "falling-money", "falling-petals", "falling-leaves", "falling-feathers", "falling-gold", "broken-glass"]);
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

const list = (s: string) => s.split(/\s+/).filter(Boolean).map(bare);
const PLACE_WORDS: Record<Place, string> = {
  night: "night nights tonight midnight moon moonlight star stars dark darkness evening sleep dream dreams dreaming रात चाँद तारे सितारे ख़्वाब raat chaand chand sitare khwab noche luna estrellas nuit",
  sea: "sea ocean wave waves shore beach boat ship sail sailing tide sailor island coast swim samundar sagar समंदर सागर लहरें किनारा mar playa olas mer",
  road: "road roads street drive driving drove car cars highway ride riding miles run running journey way traffic wheel रास्ता रास्ते राह सड़क raasta raaste camino carretera route",
  city: "city town downtown building buildings skyline tower streets club neon lights taxi hotel paris london york शहर shehar ciudad ville",
  field: "field fields grass garden flower flowers spring summer sun sunshine sunny morning butterfly bird birds bloom green फूल सुबह बहार phool subah flores sol jardin soleil",
  forest: "forest woods tree trees wild wolf leaves leaf autumn jungle river पेड़ जंगल पतझड़ bosque foret",
  sky: "sky skies cloud clouds fly flying flew wings plane airplane high higher air wind breeze आसमान बादल हवा aasman hawa cielo nubes volar ciel",
  space: "space universe galaxy planet planets rocket mars saturn cosmic astronaut gravity comet comets satellite अंतरिक्ष espacio",
  fire: "fire fires flame flames burn burning burned burns ashes smoke hell heat hot blaze gasoline match आग जलना जले aag fuego feu infierno",
  storm: "rain raining rainy storm thunder lightning tears cry crying cried tear flood pouring बारिश आँसू रोना baarish aansu lluvia llorar pluie",
  snow: "snow winter cold ice frozen freeze christmas december frost बर्फ़ barf nieve frio neige",
  room: "room bed home house door window floor wall walls alone kitchen phone mirror pillow sofa chair घर कमरा दरवाज़ा ghar casa cama habitacion maison",
  stage: "dance dancing dancin party dj crowd music song sing singing band show beat bass speaker speakers celebrate disco hands floor नाच गाना naach gaana baila bailar fiesta danser",
  heaven: "heaven god angel angels pray prayer soul holy lord church faith forever eternity miracle दुआ रब ख़ुदा जन्नत rab khuda maula dua jannat dios angel cielo dieu",
  underwater: "drown drowning drowned underwater sinking sink deep deeper depths breathe diving डूब डूबना doob ahogar",
  desert: "desert sand dust dry thirsty sahara mirage cactus रेत ret desierto arena",
};
const PLACE_OF = new Map<string, Place>();
for (const [place, words] of Object.entries(PLACE_WORDS)) for (const w of list(words)) if (!PLACE_OF.has(w)) PLACE_OF.set(w, place as Place);

/** What a word's little picture turns into here. Later uses move down the list, so ten "love"s are not ten couples. */
const FROM_PICTURE: Partial<Record<IconName, readonly Thing[]>> = {
  heart: ["couple", "falling-petals", "couple", "lanterns", "dancer"], "heart-break": ["couple-parting", "broken-glass"], bandaids: ["person-sitting", "person-alone"], "smiley-sad": ["person-sitting", "under-umbrella", "person-alone"], drop: ["under-umbrella", "person-sitting"],
  baby: ["couple", "dancer"], users: ["couple"], star: ["shooting-stars", "lanterns"], "shooting-star": ["shooting-stars"], lamp: ["lanterns", "falling-gold"], hourglass: ["clock", "person-alone"], clock: ["clock", "person-alone"], alarm: ["clock", "birds"],
  car: ["car"], motorcycle: ["car"], "steering-wheel": ["car"], "gas-pump": ["car"], siren: ["car", "person-running"], train: ["train"], "airplane-tilt": ["birds", "plane"], rocket: ["rocket"], "flying-saucer": ["rocket"], alien: ["rocket"], boat: ["boat"], sailboat: ["boat"], anchor: ["boat"], island: ["boat"],
  sneaker: ["person-running"], "person-simple-run": ["person-running"], footprints: ["person-walking"], compass: ["person-walking", "door"], "road-horizon": ["car", "person-walking"], "person-simple-swim": ["person-floating", "fish"], waves: ["boat", "person-alone"], fish: ["fish"],
  crown: ["king"], trophy: ["king", "fireworks", "falling-gold"], diamond: ["falling-gold"], "coin-vertical": ["falling-gold"], money: ["falling-money", "falling-gold"], handbag: ["falling-money"], sparkle: ["falling-gold"], "magic-wand": ["falling-gold", "lanterns"],
  "disco-ball": ["disco-ball", "dancer"], confetti: ["fireworks", "balloons"], bomb: ["fireworks"], balloon: ["balloons"], cake: ["balloons"], gift: ["balloons"], smiley: ["balloons", "flowers", "butterflies"], "hands-clapping": ["fireworks"], "person-arms-spread": ["arms-wide"], "hand-peace": ["arms-wide"],
  "music-notes": ["singer", "dancer"], microphone: ["singer"], guitar: ["singer"], "piano-keys": ["singer"], "speaker-high": ["singer"], headphones: ["dancer"], "vinyl-record": ["dancer"], radio: ["dancer"],
  bird: ["birds"], butterfly: ["butterflies"], feather: ["falling-feathers"], flower: ["flowers", "falling-petals"], "flower-tulip": ["falling-petals", "flowers"], plant: ["flowers"], tree: ["tree"], leaf: ["falling-leaves"], wind: ["falling-leaves", "falling-feathers"], cherries: ["falling-petals"],
  house: ["house"], door: ["door"], key: ["door"], lock: ["door"], ladder: ["door"], bed: ["person-sitting"], couch: ["person-sitting"], phone: ["phone"], envelope: ["phone"], eye: ["eye", "person-alone", "couple"],
  fire: ["campfire"], cigarette: ["smoke"], lightning: ["lightning"], umbrella: ["under-umbrella"], skull: ["ghost"], ghost: ["ghost"], brain: ["ghost", "person-alone"], "hands-praying": ["person-praying", "lanterns"], cross: ["person-praying", "lanterns"], "hand-waving": ["person-waving"], knife: ["broken-glass"],
  cloud: ["lanterns", "person-floating", "birds"], moon: ["lanterns", "person-alone"], "moon-stars": ["lanterns"],
};
/** Words with no picture of their own that still say plainly what is happening. */
const HAPPENS: [readonly Thing[], string][] = [
  [["broken-glass"], "break breaks breaking broke broken shatter shattered shattering glass टूट टूटा टूटे toota roto rompe"],
  [["person-falling"], "fall falling fallin fell गिर गिरा caer cayendo tombe"],
  [["birds", "arms-wide", "plane"], "fly flying flyin flew flown soar soaring wings उड़ udd volar volando"],
  [["lanterns"], "rise rising wish hope hoping light lights दुआ"],
  [["person-floating"], "drown drowning drowned sinking sink breathe underwater डूब doob hundir"],
  [["dancer", "disco-ball"], "dance dancing dancin dancer spin spinning twirl sway groove नाच naach baila bailar bailando"],
  [["person-running"], "run running runnin ran chase chasing escape bhaag correr corriendo"],
  [["person-walking"], "walk walking walked wander wandering चल chal chala caminar"],
  [["car"], "drive driving drivin drove ride riding ridin"],
  [["flowers"], "grow growing bloom blooming blossom खिल khil"],
  [["fireworks"], "explode exploding explosion boom bang celebrate celebration fireworks firework dynamite"],
  [["falling-gold"], "shine shining shines glitter sparkle glow glowing चमक chamak brilla brillar"],
  [["couple", "dancer", "couple"], "hold holding hug kiss kissing touch together arms closer lips साथ saath बाँहों baahon beso abrazo abrazame juntos"],
  [["couple-parting", "person-walking"], "leave leaving goodbye apart separate judaa juda जुदा जुदाई bichhad adios"],
  [["person-alone", "person-sitting"], "alone lonely lonesome nobody empty silence तन्हा tanha solo sola soledad"],
  [["person-sitting", "under-umbrella"], "cry crying cried tears tear weep sad रोना रोया rona llorar llorando"],
  [["ghost", "person-alone"], "ghost fade fading faded disappear vanish forgot forget forgotten memory memories याद यादें yaad yaadein recuerdo"],
  [["person-praying"], "pray prayer praying believe faith beg begging"],
  [["arms-wide"], "free freedom alive jump jumping"],
  [["singer"], "sing singing sang song गाना gaana gana cantar cantando"],
  [["phone"], "text texting message messages"],
  [["smoke"], "smoke smoking smokin haze"],
  [["house"], "home घर ghar casa"],
];
const HAPPENING = new Map<string, readonly Thing[]>();
for (const [things, words] of HAPPENS) for (const w of list(words)) if (!HAPPENING.has(w)) HAPPENING.set(w, things);
const LOST = new Set(list("no not never without gone lost losing lose dont don't didnt didn't aint ain't cant can't wont won't nothing नहीं ना बिना nahi bina sin nunca sans jamais"));
const JOLTS: [NonNullable<Tableau["jolt"]>["how"], string][] = [
  ["shake", "shake shaking shook tremble trembling earthquake thunder crash crashing bang boom punch kick smash"],
  ["spin", "spin spinning dizzy round around twist twisted upside turn turning घूम ghoom"],
  ["up", "up higher high rise rising climb above"],
  ["down", "down fall falling low lower deep deeper under"],
];
const JOLT = new Map(JOLTS.flatMap(([how, words]) => list(words).map((w) => [w, how] as const)));

/** What a mood falls back on when the words name no place. */
const MOOD_PLACES: Record<Mood, readonly Place[]> = {
  sad: ["storm", "room", "sea"], hype: ["city", "fire", "stage"], love: ["night", "field", "sea"], party: ["stage", "city", "night"], night: ["night", "city", "road"], playful: ["field", "sky", "sea"],
};
/** Who or what is there when a line names nothing. */
const OWN: Record<Place, readonly Thing[]> = {
  night: ["person-alone", "shooting-stars", "tree"], sea: ["boat", "birds", "person-alone"], road: ["car", "person-walking"], city: ["person-alone", "smoke", "car"], field: ["tree", "butterflies", "birds"], forest: ["person-walking", "falling-leaves"], sky: ["birds", "plane", "falling-feathers"], space: ["shooting-stars", "person-alone", "person-floating"],
  fire: ["person-alone", "smoke"], storm: ["under-umbrella", "lightning", "person-sitting"], snow: ["person-walking", "house", "tree"], room: ["person-sitting", "person-alone"], stage: ["singer", "dancer", "disco-ball"], heaven: ["falling-feathers", "person-praying", "birds"], underwater: ["fish", "person-floating"], desert: ["person-walking", "tree", "birds"],
};
/** The shortest time something stays before something else may take over. */
const DWELL = 1.7;

/** Things a line's words point to, in the order they are sung. `turn` counts earlier uses, to vary repeats. */
function named(line: Line, turn: Map<string, number>): Actor[] {
  const words = line.words.map((w) => bare(w.text));
  const out: Actor[] = [];
  line.words.forEach((w, i) => {
    const key = HAPPENING.has(words[i]!) ? words[i]! : (w.icon ?? "");
    const from = HAPPENING.get(words[i]!) ?? (w.icon ? FROM_PICTURE[w.icon] : undefined);
    if (!from) return;
    const n = turn.get(from[0]!) ?? 0;
    const thing = from[n % from.length]!;
    if (out.some((a) => a.thing === thing) || !key) return;
    const gone = [1, 2, 3].some((d) => LOST.has(words[i - d] ?? ""));
    // "I lost my love" is two people parting, not a couple.
    out.push(gone && thing === "couple" ? { thing: "couple-parting", gone: false, at: w.start } : { thing, gone, at: w.start });
    turn.set(from[0]!, n + 1);
  });
  return out;
}

/** Stages every line from its words alone. The AI director replaces lines it has a better idea for. */
export function readLines(lines: Line[], seed: number, planned: readonly { line: number; place: Place; show?: Thing; lost: boolean }[] = []): Tableau[] {
  const mood = (Object.keys(MOODS) as Mood[]).map((m) => [m, lines.reduce((a, l) => a + l.words.filter((w) => MOODS[m].has(bare(w.text))).length, 0)] as const).sort((a, b) => b[1] - a[1]);
  const votes = new Map<Place, number>();
  const cue = lines.map((l) => {
    const seen = l.words.map((w) => PLACE_OF.get(bare(w.text))).filter((p): p is Place => !!p);
    for (const p of seen) votes.set(p, (votes.get(p) ?? 0) + 1);
    // The last named place wins: "from my room to the sea" ends at the sea. Night can fall anywhere, so it only counts alone.
    return seen.filter((p) => p !== "night").pop() ?? seen[0];
  });
  const common = [...votes].sort((a, b) => b[1] - a[1]).map(([p]) => p);
  const homes = [...new Set([...common.slice(0, 2), ...(mood[0]![1] > 0 ? MOOD_PLACES[mood[0]![0]] : (["night", "sky", "city"] as const))])].slice(0, 4);
  const turn = new Map<string, number>();
  let place: Place = cue.find((c) => c) ?? homes[0]!;
  let since = 0;
  let held: Actor[] = [];
  let quiet = 0;
  const jolted = (l: Line) => {
    const w = l.words.find((x) => JOLT.has(bare(x.text)));
    return w && { how: JOLT.get(bare(w.text))!, at: w.start };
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
      const more = i - scene.line >= 2 ? named(l, turn).find((a) => fits(a.thing, place) && a.thing !== held[0]?.thing) : undefined;
      if (more) held = [more];
      return { place, cast: held, jolt: jolted(l), start: l.start, end: l.end, seed: s };
    }
    const wanted = named(l, turn);
    const was = place;
    since++;
    if (cue[i]) place = cue[i]!;
    // Nothing says where this is, so go where the first thing belongs.
    else if (wanted[0] && !fits(wanted[0].thing, place)) place = pick(HOME[wanted[0].thing].slice(0, 2), s, 1);
    else if (since > 3) place = homes[(homes.indexOf(place) + 1) % homes.length]!;
    if (place !== was) since = 0;
    const ok = wanted.filter((a) => fits(a.thing, place));
    const main = ok[0];
    const second = main && ok.find((a) => AIR.has(a.thing) !== AIR.has(main.thing));
    const fresh = held.length && place === was && l.start - held[0]!.at < DWELL;
    if (main && !fresh) {
      const same = place === was && held.find((h) => h.thing === main.thing && h.gone === main.gone);
      held = [same || main, ...(second ? [second] : [])];
      quiet = 0;
    } else if (place !== was || (++quiet > 2 && !fresh)) {
      held = [{ thing: pick(OWN[place], s, 2), gone: false, at: Math.max(0, l.start - 0.1) }];
      quiet = 0;
    }
    return { place, cast: held, jolt: jolted(l), start: l.start, end: l.end, seed: s };
  });
}

/** How much there is to see in these lyrics, 0..1. */
export const vividness = (lines: Line[]) => (lines.length ? lines.filter((l) => l.words.some((w) => HAPPENING.has(bare(w.text)) || PLACE_OF.has(bare(w.text)) || (w.icon && FROM_PICTURE[w.icon]))).length / lines.length : 0);
