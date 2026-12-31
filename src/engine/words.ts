import type { IconName } from "../generated/icons.ts";
import type { Act } from "./plan.ts";
import type { Word } from "./types.ts";

// Words that can turn into a picture. English first, plus common song words from a few other languages.
const PICTURES: Partial<Record<IconName, string>> = {
  star: "सितारा सितारे तारा तारे तारों star stars starlight superstar estrella estrellas sitara sitare tara taare",
  "shooting-star": "shooting shootin comet meteor",
  heart: "heartbeat darling heart hearts love loved lover lovers loving amor corazon dil pyaar pyar ishq mohabbat coeur amour",
  "heart-break": "separated betrayal heartbreak heartbroken heartbreaker broken breakup",
  car: "car cars drive driving drove ride ridin whip benz bmw porsche lambo ferrari bentley cadillac carro gaadi",
  sneaker: "shoe shoes sneaker sneakers kicks jordans nikes nike yeezys",
  fire: "आग fire fires flame flames burn burning burnt burns blaze fuego aag lit",
  moon: "चाँद रात रातें रातों चाँदनी moon moonlight midnight night nights tonight luna noche chand chaand raat raatein nuit",
  sun: "सूरज धूप sun sunshine sunlight sunrise sunset sunny summer sol suraj soleil",
  "cloud-rain": "बारिश सावन rain rains raining rainy storm stormy lluvia baarish barish",
  drop: "आँसू पानी lagrima lagrimas tear tears cry crying cried drip dripping water blood sweat aansu agua",
  snowflake: "snow ice icy cold frozen freeze winter frost",
  lightning: "lightning thunder electric electricity shock power flash flashing",
  eye: "आँख आँखें आँखों नज़र नज़रें नैना eye eyes see seeing look looking watch watching vision ojos aankhen aankhon nazar nain",
  "hand-waving": "hello hey goodbye bye wave adios hola",
  crown: "king kings queen queens crown throne royal royalty rey reina raja rani",
  diamond: "diamond diamonds jewel jewels gem jewelry bling shine shining heera",
  "airplane-tilt": "fly flying flew flight plane jet airplane airport",
  train: "train trains railway station",
  boat: "ship ships",
  sailboat: "boat boats sail sailing",
  house: "घर home house houses apartment room rooms casa ghar mansion",
  door: "door doors",
  key: "key keys",
  phone: "phone call calling called calls telephone ring ringing dial",
  clock: "वक़्त पल time clock hour hours minute minutes seconds tiempo waqt",
  "music-notes": "drum flute music song songs melody sing singing sang tune musica gaana",
  microphone: "mic microphone rap",
  guitar: "guitar guitars",
  "piano-keys": "piano",
  money: "पैसा पैसे money cash dollar dollars bills rich dinero paisa bands racks",
  "coin-vertical": "gold golden coin coins penny",
  bed: "नींद bed sleep sleeping asleep pillow sheets",
  cloud: "cloud clouds बादल badal सपना सपने ख़्वाब ख़्वाबों dream dreams dreaming dreamin sueño khwab sapna",
  "person-arms-spread": "free freedom alive",
  "hands-clapping": "clap clapping applause",
  "person-simple-swim": "swim swimming swam",
  couch: "couch sofa",
  wall: "wall walls",
  siren: "siren sirens police cops",
  "paw-print": "wolf wolves tiger lion beast animal animals monster",
  ladder: "ladder climb climbing",
  "gas-pump": "gas gasoline",
  "flying-saucer": "ufo spaceship",
  coffee: "coffee tea cup",
  wine: "wine champagne glass",
  "beer-stein": "beer beers",
  martini: "drink drinks drinking drunk cocktail vodka liquor whiskey tequila",
  cigarette: "smoke smoking cigarette cigarettes",
  pill: "drug drugs pill pills medicine",
  skull: "dead death die dying died kill killed killing grave bones",
  ghost: "ghost ghosts haunt haunted haunting",
  brain: "mind brain memory memories think thinking thoughts yaad yaadein",
  bird: "bird birds dove wings",
  butterfly: "butterfly butterflies",
  dog: "dog dogs",
  cat: "cat cats kitty",
  fish: "fish",
  horse: "horse horses pony cowboy",
  flower: "फूल गुलाब flower flowers blossom bloom flor flores phool",
  "flower-tulip": "rose roses garden gulab",
  tree: "tree trees forest woods",
  leaf: "leaf leaves autumn",
  mountains: "mountain mountains hill hills",
  waves: "समंदर सागर दरिया लहरें ocean sea waves river drown drowning mar samundar dariya",
  island: "island beach paradise",
  "globe-hemisphere-west": "दुनिया जहाँ world earth globe mundo duniya monde",
  planet: "planet planets space universe galaxy saturn mars",
  rocket: "rocket launch",
  bomb: "bomb bombs explode explosion boom",
  target: "aim target",
  trophy: "win winning winner champion champions victory",
  "game-controller": "game games play playing playin player",
  book: "book books story stories page pages read",
  pencil: "write writing wrote written pen",
  envelope: "letter letters mail",
  "chat-circle": "talk talking say saying said speak words text texting",
  lock: "lock locked prison cage",
  wind: "हवा साँस साँसें साँसों wind winds breeze breathe breath blow hawa",
  hourglass: "wait waiting forever always patience",
  city: "शहर city cities town downtown skyline shehar",
  buildings: "building buildings tower streets street store stores",
  "road-horizon": "रास्ता रास्ते राह सड़क raasta raaste road roads highway miles",
  "map-pin": "place places here",
  compass: "lost find finding searching",
  umbrella: "umbrella",
  sunglasses: "sunglasses shades cool",
  dress: "dress skirt",
  "t-shirt": "shirt jacket clothes jeans",
  "high-heel": "heels stilettos",
  handbag: "bag purse gucci prada",
  "hands-praying": "prayer pray promise rab maula dua",
  cross: "god jesus lord heaven angel angels holy church hell pray dios rabba",
  smiley: "हँसी मुस्कान smile smiling smiles happy laugh laughing laughter sonrisa",
  "smiley-sad": "sorrow sad lonely alone sorry triste tanha",
  "hand-fist": "fight fighting fighter strong punch",
  "hand-peace": "peace",
  "magic-wand": "magic magical spell",
  balloon: "balloon balloons",
  gift: "gift present",
  cake: "birthday cake",
  confetti: "festival fireworks wedding party parties celebrate celebration fiesta",
  "disco-ball": "नाच dance dancing dancin dancer disco club baila bailar naach nacho",
  lamp: "light lights lamp lucer roshni",
  television: "tv television screen movie movies",
  radio: "radio",
  headphones: "headphones listen listening",
  "vinyl-record": "record records vinyl dj",
  motorcycle: "motorcycle bike",
  footprints: "walk walking walked steps footsteps",
  "person-simple-run": "run running runnin ran chase chasing",
  infinity: "infinity endless eternity",
  baby: "baby babies child",
  alien: "alien aliens",
  robot: "robot machine",
  "ice-cream": "sweet candy sugar honey",
  cherries: "cherry cherries",
  bandaids: "hurt pain hurting scar scars wound dard",
  link: "chain chains",
  flag: "flag",
  "speaker-high": "loud louder bass noise scream screaming shout",
  bell: "bell bells",
  alarm: "wake awake morning alarm subah",
  "arrow-up": "up higher high rise rising",
  "arrow-down": "down fall falling fell low",
  knife: "knife blade cut",
  camera: "picture pictures photo photos photograph camera",
};
/** One spelling for matching: lower case, no punctuation, no Latin accents, no Hindi nukta, one kind of nasal mark. */
export const bare = (w: string) =>
  w
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f\u093c]/g, "")
    .replace(/\u0901/g, "\u0902")
    .normalize("NFC")
    .replace(/['’]s$/u, "")
    .replace(/[^\p{L}\p{N}\p{M}]/gu, "");
/** What a word means, for looking things up. Words that were never part of a lyric line stand for themselves. */
export const sense = (w: Pick<Word, "text" | "mean">) => w.mean ?? bare(w.text);
const LOOKUP = new Map<string, IconName>();
for (const [icon, list] of Object.entries(PICTURES)) for (const w of list!.split(" ")) LOOKUP.set(bare(w), icon as IconName);
export const iconFor = (w: string): IconName | undefined => LOOKUP.get(bare(w));

// Words that move the way they mean, and words that are a colour. Kept to clear cases: "down" and "up" are in every song.
const ACTING: Partial<Record<Act, string>> = {
  fall: "fall falls falling fallin fell drop drops dropping collapse crash crashing sink sinking drown drowning गिर गिरा caer caigo",
  rise: "rise rising fly flying flyin flew soar soaring float floating climb climbing उड़ उड़ान volar vuelo",
  shake: "shake shaking shook tremble trembling shiver earthquake rumble quake",
  grow: "grow growing grew bigger huge giant louder",
  scatter: "break breaking broke broken shatter shattered explode explosion boom apart pieces टूट टूटा",
  wave: "wave waves sway swaying swing swinging लहर olas",
  spin: "spin spinning spun twirl whirl dizzy spiral circles",
  whisper: "whisper whispers whispering quiet silence silent hush softly shh ख़ामोश silencio",
  slam: "hit punch slam knock smash stomp kick bang",
};
const TINTS: [number, string][] = [
  [25, "red crimson rojo roja laal लाल"], [52, "orange naranja"], [82, "gold golden yellow amarillo dorado sona sunehra पीला सुनहरा"],
  [148, "green verde hara हरा"], [258, "blue azul neela नीला"], [303, "purple violet lavender morado"], [352, "pink rosa gulabi गुलाबी"],
];
const ACT_OF = new Map(Object.entries(ACTING).flatMap(([act, list]) => list!.split(" ").map((w) => [bare(w), act as Act] as const)));
const HUE_OF = new Map(TINTS.flatMap(([hue, list]) => list.split(" ").map((w) => [bare(w), hue] as const)));
export const actFor = (w: string): Act | undefined => ACT_OF.get(bare(w));
export const hueFor = (w: string): number | undefined => HUE_OF.get(bare(w));

const FILLER = new Set(
  `a an the and but or of to in on at by for from with as is am are was were be been it its it's i i'm im me my you your youre you're u
  he she we they them his her him our us this that these those so if then than just do does did don't dont not no can will would could
  should what when where who how all there oh ooh uh yeah ya la na mm hmm ay ayy hey got get let i'll i've you've he's she's we're ain't
  y el la los las un una de en con que mi tu su se me te lo es por para le et
  का के की को से है हैं हूँ हो में मैं ये वो ना भी तो और जो तू तुम ही पे ने कि je de du des ka ke ki ko se hai hain hi mein main ye ho na ne`
    .split(/\s+/)
    .map(bare),
);
export const isFiller = (w: string) => FILLER.has(bare(w));

const set = (s: string) => new Set(s.split(/\s+/).map(bare));
export const MOODS = {
  sad: set(
    `sorrow separated betrayal far death poison memory forget cry crying tears tear lonely alone goodbye miss missing gone sorry hurt hurts pain broken heartbreak sad lost leave leaving left cold
    die dying empty regret fade fading without apart triste llorar soledad tanha judaa dard aansu bichhad
    दर्द आँसू तन्हा जुदा जुदाई रोना अलविदा बिछड़ ग़म`,
  ),
  hype: set(
    `gun enemy sword anger lion brother money run fight win king boss power fire bang gang shoot shootin gun kill rich cash racks whip flex hustle beast wild loud bitch
    fuck shit damn bounce drop turnt savage war hard`,
  ),
  love: set(
    `darling together hug lips heartbeat wedding beautiful meet soul love heart kiss baby hold touch forever yours mine darling lips eyes close tender amor corazon beso dil pyaar ishq mohabbat jaan
    sanam saath tere tera
    दिल प्यार इश्क़ मोहब्बत जान सनम साथ तेरे तेरा तेरी`,
  ),
  party: set(`drum festival clap drunk dance dancing party tonight club dj floor hands jump move body music celebrate fiesta baila weekend shake groove disco naach`),
  night: set(`wake sleep darkness night midnight tonight moon stars lights neon city dark dream dreams drive highway streets luna noche raat chand
    रात चाँद शहर ख़्वाब`),
  playful: set(`laugh butterfly kite childhood swing flower sunshine summer happy smile sweet candy sugar funny silly colour color colors yellow blue pink bubble ice cream cherry friends`),
};
export type Mood = keyof typeof MOODS;
