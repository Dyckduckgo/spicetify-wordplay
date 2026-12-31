import { clamp, hash } from "./math.ts";
import type { Place, Thing } from "./reader.ts";
import type { Analysis, LyricStyle, Lyrics, Track } from "./types.ts";
import { MOODS, type Mood, bare, sense } from "./words.ts";

/** The way words are lettered in Story: a typeface and how it is set. */
export type Voice = "poster" | "wide" | "serif" | "block" | "hand" | "duet" | "typewriter" | "gothic" | "filmi" | "retro";
/** How a word comes on. */
export type Entrance = "rise" | "drop" | "slam" | "type" | "cascade" | "flip" | "slide" | "focus" | "swing" | "stretch" | "gather" | "wave";
/** What the finished picture is developed like, the way films are graded. */
export type Grade = "clean" | "noir" | "film" | "golden" | "cold" | "neon" | "pastel" | "royal" | "blood" | "acid" | "dream" | "sepia";

export interface World {
  /** Styles that suit it (above zero) and styles that do not. */
  looks: Partial<Record<LyricStyle, number>>;
  /** Where its songs happen when a line does not say. */
  homes: readonly Place[];
  /** Who or what is there when a line names nothing. */
  cast: readonly Thing[];
  /** Who makes the music. */
  players: readonly Thing[];
  voices: readonly Voice[];
  entrances: readonly Entrance[];
  grades: readonly Grade[];
  /** How lively it is by itself, 0..1. */
  drive: number;
}
const w = (looks: World["looks"], homes: string, cast: string, players: string, voices: string, entrances: string, grades: string, drive: number): World => ({
  looks, drive,
  homes: homes.split(" ") as Place[], cast: cast.split(" ") as Thing[], players: players.split(" ") as Thing[], voices: voices.split(" ") as Voice[], entrances: entrances.split(" ") as Entrance[], grades: grades.split(" ") as Grade[],
});
export const WORLDS = {
  filmi: w({ story: 0.7, petals: 0.72, stardust: 0.25, portrait: 0.3, rain: 0.1, torn: -0.7, laser: -0.5, blocks: -0.4, pixel: -0.4, comic: -0.4, tower: -0.3 }, "palace river field mountains night heaven", "scarf couple candles falling-petals lanterns swing", "singer guitarist", "duet serif filmi", "focus cascade rise gather", "royal golden dream", 0.4),
  filmisad: w({ story: 0.85, rain: 0.25, stardust: 0.35, petals: 0.2, portrait: 0.3, torn: -0.7, laser: -0.7, blocks: -0.6, comic: -0.8, cutout: -0.6, tower: -0.4, pixel: -0.3 }, "storm night river room train mountains", "person-alone far-apart person-sitting candles train", "guitarist singer", "duet serif", "focus gather rise stretch", "cold film dream", 0.25),
  filmiparty: w({ story: 0.45, laser: 0.3, blocks: 0.35, comic: 0.25, portrait: 0.35, cutout: 0.2, rain: -0.8, petals: -0.2, pixel: -0.4, doodle: -0.3 }, "stage club palace street city", "dancer bhangra disco-ball fireworks", "singer dj bhangra", "filmi block poster", "slam drop swing slide", "royal neon acid", 0.85),
  sufi: w({ story: 0.6, petals: 0.45, stardust: 0.5, portrait: 0.2, laser: -0.6, comic: -0.8, pixel: -0.6, torn: -0.5, blocks: -0.3 }, "palace desert heaven night river", "candles lanterns person-praying dancer", "singer", "duet serif", "focus gather wave", "golden royal", 0.45),
  punjabi: w({ story: 0.35, blocks: 0.5, comic: 0.3, portrait: 0.5, cutout: 0.1, laser: 0.1, rain: -0.6, petals: -0.3, pixel: -0.4, doodle: -0.4 }, "field street road city palace", "motorbike car bhangra falling-money rapper", "bhangra rapper singer", "filmi block poster", "slam drop slide swing", "golden film neon", 0.8),
  hiphop: w({ blocks: 0.55, tower: 0.35, torn: 0.05, story: 0.25, comic: 0.42, portrait: 0.5, petals: -0.8, rain: -0.4, doodle: -0.4, pixel: -0.3 }, "street city road stage", "rapper car person-walking falling-money", "rapper dj", "block poster gothic", "slam slide drop", "film clean noir", 0.75),
  trap: w({ blocks: 0.4, tower: 0.3, torn: 0.3, story: 0.3, neon: 0.2, portrait: 0.5, stardust: 0.1, petals: -0.9, cutout: -0.4, doodle: -0.5 }, "street city night fire club", "rapper car smoke person-alone lightning", "rapper dj", "gothic block wide", "slam focus slide", "noir blood acid", 0.7),
  pop: w({ story: 0.35, cutout: 0.3, blocks: 0.15, stardust: 0.2, portrait: 0.25, comic: 0.15, torn: -0.3 }, "city sky stage beach night", "dancer couple balloons person-walking", "singer dancer", "poster wide serif", "rise slide drop flip", "clean pastel neon", 0.6),
  kpop: w({ cutout: 0.35, stardust: 0.3, laser: 0.25, story: 0.25, comic: 0.5, portrait: 0.35, blocks: 0.2, rain: -0.4, torn: -0.3, petals: -0.2 }, "stage sky city club space", "dancer fireworks butterflies disco-ball", "dancer singer dj", "wide retro poster", "flip slide slam drop", "pastel neon acid", 0.85),
  rock: w({ torn: 0.6, story: 0.35, blocks: 0.15, portrait: 0.35, petals: -0.7, pixel: -0.5, cutout: -0.4, doodle: -0.3 }, "stage road storm desert city", "guitarist person-walking car lightning", "guitarist singer", "poster block typewriter", "slam shake slide drop".replace("shake ", ""), "film noir blood", 0.75),
  metal: w({ torn: 0.75, story: 0.35, portrait: 0.25, petals: -1, pixel: -1, cutout: -1, doodle: -1, neon: -0.6, comic: -0.4, stardust: -0.3 }, "cathedral fire storm stage", "guitarist lightning person-alone broken-glass", "guitarist", "gothic block", "slam drop", "blood noir", 0.95),
  edm: w({ laser: 0.7, stardust: 0.45, tunnel: 0.25, story: 0.2, neon: 0.1, petals: -0.7, doodle: -0.6, torn: -0.3, rain: -0.5 }, "club space stage sky", "dj dancer disco-ball fireworks shooting-stars", "dj", "wide poster retro", "stretch flip slam gather", "neon acid clean", 0.9),
  synth: w({ laser: 0.45, neon: 0.5, story: 0.4, tunnel: 0.3, portrait: 0.25, petals: -0.6, doodle: -0.5, cutout: -0.3 }, "road city club beach space", "car motorbike person-walking dancer", "dj dancer", "retro wide poster", "stretch slide focus", "neon film", 0.65),
  rnb: w({ neon: 0.5, story: 0.45, stardust: 0.35, portrait: 0.4, tunnel: 0.15, torn: -0.6, comic: -0.4, laser: -0.2, cutout: -0.2, pixel: -0.2 }, "city street room night beach", "couple hug car person-alone smoke", "singer dancer", "serif wide duet", "focus rise stretch wave", "film neon cold", 0.4),
  indie: w({ story: 0.55, doodle: 0.4, stardust: 0.2, portrait: 0.1, cutout: 0.15, pixel: 0.1, laser: -0.6, blocks: -0.4, neon: -0.1, tower: -0.1 }, "field sea mountains road room", "person-walking swing couple tree birds", "guitarist", "hand typewriter serif", "type cascade rise wave", "film pastel golden", 0.4),
  folk: w({ story: 0.65, doodle: 0.35, petals: 0.05, laser: -0.9, neon: -0.6, blocks: -0.5, comic: -0.5, tower: -0.3, torn: -0.2 }, "mountains field forest sea road", "campfire guitarist person-walking house birds", "guitarist", "hand serif typewriter", "type rise cascade", "golden film sepia", 0.35),
  country: w({ story: 0.65, doodle: 0.2, cutout: 0.1, blocks: 0.05, laser: -0.9, neon: -0.2, pixel: -0.5, stardust: -0.1 }, "field road desert mountains", "car guitarist campfire house couple", "guitarist", "poster hand serif", "rise slide drop", "golden film sepia", 0.55),
  latin: w({ story: 0.45, cutout: 0.35, blocks: 0.2, neon: 0.2, portrait: 0.35, laser: 0.15, rain: -0.4, pixel: -0.5, torn: -0.3 }, "beach street club stage night", "dancer couple car fireworks", "dancer singer dj", "filmi poster wide", "swing slide drop slam", "golden neon acid", 0.8),
  afro: w({ story: 0.45, cutout: 0.35, blocks: 0.2, portrait: 0.4, stardust: 0.1, torn: -0.5, pixel: -0.5, rain: -0.4 }, "beach club street desert", "dancer couple birds fireworks", "dancer singer dj", "retro filmi poster", "wave swing slide", "golden acid clean", 0.7),
  jazz: w({ story: 0.45, neon: 0.35, doodle: 0.1, portrait: 0.35, laser: -1, comic: -0.5, torn: -0.4, blocks: -0.4 }, "city street room night", "singer couple smoke person-walking", "singer", "serif retro duet", "rise focus wave", "sepia noir film", 0.35),
  lofi: w({ pixel: 0.75, story: 0.3, doodle: 0.25, rain: 0.2, laser: -0.8, torn: -0.7, blocks: -0.6, comic: -0.5 }, "room night city train", "person-sitting headphones clock smoke", "headphones", "typewriter hand", "type cascade focus", "film dream pastel", 0.2),
  ballad: w({ story: 0.6, rain: 0.5, stardust: 0.4, petals: 0.1, portrait: 0.2, laser: -0.9, blocks: -0.6, comic: -0.9, torn: -0.6, tower: -0.4 }, "room storm sea night", "person-alone person-sitting couple-parting candles", "singer", "serif duet hand", "focus rise gather", "cold film noir", 0.2),
  epic: w({ story: 0.55, stardust: 0.5, tunnel: 0.3, petals: -0.2, comic: -0.8, pixel: -0.6, doodle: -0.6, cutout: -0.5 }, "mountains space heaven cathedral sea", "birds lanterns person-alone lightning", "singer", "serif poster gothic", "focus stretch gather", "cold golden noir", 0.5),
} as const satisfies Record<string, World>;
export type WorldId = keyof typeof WORLDS;


/** Well-known artists, by world. Anyone else is placed by genre, language and how the song feels. */
const ARTISTS = `
filmisad: arijit singh, atif aslam, b praak, jubin nautiyal, mustafa zahid, ankit tiwari, stebin ben, sachet parampara, vishal mishra, payal dev
filmi: pritam, a r rahman gold, shreya ghoshal, armaan malik soft, darshan raval, mohit chauhan, sonu nigam, kk, shaan, udit narayan retro, kumar sanu retro, alka yagnik retro, kavita krishnamurthy retro, sunidhi chauhan, javed ali, papon, shilpa rao, jonita gandhi, asees kaur, tulsi kumar, neeti mohan, monali thakur, sachin jigar, shankar ehsaan loy, amit trivedi, vishal shekhar, salim sulaiman, ajay atul, mithoon sad, jeet gannguli, tanishk bagchi, himesh reshammiya, palak muchhal, sid sriram soft, anirudh ravichander wild, yuvan shankar raja, harris jayaraj, ilaiyaraaja retro, s p balasubrahmanyam retro, k s chithra, hariharan, shankar mahadevan, haricharan, devi sri prasad party, thaman s party, g v prakash kumar, santhosh narayanan, sushin shyam
filmi: kishore kumar retro, lata mangeshkar retro, mohammed rafi retro, asha bhosle retro, r d burman retro, mukesh retro, hemant kumar retro, manna dey retro, talat mahmood retro, laxmikant pyarelal retro, bappi lahiri retro party
filmiparty: neha kakkar, badshah, yo yo honey singh, mika singh, guru randhawa, benny dayal, nakash aziz, dhvani bhanushali, aastha gill, nora fatehi, daler mehndi, meet bros, sukhbir, akull
sufi: nusrat fateh ali khan, rahat fateh ali khan, abida parveen, kailash kher, sabri brothers, wadali brothers, ali sethi, coke studio, jagjit singh, ghulam ali, mehdi hassan, hans raj hans, richa sharma, harshdeep kaur, nooran sisters
punjabi: diljit dosanjh gold, sidhu moose wala dark, karan aujla, shubh dark, ammy virk, hardy sandhu, jassie gill, garry sandhu, parmish verma, mankirt aulakh, amrit maan, tarsem jassar, satinder sartaaj soft, babbu maan, gurdas maan retro, jazzy b, prem dhillon, arjan dhillon, nimrat khaira, sunanda sharma, imran khan, bohemia dark, navaan sandhu, cheema y, tegi pannu, jordan sandhu, kaka, jaani soft, gippy grewal, himmat sandhu, panjabi mc retro, wazir patar dark, gur sidhu
rnb: ap dhillon purple, gurinder gill, the prophec, pav dharia, intense, zaeden, zack knight, king india
hiphop: divine, emiway bantai, raftaar, seedhe maut dark, prabh deep, kr na, ikka, naezy, dino james, brodha v, hanumankind, karma, fotty seven, young stunners, talha anjum, paal dabba
trap: mc stan red
indie: prateek kuhad soft, anuv jain soft, the local train, when chai met toast bright, taba chake, osho jain, raghav chaitanya, lifafa, peter cat recording co, parvaaz, the yellow diary, aditya rikhari sad, talwiinder, hasan raheem, abdul hannan, maanu, kushagra, iqlipse nova, dream note, chaar diwaari wild, faheem abdullah, rito riba, sanjith hegde, zubeen garg, euphoria
edm: ritviz bright, nucleya wild, lost stories, kshmr, dualist inquiry
synth: the weeknd red, kavinsky, the midnight, m83, chromatics, gunship, a-ha, depeche mode dark, new order, duran duran, tears for fears, eurythmics, pet shop boys, the human league, hall & oates
hiphop: kendrick lamar, j cole, eminem dark, jay-z, nas, kanye west, ye, drake, 50 cent, snoop dogg, dr dre, 2pac, the notorious b i g, ice cube, lil wayne, big sean, logic, joey bada$$, tyler the creator bright wild, asap rocky, a$ap rocky, mac miller soft, childish gambino, outkast, run-d m c, wu-tang clan, a tribe called quest, nicki minaj pink, cardi b, megan thee stallion, doechii, missy elliott, stormzy, dave, central cee, little simz, nf dark, macklemore, kid cudi purple, lil nas x wild, jack harlow, dababy, coolio, cypress hill, beastie boys, gang starr, mf doom
trap: travis scott, future purple, 21 savage dark, playboi carti red, metro boomin dark, gunna, young thug, lil baby, lil uzi vert purple, migos, offset, quavo, don toliver purple, juice wrld sad, xxxtentacion dark sad, lil peep pink sad, trippie redd red, ski mask the slump god, pop smoke blue, ken carson, yeat, kodak black, polo g, lil durk, post malone, suicideboys dark, $uicideboy$ dark, night lovell dark, ghostemane dark, bladee, lil tecca, iann dior, the kid laroi
pop: taylor swift, ariana grande pink soft, dua lipa bright retro, olivia rodrigo purple, sabrina carpenter bright retro, chappell roan wild pink, harry styles bright retro, ed sheeran, justin bieber, shawn mendes, selena gomez, demi lovato, miley cyrus, katy perry bright, lady gaga wild, rihanna, beyonce gold, britney spears pink, kesha wild, pink, sia, halsey blue, charlie puth, meghan trainor bright, camila cabello, tate mcrae, charli xcx green wild, troye sivan, conan gray, one direction, zayn dark, niall horan, maroon 5, onerepublic, jonas brothers, bruno mars retro gold, lizzo bright, ava max, bebe rexha, ellie goulding, jessie j, p!nk, christina aguilera, madonna retro, michael jackson retro, prince purple retro, whitney houston retro, abba retro bright, benson boone, teddy swims, alex warren, gracie abrams soft, addison rae, raye, lola young, natasha bedingfield, robyn, carly rae jepsen bright
ballad: adele, sam smith, lewis capaldi, billie eilish dark, lana del rey retro, celine dion, james arthur, tom odell, birdy, passenger, james blunt, john legend, christina perri, aurora, dean lewis, calum scott, jp saxe, james bay, olivia dean
kpop: bts purple, blackpink pink dark, twice bright, stray kids dark red, newjeans bright soft, seventeen bright, exo, aespa purple, le sserafim, itzy bright, red velvet red, enhypen dark, txt soft, tomorrow x together soft, ive, nct 127 green, nct dream, got7, bigbang, 2ne1, girls generation bright, ateez dark, mamamoo, babymonster, illit soft, psy bright, jung kook, jimin, v, lisa, jennie, rose, g-dragon wild, iu soft, zico, dean, katseye
rock: queen retro, led zeppelin retro, pink floyd dark, the rolling stones retro, the beatles retro bright, guns n roses, ac/dc red, aerosmith, bon jovi, u2, foo fighters, nirvana dark, pearl jam, soundgarden dark, red hot chili peppers red, the killers, muse dark, radiohead cold, arctic monkeys dark, the strokes, the smiths retro, the cure dark, oasis, blur, green day green, blink-182 bright, sum 41, paramore, my chemical romance dark red, fall out boy, panic! at the disco, linkin park dark, evanescence dark, three days grace dark, skillet, thirty seconds to mars, imagine dragons, twenty one pilots, the black keys, royal blood, greta van fleet, maneskin wild, måneskin wild, the neighbourhood dark, nickelback, creed, 3 doors down, the who retro, deep purple, the doors retro, jimi hendrix retro wild, eagles retro gold, fleetwood mac retro, journey retro, toto retro, kiss red, scorpions, the police, david bowie retro wild, junoon, strings, noori, jal, fossils, indian ocean
metal: metallica dark, iron maiden, slipknot red, rammstein red, system of a down red, black sabbath dark, megadeth, slayer red, pantera, korn, disturbed, avenged sevenfold, bring me the horizon, architects, gojira, tool dark, ghost, sleep token dark, motorhead, judas priest, lamb of god, trivium, bloodywood, limp bizkit, rage against the machine red, marilyn manson red, nightwish, opeth, meshuggah, deftones dark, babymetal
edm: daft punk gold, avicii, calvin harris bright, david guetta, marshmello bright, alan walker blue, skrillex, deadmau5, martin garrix, tiesto, tiësto, zedd, the chainsmokers, kygo bright, swedish house mafia, diplo, major lazer bright, dj snake wild, steve aoki, hardwell, armin van buuren, above & beyond, eric prydz, disclosure, flume, odesza soft, porter robinson soft, madeon, illenium soft, seven lions, fred again, peggy gou, fisher, john summit, justice, the prodigy wild, fatboy slim, faithless, robin schulz, lost frequencies, meduza, imanbek, anyma dark, tale of us, bicep, aphex twin, the chemical brothers, rufus du sol, rüfüs du sol, four tet, bonobo soft, jamie xx, clean bandit, jonas blue, galantis bright, kaskade, eiffel 65 blue, gigi d agostino, dj khaled
rnb: sza soft, frank ocean, daniel caesar gold, brent faiyaz dark, giveon, usher, chris brown, summer walker, kehlani, h e r, jhene aiko soft, khalid, partynextdoor purple, bryson tiller, tory lanez, ne-yo, alicia keys, miguel, 6lack dark, steve lacy, kali uchis pink, victoria monet, tems, snoh aalegra, ella mai, jorja smith, lucky daye, solange, erykah badu, d angelo, lauryn hill, tlc, destiny s child, boyz ii men, mary j blige, aaliyah, r kelly, trey songz, omarion, tinashe, doja cat wild pink, silk sonic retro gold, leon thomas, mariah the scientist, coco jones, ravyn lenae, normani, dvsn dark, joji sad dark, keshi, dpr ian dark
indie: tame impala purple wild, glass animals bright wild, gorillaz wild green, mgmt wild, foster the people bright, the 1975, cigarettes after sex dark, beach house soft, mac demarco soft, clairo soft, phoebe bridgers cold sad, mitski, lorde, florence + the machine, arcade fire, vampire weekend bright, two door cinema club bright, alt-j, the xx dark, bastille, hozier green, vance joy bright, of monsters and men, the lumineers, wallows bright, dayglow bright, rex orange county bright soft, boy pablo, men i trust soft, still woozy, cuco, omar apollo, lizzy mcalpine soft, girl in red red, beabadoobee, dominic fike, bon iver cold, sufjan stevens soft, elliott smith sad, big thief, japanese breakfast, faye webster, tv girl retro, mazzy star dark, wave to earth soft, current joys, the marias retro, sombr, djo, role model, royel otis bright, laufey soft
folk: noah kahan, mumford & sons, john denver, bob dylan retro, simon & garfunkel retro, joni mitchell retro, cat stevens retro, nick drake, fleet foxes, iron & wine, gregory alan isakov, ben howard, john mayer, jack johnson bright, jason mraz bright, tracy chapman, damien rice sad, the paper kites, leonard cohen dark, novo amor cold, vashti bunyan, first aid kit, caamp
country: morgan wallen, luke combs, chris stapleton, zach bryan, johnny cash dark, dolly parton bright, willie nelson, kacey musgraves soft, carrie underwood, blake shelton, tim mcgraw, garth brooks, shania twain, lainey wilson, jelly roll, cody johnson, megan moroney, ella langley, shaboozey, old dominion, dan + shay, kane brown, thomas rhett, tyler childers, hank williams retro, george strait
latin: bad bunny, karol g pink, j balvin bright, daddy yankee, luis fonsi, shakira, ozuna, maluma, rauw alejandro purple, anuel aa dark, nicky jam, becky g, rosalia red, rosalía red, enrique iglesias, marc anthony, romeo santos, aventura, prince royce, don omar, wisin, wisin & yandel, farruko, myke towers, feid green, peso pluma, junior h dark, natanael cano, fuerza regida, grupo frontera, christian nodal, carin leon, young miko, tito double p, manu chao, carlos vives, juanes, mana, maná, luis miguel retro, celia cruz retro, buena vista social club retro, anitta, ivete sangalo, jorge ben jor retro, gipsy kings, camilo soft, sebastian yatra soft, manuel turizo, kali uchis, quevedo, bizarrap, el alfa, tokischa, ivan cornejo sad
afro: burna boy, wizkid, davido, rema, ckay, asake, ayra starr, tyla bright, omah lay, fireboy dml, libianca, joeboy, kizz daniel, tiwa savage, black coffee, uncle waffles, angelique kidjo, fela kuti retro, youssou n dour, bob marley green retro, bob marley & the wailers green retro, sean paul, shaggy, damian marley, popcaan, vybz kartel, koffee, chronixx, ub40, jimmy cliff retro, inner circle
jazz: frank sinatra, nat king cole, ella fitzgerald, louis armstrong, billie holiday, nina simone, miles davis blue, chet baker, tony bennett, michael buble, michael bublé, norah jones, diana krall, amy winehouse red, etta james, ray charles, stevie wonder bright, marvin gaye, aretha franklin, al green, bill withers, sade, gregory porter, john coltrane, dean martin, melody gardot, peggy lee, postmodern jukebox, earth wind & fire gold, bee gees gold, donna summer, chic, kool & the gang gold, jamiroquai, james brown
lofi: lofi girl, jinsang, idealism, nujabes, potsu, kudasai, powfu, j dilla, tomppabeats, bsd u, joakim karud, saib, lofi fruits music, eevee, rook1e, sleepy hallow
epic: hans zimmer, ludwig goransson, two steps from hell, audiomachine, john williams, ramin djawadi, thomas bergersen, howard shore, ludovico einaudi cold, max richter cold, yiruma soft, enya soft, sigur ros cold, sigur rós cold, coldplay bright, woodkid dark, lindsey stirling, loreena mckennitt, vangelis retro, bear mccreary, ennio morricone, yann tiersen, explosions in the sky, hiroyuki sawano, joe hisaishi bright
pop: yoasobi purple, ado blue dark, kenshi yonezu, lisa jp red, official hige dandism, aimyon, fujii kaze, radwimps, eve, vaundy, mrs green apple green, miki matsubara retro, mariya takeuchi retro, jay chou, teresa teng retro, stromae wild, indila, angele, aya nakamura gold, edith piaf retro, rammstein red
`;
const TRAITS = new Set<string>(["dark", "red", "blue", "pink", "green", "gold", "purple", "bright", "retro", "soft", "wild", "sad", "party", "cold"]);
const WHO = new Map<string, { world: WorldId; traits: Set<string> }>();
for (const line of ARTISTS.trim().split("\n")) {
  const cut = line.indexOf(":");
  for (const entry of line.slice(cut + 1).split(",")) {
    const parts = entry.trim().split(/\s+/);
    const traits = new Set<string>();
    // The last words are traits, unless they are all there is to the name.
    while (parts.length > 1 && TRAITS.has(parts[parts.length - 1]!)) traits.add(parts.pop()!);
    const key = bare(parts.join(""));
    if (!WHO.has(key)) WHO.set(key, { world: line.slice(0, cut) as WorldId, traits });
  }
}
export function knownArtist(names: string) {
  for (const n of names.split(/,|&|\bx\b|\bfeat\.?|\bft\.?|;|\//i)) {
    const hit = WHO.get(bare(n.replace(/\s+/g, "")));
    if (hit) return hit;
  }
  return WHO.get(bare(names.replace(/\s+/g, ""))) ?? null;
}

/** Genre names, from Spotify or anywhere else, to worlds. The first match wins, so the specific come before the broad. */
const GENRES: [RegExp, WorldId][] = [
  [/qawwali|sufi|ghazal|devotional.*urdu/i, "sufi"],
  [/bhangra|punjabi/i, "punjabi"],
  [/desi hip|indian hip|hindi hip|urdu hip/i, "hiphop"],
  [/bollywood|filmi|hindi|desi|indian pop|tamil|telugu|kollywood|tollywood|malayalam|marathi|kannada|regional indian/i, "filmi"],
  [/k-?pop|korean/i, "kpop"],
  [/metal|hardcore|djent|screamo/i, "metal"],
  [/trap|drill|phonk|cloud rap|rage/i, "trap"],
  [/lo-?fi|chillhop|study|video game|chiptune|vaporwave/i, "lofi"],
  [/synthwave|synth-?pop|new wave|80s|retrowave|darkwave/i, "synth"],
  [/latin|reggaeton|urbano|salsa|bachata|cumbia|corrido|mexican|tropical|samba|sertanejo|brazil|funk carioca/i, "latin"],
  [/afro|amapiano|reggae|dancehall|soca|highlife/i, "afro"],
  [/edm|house|techno|trance|dubstep|electro|dance|garage|drum and bass|hyperpop|rave|big room/i, "edm"],
  [/hip.?hop|rap|grime|boom bap/i, "hiphop"],
  [/r&b|r.b\/soul|neo soul|contemporary r/i, "rnb"],
  [/jazz|swing|big band|soul|blues|funk|disco|motown/i, "jazz"],
  [/country|americana|bluegrass|honky/i, "country"],
  [/folk|singer.songwriter|acoustic|celtic/i, "folk"],
  [/indie|bedroom|dream pop|shoegaze|alternative pop|art pop/i, "indie"],
  [/rock|punk|grunge|emo|alternative/i, "rock"],
  [/ballad|sad|adult contemporary/i, "ballad"],
  [/classical|soundtrack|score|orchestra|ambient|new age|piano|epic|cinematic/i, "epic"],
  [/pop/i, "pop"],
];
export function worldOf(genres: readonly string[]): WorldId | null {
  const votes = new Map<WorldId, number>();
  genres.forEach((g, i) => {
    const hit = GENRES.find(([re]) => re.test(g));
    if (hit) votes.set(hit[1], (votes.get(hit[1]) ?? 0) + 1 / (1 + i * 0.4) - (hit[1] === "pop" ? 0.3 : 0));
  });
  return [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

export interface Identity {
  world: WorldId;
  /** Where the world came from, for the menu and for bug reports. */
  from: "artist" | "genre" | "language" | "mood";
  traits: ReadonlySet<string>;
  mood: Record<Mood, number>;
  /** 0..1 */
  energy: number;
  happy: number;
  /** One number per artist, so songs of one artist feel related. */
  artist: number;
}

/** Who is singing, what kind of song it is and how it feels. Everything that is chosen for a song starts here. */
export function identify(b: { track: Track; lyrics: Lyrics | null; analysis: Analysis; genres: readonly string[] }): Identity {
  const words = b.lyrics?.lines.flatMap((l) => l.words) ?? [];
  const n = Math.max(1, words.length);
  const mood = {} as Record<Mood, number>;
  for (const m of Object.keys(MOODS) as Mood[]) mood[m] = clamp((words.filter((x) => MOODS[m].has(sense(x))).length / n) * 15);
  const sung = b.lyrics?.lines.reduce((a, l) => a + Math.max(0.5, l.end - l.start), 0) || 1;
  const pace = clamp((words.length / sung - 1.4) / 3);
  const fast = clamp((b.analysis.tempo - 80) / 70);
  const known = knownArtist(b.track.singers ?? b.track.artist);
  const byGenre = worldOf(b.genres);
  const hindi = b.lyrics?.lang === "hi";
  const punjabi = !!b.lyrics?.punjabi;
  let world: WorldId;
  let from: Identity["from"];
  if (known) [world, from] = [known.world, "artist"];
  else if (byGenre) [world, from] = [byGenre, "genre"];
  else if (hindi || b.lyrics?.lang === "es") [world, from] = [punjabi ? "punjabi" : hindi ? "filmi" : "latin", "language"];
  else {
    from = "mood";
    world = mood.sad > 0.45 && pace < 0.5 ? "ballad" : pace > 0.62 ? "hiphop" : mood.party > 0.4 && fast > 0.4 ? "edm" : mood.night > 0.45 ? "rnb" : fast < 0.25 && pace < 0.35 ? "folk" : "pop";
  }
  const guess = clamp(0.2 + 0.35 * WORLDS[world].drive + 0.2 * fast + 0.2 * pace + 0.2 * mood.hype + 0.2 * mood.party - 0.3 * mood.sad);
  const energy = b.analysis.energy ?? guess;
  const happy = b.analysis.valence ?? clamp(0.45 + 0.4 * (mood.party + mood.playful) + 0.1 * mood.love - 0.45 * mood.sad);
  // A Hindi song sung by a rapper is still rap, but the same singer does weddings and heartbreak.
  if (hindi && !punjabi && (world === "pop" || world === "rnb" || world === "ballad" || world === "folk") && from !== "artist") world = "filmi";
  if (punjabi && ["filmi", "pop", "hiphop"].includes(world) && from !== "artist") world = "punjabi";
  if (world === "filmi" || world === "filmisad") {
    if (energy > 0.72 || mood.party > 0.5) world = "filmiparty";
    else if (mood.sad > 0.3 || (happy < 0.3 && energy < 0.55)) world = "filmisad";
    else if (mood.sad < 0.12 && (mood.love > 0.3 || happy > 0.5)) world = "filmi";
  } else if (world === "punjabi" && energy < 0.5 && mood.sad > 0.3) world = "filmisad";
  else if (world === "pop" && mood.sad > 0.5 && energy < 0.45) world = "ballad";
  return { world, from, traits: known?.traits ?? new Set(), mood, energy, happy, artist: hash(bare(b.track.artist.split(/,|&/)[0] ?? "")) };
}

const NAMES: Record<WorldId, string> = {
  filmi: "Bollywood romance", filmisad: "Bollywood heartbreak", filmiparty: "Bollywood party", sufi: "Sufi and ghazal", punjabi: "Punjabi", hiphop: "hip-hop", trap: "trap", pop: "pop", kpop: "K-pop", rock: "rock", metal: "metal", edm: "electronic", synth: "80s synth", rnb: "R&B", indie: "indie", folk: "folk", country: "country", latin: "Latin", afro: "Afrobeats and reggae", jazz: "jazz and soul", lofi: "lo-fi", ballad: "ballad", epic: "cinematic",
};
const FROM = { artist: "from the artist", genre: "from the genre", language: "from the language", mood: "a guess from the lyrics" };
const TONGUES = { en: "English", hi: "Hindi", es: "Spanish", fr: "French", other: "another language" };
/** One line for the menu, so a wrong guess can be seen and reported. */
export function describeIdentity(id: Identity, l: Lyrics | null): string {
  return `Treated as ${NAMES[id.world]}, ${FROM[id.from]}.${l?.lang && l.lang !== "en" ? ` Lyrics read as ${l.punjabi ? "Punjabi" : TONGUES[l.lang]}.` : ""}`;
}
