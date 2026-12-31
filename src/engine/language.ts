import { bare } from "./words.ts";

/**
 * Works out which language a line is in before anything looks at its words. "Door" is far away in Hindi and a door in English,
 * so every word is first turned into a plain English meaning, and only the meaning is looked up.
 */
export type Lang = "en" | "hi" | "es" | "fr" | "other";

const set = (s: string) => new Set(s.split(/\s+/).filter(Boolean));
/** Small words that give a language away. Words that exist in two of them are left out. */
const TELLS: Record<Exclude<Lang, "other">, Set<string>> = {
  en: set(`the and you your my of with for what when this that they she he's she's it's i'm i'll i've you're you'll we're don't can't won't ain't didn't doesn't isn't wasn't there's that's let's gonna wanna gotta just like know get got out from but not all have has had been would could should where who how their them his her our was were are will never ever every cause because about into been than then it if so no oh yeah down up if on at or as an be do`),
  hi: set(`hai hain hoon hun hoo thaa thi thay nahi nahin nahi nai kya kyun kyu kyon kaise kaisa kaisi kahan kahaan yahan yahaan yahin wahan wahin jahan jahaan mein mai mera meri mere tera teri tere tujhe tujhko tujhse tujhme tujh mujhe mujhko mujhse mujhme mujh humko humein hume hamein humne hamari hamara humse tum tumhe tumhein tumhari tumhara tumhare tumko tumse tumne ka ki ke ko
    aur bhi hota hoti hote hua hui huye hue kar karke karna karun karu karoon karta karti karte karo raha rahi rahe rahun rahoon rehna rehta gaya gayi gaye jaa jaaye jaye jaayenge jayenge jaaun jaun jaana aaja aana aao aaye aaya aayi leke lena dena diya diye liya liye toh phir abhi tabhi jab kab kabhi jo woh wo yeh ye isse usse iska uska iski uski inka unka apna apni apne koi kuch kuchh sab sabhi bina saath dil pyaar pyar ishq zindagi raat din duniya yaar yaara
    sajna sanam mahi soniye kudi munda nu ne ni ve vi jatt tenu tainu mainu menu kithe naal vich gall akhiyan hoya hogi hoga hogaya si tha wala wali wale jaisa jaise jaisi itna itni kitna kitni bas ek do yun kyunki lekin magar agar warna par pe tak se baat baatein maine tune usne kisi kise jise jisne hi ho na haan arre oye chal chalo dekh dekha dekho suno sunn mile milna mera tenu ohne ohdi ohda sada saadi asi assi tussi kinna kinni hunn hune hove hove jaave aave karda kardi karde ae da di de`),
  es: set(`el los las una unos que de y mi tu te me se con por para como pero porque yo eres soy es está estás estoy quiero quieres más mas cuando donde dónde qué sin sobre todo toda nada muy ya si sí no del al lo le les nos vamos voy tengo tienes puede puedo fue ser hay esta este eso esa contigo conmigo ella ellos nunca siempre solo sólo bien hoy así también hasta desde entre`),
  fr: set(`je tu il elle nous vous ils elles les des une est pas ne que qui dans pour avec sur mon ma mes ton ta tes son sa ses c'est j'ai t'as l'amour d'un d'une suis es sont être avoir fait comme mais où quand tout toute rien plus moins jamais toujours sans chez au aux du et ou ça cette ce`),
};
/** Common words of languages Wordplay does not read, so their lines are not mistaken for English. "Die" is not a skull in German. */
const FOREIGN = set(`ich und nicht der das ist du ein eine wir sie mir mich dich dir auf mit für von wenn aber auch noch nur wie bin hast hat sind war kein il che non sono per della mia mio tuo tua io lo gli ma come cosa quando sempre você não eu meu minha seu sua uma um pra com isso mais quem bir ben sen bu ve için değil çok ne aku kamu yang dan di ini itu tak untuk dengan jag är och inte det en på som ik het een niet van je zijn mijn jij ik nie jak się mnie tylko naan naa nee nenu unnai enna en enakku nuvvu naaku`);

// ---- Hindi, Urdu and Punjabi ----
/** meaning: spellings. "-" marks small words that carry no picture. Spellings are matched by sound, so one or two of each is enough. */
const HINDI = `
-: main mai mein me hum ham tum tu aap wo woh ye yeh is us in un ka ki ke ko se ne na ho hi hai hain hoon tha the thi to toh par pe tak aur ya jo jab tab kab ab phir fir bhi kya kyun kaise kahan yahan wahan jahan mere mera meri tere tera teri tune maine usne humne tumne apna apni apne mujhe tujhe mujhko tujhko humko tumko kar karke karna kare karo karun kiya raha rahi rahe gaya gayi gaye jaa jaaye jana aa aaya aayi aaye aaja aana le leke lena liya liye de dena diya diye do hua hui hue hoga hogi hota hoti koi kuch sab sabhi har ek itna kitna jaisa aisa waisa bas bus so are na haan nahi nahin mat lekin magar agar warna hee ve vi nu da di ni si asi tussi tenu mainu saanu ohnu naal vich ton utte hoya hove ae oh kade jive ohi kinna bane ban age aage late ate bat aise hue baar lagta lag laga lagi lage wala wali rakh rakha hosh pass jaane jaante jaan-ke ainna ainne ainaa enna enni hoke hokar mujhse tujhse tumse humse uss iss kyunke bin reh yun roz kaam saara saare sakte sake sako chahiye wajood gawara khud khudko naam hove kitthe kite saanun ohde mere-te
far: door dur doori dooriyan duur faasla faasle paraya paraai pardes pardesi bichhde
near: paas pas kareeb qareeb nazdeek
listen: sun sunn suno suna suni sunaa sunja
enough: kaafi
sorrow: gum gham ghum gam udaas udaasi maayus ranj
peace: chain chayn sukoon sukun karaar qarar raahat aaram
heart: dil dill jigar jigri hriday seena seene mann man jiya jiyra jiyara hiya
write: likh likha likhi likhe likhna
season: mausam rut ruton
wings: pankh pankhon par-pankh
touch: chhu chhoo chhune chhua chhuya choo
horse: ghoda ghode ghodi
fireworks: phuljhadi phuljhadiyan pataakha patakha patakhe
child: bachcha bachche bacha jawaak
name: naam-tera
drive: gedi gerhi gedey
love: piaar piar pyaar pyar ishq ishk mohabbat muhabbat chaahat chahat chaha chahun chahoon chahe chaahe aashiqui aashiqi ulfat preet prem lagan fida deewana deewani deewane majnu
darling: jaan jaana jaanu janam jaaneman sanam sajna sajni sajan saajan mahi maahi piya saiyaan saiyan balam mehbooba mehboob dilbar dildaar soniye sohni sohneya sohniye heeriye heer ranjha ranjhana yaara jaaniya jaaniye jaan-e-man humsafar humnava
together: saath sath sang ikatthe milke
meet: mil mila mile mili milna milenge mulaqaat mulakat milan
hug: baahon bahon baahein bahein baanhon gale galle aagosh jhappi
kiss: choom chumma chumlu chumban pappi
lips: hoth honth hothon labon lab lubb
eyes: aankh aankhen ankhein aankhon ankhon akh akhiyan akhiyaan akkhan nain naina nainon nayan nazar nazron nazrein nigaah nigahon nigahein
face: chehra chehre surat soorat mukhda roop husn
hair: zulf zulfein zulfon baal gesu lat
hand: haath hath hathon haathon hatheli
body: badan jism tan kamar
breath: saans saansein saanson saah dum dam
heartbeat: dhadkan dhadkane dhadkanein dhadke dhadak
tears: aansu aansoo ansu ashq ashk aanson hanju athru
cry: ro rona roya royi roye rota roti rondi ronda rulaya rula rulaaya
pain: dard dukh takleef zakhm zakham chot dardan peed ghaav
broken: toota toot tuta toote tooti todeya tod toda bikhar bikhra bikhre tutda
separated: juda judaa judai judaai bichhad bichad bichhda bichda alvida bichhoda wichoda vichhoda
goodbye: alvida khudahafiz
betrayal: bewafa bewafai dhokha dhoka daga dagaa
alone: akela akeli akele tanha tanhai tanhaai tanhaiyan ikalla kalla kalli
empty: khaali khali soona sooni suna veeran sunsaan
lost: kho khoya khoyi khoye khoja kho gumshuda gumnaam khona
search: dhoond dhoondhe dhundh dhoondta talaash talash labda labhda
wait: intezaar intezar intzaar intejaar udeek udeekan
memory: yaad yaadein yaadon yaadan yaadaan yaadgaar
forget: bhool bhul bhula bhulaya bhulana bhoole bhulla
dream: sapna sapne sapno sapnon khwab khaab khwaab khwabon khwahish khwaish supna supne armaan
sleep: neend neendein neendon so-ja sona-ja soja soya soye soyi soun nindra
wake: jaag jaaga jaagi jaage jaagun jagna jaga
night: raat raatein raaton raatan raatien shab rain raina rainaa nisha raatri
morning: subah subha savera sawera sahar saver
evening: shaam sham shaamein sandhya
day: din dino dinon
moon: chaand chand chandni chaandni chandaa chanda chann mahtab chandrama
star: sitara sitare sitaron taara taare taaron tare tara
sun_: sooraj suraj soorya
sunshine: dhoop dhup
light: roshni roshan ujala ujale noor deep deepak diya-jala chirag chiraag shama shamma lau jagmag
dark: andhera andhere andheron andheri syaah
sky: aasman aasmaan asmaan ambar falak gagan arsh asmani
cloud: baadal badal badalon ghata ghatayein megha
rain: baarish barish baarishein barsaat barsat barse barsa barso saawan sawan bheega bheegi bheege bheegey boonde boondein rimjhim meenh
storm: toofan toofaan tufaan aandhi andhi
lightning: bijli bijliyan
wind: hawa hawaa hawaon hawaein hawayein pawan paun
water: paani pani jal-dhara paaniyon
sea: samandar samundar samunder saagar sagar dariya darya saahil
river: nadi nadiya nadiyan ganga jhelum chenab lehar-nadi
wave: lehar lehren leher leharon mauj maujein
boat: kashti kishti naav nav naiya naiyya safeena beri
shore: kinara kinaare kinare sahil saahil
mountain: pahaad pahad pahaadon parbat parvat wadiyan vaadiyan vaadi
road: raasta raaste rasta raste raah raahein raahon rahen rah sadak rasteyan raahan dagar
journey: safar manzil manzilein musafir raahi rahi karwaan karvaan banjara banjare awaara awara
walk: chal chala chale chali chalo chalna chalte chalta chalti kadam kadmon turr tur turda
run: bhaag bhaaga bhaage bhaagi daud dauda bhaj nass
home: ghar ghare aashiyana aashiana basera
house: makaan haveli
door: darwaza darwaaza darwaze darvaza chaukhat dehleez booha buha dwaar
window: khidki khidkiyan jharokha jharokhe baari
city: shehar sheher shahar shehron nagar sehar
village: gaon gaav pind pinda
lane: gali galiyan galiyon galliyan
fire: aag angaare angaar shola shole sholay ag agg aatish chingari
burn: jal jala jale jali jalta jalti jalna jalaa jalaaye jaleya jhulas sulag
smoke_: dhuan dhuaan dhuein dhuen sutta hukka
flower: phool phul phoolon gul kali kaliyan phull
rose: gulaab gulab
garden: baagh bagh gulshan chaman bagiya
tree: ped pedh darakht rukh
leaf: patta patte pattiyan patjhad patjhar
bird: panchhi panchi parinda parinde parindey chidiya kabootar koyal bulbul mor papiha udaari
butterfly: titli titliyan bhanwara bhanwra
kite: patang patangein guddi
spring: bahaar bahaaron bahar basant
winter: sardi sardiyan sardiyon thand jaada
snow: barf baraf
heat: garmi tapan
fly: udd udna uda udi ude udta udti udte udaan udaaun udja udaari
fall: gir gira gire giri girta girte girna digda
drown: doob dooba doobe doobi dub duba doobna doobta
grow: badh badhta khil khila khile khilna mehak
dance: naach nach nacho naache nachna nachle nachdi nacheya nachda thumka thumke jhoom jhoome jhoomo jhoomna bhangra bhangda giddha gidda tharak
song: gaana gana gaane geet geeton nagma nagme naghma dhun sur taraana tarana saaz raag gaun gaaun gaaye gaata gaao gavan
drum: dhol dholak dholki tabla nagada nagade taasha
flute: bansuri muralli murli
noise: shor shore shorr
silence: sannata sannate khamosh khamoshi khamoshiyan chup chupke khaamosh
talk: baat baatein baaton gal gall gallan gallaan bol bola bole boli bolna keh kaha kehna kehte kehta kehndi
smile: muskaan muskura muskuraye muskurahat hansi hassi hasi hasna hansna has hasdi muskurana khush khushi khushiyan khusiyan
laugh: thahaka
life: zindagi zindagee jindagi jindagee jeevan jeena jeete jeeta jiye jiyenge jindri zindgi jind jindh jindua
death: maut marna mar mara mare mari marta marte marr mitti qatl katl qaatil qatil kaatil mardi janaza kabr qabr
soul: rooh ruh rooha aatma roohani
god: khuda rab rabb rabba allah maula moula bhagwan bhagwaan ishwar ram shiv shiva shambhu mahadev krishna kanha waheguru ali khudaya
pray: dua duaa duaon duaayein ibaadat ibadat sajda sajde bandagi pooja puja aarti mannat mannatein arzi
heaven: jannat firdaus swarg
angel: fariyaad-pari pari pariyon hoor farishta farishte
fate: kismat qismat naseeb naseeba taqdeer takdeer mukaddar muqaddar lakeer lakeerein
time: waqt vakt wakt lamha lamhe lamhon lamhaa pal palon ghadi samay umar umr saal saalon sadiyon sadiyan zamana arsa
forever: hamesha hamesha sada sadaa taaumar umrbhar
tomorrow: kal aaj ajj
world: duniya duniyaa jahaan jahan jag jagg sansaar aalam zamaana zamaane
people: log logon loki lokan lok
king: raja raaja badshah baadshah sultan sultaan shehzada nawab raje
queen: rani raani begum shehzadi
crown: taaj taj
money: paisa paise paisey daulat rupaiya rupaye note noton nota kamai
diamond: heera heere hira moti
gold: sona sone sunehra sunehri swarna
car: gaadi gaddi gadi gaddiyan gaadiyan jeep
train: rail railgaadi
drunk: nasha nashe nashaa nasheela sharaab sharab daaru daru madhosh madhoshi behosh behoshi peeke peene peena peeta pee pila pilaa sharabi talli
glass: jaam jam pyaala paimana peg
mirror: aaina aina sheesha sheeshe
letter: khat chitthi chithi chithiyan sandesa sandese paigaam
secret: raaz raazdar
lie: jhooth jhoota jhoothi jhoothe jhutha
truth: sach sachcha sacchi sachi
promise: vaada waada vaade waade kasam kasme qasam kasmein wafa wafaa
war: jung jang ladai larai ladna
enemy: dushman vairi vaeri
friend: dost dosti yaar yaari yaaran yaariyan yaarana mitran mittar
brother: bhai veer veere paaji praa
gun: bandook banduk goli goliyan asla dunali pistol
sword: talwar talwaar shamsheer kirpan
fear: dar darr dara darta darna khauf
anger: gussa nafrat
wedding: shaadi shadi byaah vyah viyah baraat baaraat dulhan dulhaniya doli mehndi mehandi sindoor suhaag suhag ghoonghat mandap
jewelry: chudi chudiyan choodiyan churiyan kangna kangan payal paayal jhumka jhumke jhanjhar bindiya bindi kajal kajra kaajal gajra nathni laung koka jhanjhran
scarf: chunari chunri chunariya dupatta aanchal anchal phulkari
beautiful: khoobsurat khubsurat haseen haseena hasina sundar sohna rangeela nasheeli
girl: ladki kudi kudiyan kuriye chhori laila naari kanya
boy: ladka munda munde chhora gabru jatt jatta jattan
mother: maa mummy ammi maiya amma bebe
father: baap papa abba pitaji bapu
childhood: bachpan
swing: jhoola jhula jhoole
colour_: rang rangon rangeen holi rangi range rangan
festival: mela diwali eid tyohaar
magic: jaadu jadoo jaadugar tilism
poison: zeher zehar jeher
thirst: pyaas pyaasa pyaasi
desert: registan sehra ret
shade: chhaon chaon chaanv saaya
shadow: parchhai parchhaiyan saaye
crazy: paagal pagal jhalla jhalli jhalliye junoon pagalpan
young: jawaan jawaani jawani
clap: taali taaliyan
back_: laut lauta laute wapas vaapis aaja-ve
red: laal lal surkh
blue: neela neeli neele
green: hara hari hare
yellow: peela peeli peele
black: kaala kala kaali kaale kaaliyan
white: safed chitta chitti gora gori goriya
pink: gulaabi gulabi
orange: kesariya kesriya kesari zafrani bhagwa
wolf: bhediya
lion: sher shera babbar
snake: naagin nagin naag saanp
wall: deewar deewaar
key: chaabi chabi
chai: chai chaay
thief: chor chori churaya chura churaa churaake churake
shoe: joota joote jutti juttiyan
feet: pair pairon paon paanv
bed: bistar palang sej
phone_: fone
party: jashan jashn mehfil masti
hot: jalwa
`;

/** Letters of Hindi, Punjabi and Gujarati, which share one order, to Latin. */
const VOWELS: Record<number, string> = { 5: "a", 6: "aa", 7: "i", 8: "ee", 9: "u", 10: "oo", 11: "ri", 13: "e", 15: "e", 16: "ai", 17: "o", 19: "o", 20: "au" };
const SIGNS: Record<number, string> = { 62: "aa", 63: "i", 64: "ee", 65: "u", 66: "oo", 67: "ri", 69: "e", 71: "e", 72: "ai", 73: "o", 75: "o", 76: "au" };
const CONS: Record<number, string> = {
  21: "k", 22: "kh", 23: "g", 24: "gh", 25: "n", 26: "ch", 27: "chh", 28: "j", 29: "jh", 30: "n", 31: "t", 32: "th", 33: "d", 34: "dh", 35: "n", 36: "t", 37: "th", 38: "d", 39: "dh", 40: "n", 41: "n", 42: "p", 43: "ph", 44: "b", 45: "bh", 46: "m", 47: "y", 48: "r", 49: "r", 50: "l", 51: "l", 53: "v", 54: "sh", 55: "sh", 56: "s", 57: "h",
  88: "k", 89: "kh", 90: "gh", 91: "j", 92: "d", 93: "dh", 94: "f", 95: "y",
};
const BLOCKS = [0x0900, 0x0a00, 0x0a80];
export const NATIVE_HINDI = /[\u0900-\u097f\u0a00-\u0a7f\u0a80-\u0aff]/;

/** "दिल" becomes "dil", the way people write it in English letters. */
export function romanise(word: string): string {
  const parts: { c: string; v: string | null }[] = [];
  const chars = [...word.normalize("NFD").replace(/\u093c|\u0a3c|\u0abc/g, "")];
  for (const ch of chars) {
    const code = ch.codePointAt(0)!;
    const base = BLOCKS.find((b) => code >= b && code < b + 0x80);
    if (base === undefined) {
      if (/[a-z]/i.test(ch)) parts.push({ c: ch, v: "" });
      continue;
    }
    const k = code - base;
    const last = parts[parts.length - 1];
    if (CONS[k]) parts.push({ c: CONS[k]!, v: null });
    else if (VOWELS[k]) parts.push({ c: "", v: VOWELS[k]! });
    else if (SIGNS[k] && last) last.v = SIGNS[k]!;
    else if (k === 0x4d && last) last.v = "";
    else if ((k === 0x02 || k === 0x01 || k === 0x70) && last) parts.push({ c: k === 0x02 && base === 0x0900 ? "n" : "n", v: "" });
  }
  // The unwritten "a" is silent at the end of a word, and between two consonants when a vowel follows.
  for (let i = parts.length - 1; i > 0; i--) {
    if (parts[i]!.v !== null) continue;
    const before = parts[i - 1]!;
    const after = parts[i + 1];
    if (!after) parts[i]!.v = "";
    else if (before.v !== "" && after.v !== "" && (after.v !== null || i + 1 < parts.length - 1)) parts[i]!.v = "";
  }
  return parts.map((p) => p.c + (p.v ?? "a")).join("");
}

/** Spellings that sound alike get the same key: pyaar, pyar; zindagi, jindagee; phool, ful. */
function sound(w: string): string {
  return w
    .replace(/chh/g, "ch")
    .replace(/a{2,}/g, "a")
    .replace(/ee+|ii+|iy(?=[aeou])/g, "i")
    .replace(/oo+|uu+/g, "u")
    .replace(/w/g, "v")
    .replace(/z/g, "j")
    .replace(/ph/g, "f")
    .replace(/q|ck/g, "k")
    .replace(/x/g, "ks")
    .replace(/([a-z])\1+/g, "$1")
    .replace(/(?<=[aeiou])h$/, "")
    .replace(/ey$|ay$|ai$/, "e");
}
const HINDI_EXACT = new Map<string, string>();
const HINDI_SOUND = new Map<string, string>();
for (const line of HINDI.trim().split("\n")) {
  const cut = line.indexOf(":");
  const meaning = line.slice(0, cut).replace(/_$/, "");
  for (const w of line.slice(cut + 1).trim().split(/\s+/)) {
    if (!HINDI_EXACT.has(w)) HINDI_EXACT.set(w, meaning);
    const k = sound(w);
    if (!HINDI_SOUND.has(k)) HINDI_SOUND.set(k, meaning);
  }
}
const ENDINGS = /(?:iyaan|iyan|iyon|iyo|yaan|yan|yon|ein|en|on|an|aan|e|o|i|a)$/;
/** English words that Hinglish and Punjabi lyrics borrow, and that would sound like a Hindi word if spelling were ignored. */
const BORROWED = set("game full mode same date fame gate made name late fan fans fun gun guns jet jeans cool call card cash bar bars beat beats bass boss bro brother city clear club crew crazy dance day dear deep down dream dreams drop face fake fast feel feeling feelings fire fit fly forever free friend friends girl girls gold gym hard hate heart heat high hit hood hot kill king kiss lady lane late life light lights like line lit live lonely long look love lover mind miss money moon more-love mood move music night number party phone photo plan play police pool pyaar-wala queen race rap real red ride road rock roll scene set shine shoes show sky slow smile smoke song soul speed star stars start still story street style swag sweet talk time top touch town trust truth vibe vibes view wait walk want wave weed wild win world wrong young zone");
function hindi(w: string, latin = false): string | undefined {
  const exact = HINDI_EXACT.get(w);
  if (exact) return exact;
  if (latin && BORROWED.has(w)) return undefined;
  const direct = HINDI_SOUND.get(sound(w));
  if (direct) return direct;
  // "Raaton", "aankhon", "khwabon": the same word in another form.
  const stem = w.replace(ENDINGS, "");
  if (stem.length < 3 || stem === w) return undefined;
  const found = HINDI_EXACT.get(stem) ?? HINDI_SOUND.get(sound(stem));
  return found === "-" ? undefined : found;
}

// ---- Spanish and French ----
const table = (s: string) => {
  const m = new Map<string, string>();
  for (const line of s.trim().split("\n")) {
    const cut = line.indexOf(":");
    for (const w of line.slice(cut + 1).trim().split(/\s+/)) if (!m.has(bare(w))) m.set(bare(w), line.slice(0, cut));
  }
  return m;
};
const SPANISH = table(`
-: el la los las un una unos unas de del y o que en a al con por para mi tu su mis tus sus me te se lo le les nos es soy eres son está estás estoy están como pero si sí no ya más mas muy yo él ella ellos nosotros este esta esto ese esa eso cuando donde qué porque todo toda hay ser fue era va voy vas vamos he ha has tan ni sin hasta desde entre cada otra otro ay eh solo bien así también once pie red pan sin fin come can son sale use dame ve he
heart: corazón corazon corazones pecho
love: amor amores amar amo amas amarte enamorado enamorada querer quiero quieres te-quiero cariño amante
kiss: beso besos besar besarte bésame besame boca labios
hug: abrazo abrazos abrazar abrázame abrazame brazos
together: juntos juntas junto contigo conmigo
night: noche noches madrugada medianoche
moon: luna lunas
star: estrella estrellas lucero
sun: sol
sky: cielo cielos nube nubes
rain: lluvia llover lloviendo tormenta
cry: llorar lloro llora llorando lloré lloro lágrimas lagrimas lágrima lagrima
sad: triste tristeza dolor duele herida heridas pena
broken: roto rota romper rompe rompiste partido
alone: soledad solita solito sola vacío vacio
goodbye: adiós adios despedida fuiste irte marcharte
lost: perdido perdida perdí perder
forget: olvidar olvido olvidarte olvidé
memory: recuerdo recuerdos recordar recuerda
dream: sueño sueños soñar soñando sonar
sleep: dormir duerme dormido
fire: fuego llama llamas candela
burn: arde arder ardiendo quemar quema quemando
sea: mar mares océano oceano
beach: playa playas arena costa
wave: ola olas
boat: barco barca velero
road: camino caminos carretera ruta
walk: caminar caminando camina andar
run: correr corre corriendo corro
drive: manejar manejando conducir carro coche auto
home: casa hogar
door: puerta puertas
window: ventana ventanas
city: ciudad calle calles barrio
flower: flor flores
rose: rosa rosas
bird: pájaro pajaro pájaros aves paloma ave
fly: volar vuela vuelo volando volé alas
fall: caer caigo cae caído caido cayendo caí
dance: baila bailar bailando baile bailamos bailemos bailas bailo mueve muévete reggaeton perreo perrear cumbia salsa
party: fiesta fiestas rumba parranda discoteca disco
song: canción cancion cantar canta cantando canto música musica melodía
eyes: ojos ojo mirada mirar mirarte mírame miro mira
hand: mano manos
body: cuerpo piel cintura caderas cuello
time: tiempo hora horas minuto minutos momento reloj
wait: esperar espero esperando espera
life: vida vidas vivir vivo
death: muerte morir muero muere muerto matar
god: dios señor santo cruz
heaven: paraíso paraiso
angel: ángel angel ángeles
pray: rezar rezo oración fe
world: mundo mundos
king: rey reyes
queen: reina
money: dinero plata billetes lana
gold: oro dorado
drunk: borracho borracha tequila ron vino copa copas trago botella beber bebiendo tomar
smoke: humo fumar fumando
wind: viento aire brisa
summer: verano
winter: invierno frío frio nieve
day: día dia días mañana
darling: mami mamacita papi bebé bebe nena mi-amor
red: rojo roja
blue: azul azules
green: verde
black: negro negra
white: blanco blanca
smile: sonrisa sonríe reír feliz alegría alegria
slowly: despacito suave suavecito lento
`);
const FRENCH = table(`
-: je tu il elle on nous vous ils elles le la les un une des de du et ou à au aux en dans pour par sur avec sans ne pas que qui quoi ce cette ces mon ma mes ton ta tes son sa ses est suis es sont ai as a c'est j'ai si mais comme où quand tout toute rien plus moins jamais toujours chat main pain pays or coin court fond sale rose four but chair dire
heart: coeur cœur coeurs
love: amour amours aimer aime aimes l'amour t'aime j't'aime amoureux amoureuse
kiss: baiser embrasse embrasser bisou lèvres levres bouche
night: nuit nuits minuit soir soirs
moon: lune
star: étoile étoiles etoile etoiles
sun: soleil
sky: ciel cieux nuages nuage
rain: pluie orage pleut
cry: pleurer pleure pleures larme larmes
sad: triste tristesse douleur mal peine
broken: brisé cassé casse briser
alone: seul seule solitude vide
goodbye: adieu quitter pars partir parti
memory: souvenir souvenirs mémoire
forget: oublier oublie oublié
dream: rêve reve rêves rêver rever
fire: feu flamme flammes brûle brule brûler
sea: mer océan
beach: plage sable
boat: bateau navire
road: route chemin voyage
walk: marcher marche
run: courir cours courant
home: maison
door: porte portes
window: fenêtre
city: ville paris rue rues
flower: fleur fleurs
bird: oiseau oiseaux
fly: voler vole envole envoler ailes
fall: tomber tombe tombé
dance: danser danse dansez dansons
party: fête fete
song: chanson chanter chante musique mélodie
eyes: yeux regard regarde
hand: mains
time: temps heure heures minute
wait: attendre attends
life: vie vivre
death: mort mourir meurs
god: dieu
heaven: paradis
angel: ange anges
world: monde
money: argent fric
gold: doré
wind: vent
winter: hiver neige froid
spring: printemps
summer: été
red: rouge
blue: bleu bleue
green: vert verte
black: noir noire
white: blanc blanche
smile: sourire souris heureux heureuse
`);
/** Loanwords that mean the same nearly everywhere. */
const WORLDWIDE = set("love baby party music dj club disco taxi happy lonely money rock star superstar dance dancing sexy tequila champagne whisky casino vip lambo ferrari porsche bmw hollywood bollywood instagram selfie");
for (const [w, m] of Object.entries({ kadhal: "love", kaadhal: "love", prema: "love", premam: "love", amore: "love", liebe: "love", sarang: "love", saranghae: "love", cinta: "love", nila: "moon", mazhai: "rain", cuore: "heart", herz: "heart", coracao: "heart", coração: "heart", saudade: "memory", notte: "night", nacht: "night", noite: "night", sole: "sun", mare: "sea", lua: "moon", chuva: "rain" })) WORLDWIDE.add(`${bare(w)}=${m}`);
const ABROAD = new Map([...WORLDWIDE].map((x) => (x.includes("=") ? (x.split("=") as [string, string]) : ([x, x] as [string, string]))));

const PUNJABI = set("nu da di de vich ton tenu mainu kudi munda munde jatt jatta gabru soniye sohni ohnu ohde sadda sadi tuhada naal kithe kinna hunn gall gallan akhiyan yaaran ni ve oye putt pind gaddi gedi asla shaunk nachdi hasdi tera-naa ikk kade haal chann dilaan jaavan aava karda hoya");
/** Hindi and Punjabi songs live in different worlds, so tell them apart. */
export function isPunjabi(lines: string[]): boolean {
  const text = lines.join(" ");
  if (/[\u0a00-\u0a7f]/.test(text)) return true;
  if (/[\u0900-\u097f]/.test(text)) return false;
  const words = text.toLowerCase().split(/[^a-z]+/);
  return words.filter((w) => PUNJABI.has(w)).length / Math.max(1, words.length) > 0.055;
}

/** The language of every line. Short or mixed lines lean on their neighbours and on the song as a whole. */
export function languages(lines: string[]): Lang[] {
  const scores = lines.map((text) => {
    const s = { en: 0, hi: 0, es: 0, fr: 0, other: 0 };
    if (NATIVE_HINDI.test(text)) return { ...s, hi: 9 };
    if (/[^\u0000-\u024f\u2000-\u206f\s\p{P}\p{S}\p{N}]/u.test(text)) return { ...s, other: 9 };
    for (const w of text.toLowerCase().replace(/[’`]/g, "'").split(/[^\p{L}']+/u)) {
      if (!w) continue;
      for (const l of ["en", "hi", "es", "fr"] as const) if (TELLS[l].has(w)) s[l]++;
      if (FOREIGN.has(w)) s.other++;
      // Content words count too, but less: "dil" and "corazón" are hardly ever anything else.
      if (w.length > 3 && HINDI_EXACT.get(w) && !TELLS.en.has(w)) s.hi += 0.45;
      if (w.length > 4 && SPANISH.get(bare(w))) s.es += 0.45;
      if (w.length > 4 && FRENCH.get(bare(w))) s.fr += 0.35;
    }
    return s;
  });
  const keys = ["en", "hi", "es", "fr", "other"] as const;
  const total = { en: 0.01, hi: 0, es: 0, fr: 0, other: 0 };
  for (const s of scores) for (const k of keys) total[k] += s[k];
  const sum = keys.reduce((a, k) => a + total[k], 0);
  return scores.map((s, i) => {
    let best: Lang = "en";
    let top = -1;
    for (const k of keys) {
      const near = (scores[i - 1]?.[k] ?? 0) * 0.15 + (scores[i + 1]?.[k] ?? 0) * 0.15;
      const v = s[k] + Math.min(0.8, near) + 1.3 * (total[k] / sum);
      if (v > top) [best, top] = [k, v];
    }
    return best;
  });
}

/** What a word means, as one plain English word. "-" is a small word with nothing to show, "" is a word it does not know. */
export function meaning(text: string, lang: Lang): string {
  const w = bare(text);
  if (!w) return "-";
  if (lang === "en") return w;
  if (lang === "hi") {
    const latin = NATIVE_HINDI.test(text) ? romanise(text.replace(/[^\p{L}\p{M}]/gu, "")) : w;
    const m = hindi(latin, !NATIVE_HINDI.test(text));
    // Not a Hindi word it knows. Hinglish is full of English, so read it as that: "party", "phone", "Lambo".
    return m ?? (NATIVE_HINDI.test(text) || latin.length < 4 ? "" : w);
  }
  if (lang === "es") return SPANISH.get(w) ?? ABROAD.get(w) ?? "";
  if (lang === "fr") return FRENCH.get(w) ?? ABROAD.get(w) ?? "";
  return ABROAD.get(w) ?? "";
}
