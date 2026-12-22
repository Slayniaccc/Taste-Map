// Turns the open anime-offline-database (ODbL 1.0, weekly releases by cedya77, begun by manami-project) into data/catalogue.json. Usage: npm run import -- 12000
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { WikiText } from "./premise";
import { SPOILER } from "./spoilers";
import { FIRM, firmCount, STRAY } from "../src/taste";
type Raw = { sources: string[]; title: string; type: string; episodes: number; status: string; animeSeason: { year?: number }; score: { median: number; arithmeticMean: number } | null; synonyms: string[]; studios: string[]; tags: string[]; relatedAnime: string[] };
const URL_ = "https://github.com/cedya77/anime-offline-database/releases/latest/download/anime-offline-database-minified.json";
const FILE = "data/anime-offline-database.json", want = Number(process.argv[2] ?? 12000);
mkdirSync("data", { recursive: true });
if (!existsSync(FILE)) { console.log("Downloading the dataset (60 MB)…"); const r = await fetch(URL_); if (!r.ok) throw new Error(`Download failed: ${r.status}`); writeFileSync(FILE, Buffer.from(await r.arrayBuffer())); }
const all = (JSON.parse(readFileSync(FILE, "utf8")) as { data: Raw[] }).data;

const set = (s: string) => new Set(s.split(",").map((t) => t.trim()));
/** Tags that mark adult titles. "sex" and "pornography" don't: the dataset puts those on Hunter x Hunter and Cowboy Bebop. */
const ADULT = set("hentai,erotica,adult audience only,18 restricted,lolicon,shotacon,smut");
const GENRES = set("action,adventure,comedy,drama,fantasy,horror,music,mystery,psychological,romance,sci-fi,slice of life,sports,supernatural,thriller");
/** The dataset has over 3,000 uncurated tags, from "rivalry" to "eating pocky". Only these say what a show feels like. "a=b|c" folds b and c into a. */
const THEMES = `action|adventure|comedy|drama|fantasy|horror|music|mystery|psychological|romance|supernatural|thriller=suspense
sci-fi=sci fi,science fiction,science-fiction,hard science fiction|slice of life=daily life,slice of life drama|sports=athletics,combat sport,combat sports
school=school life,high school,middle school|school clubs=school club,club|slapstick=gag humor,nonsense-comedy|coming of age=coming-of-age,growing up|swordplay=swords & co,sword|super powers=super power,superpowers,psi-powers,special abilities,psychic powers|family=family life,family values|friendship|war=military,world wars,anti-war|historical
crime=police,law and order,crime fiction,organized crime|detectives=detective|urban fantasy|robots=robot,robots & android,android,androids|cute girls=cute girls doing cute things,cgdct,moe|demons=demon|animal cast=animals,animal protagonists,talking animals,primarily animal cast|love triangle=love polygon|guns=gunfights,girls with guns|monsters=monster,monster of the week,monster-of-the-week,kaiju,daikaijuu|tsundere|kuudere|iyashikei=iyashi-kei,heart-warming|isekai=person in a strange world,summoned into another world,parallel world|mecha=piloted robot,real robot,super robot,real robots,super robots|martial arts=wuxia,cultivation,xianxia|parody=satire,self-parody|rural=countryside|aliens=alien,humanoid alien,alien invasion|harem=female harem|reverse harem=male harem|surreal humour=surreal comedy,absurdist humour,randomness|cyborgs=cyborg,bionic powers,human enhancement|food=cooking,food and beverage,gourmet,food preparation,baking,restaurant|revenge|time travel=time manipulation|time loops=time loop|team sports=team sport|basketball|baseball|football=association football,soccer|volleyball|tennis|boxing|racing=motorsport,cars|swimming|mythology=greek mythology,norse mythology,japanese mythology,gods,deity|politics=political,court politics,royal intrigue|bullying|idols=idol,idols (female),idols (male)|philosophy=existentialism|space=outer space,space opera,space travel|travel=journey|tournaments=tournament|magical girls=magical girl,mahou shoujo|magic=sorcery,spellcasting,witchcraft|ghosts=ghost,ghost stories,spirits|romcom=romantic comedy|chasing a dream=following one's dream,aim for the top|found family=adoption|gender bending=crossdressing,cross-dressing,gender bender,reverse trap|tomboy|rivalry=school rivalry,rivalries|girls' love=yuri,girls love,shoujo-ai,shoujo ai|boys' love=boys love,shounen-ai,shounen ai|undead=zombie,necromancy|vampires=vampire|post-apocalyptic=post apocalypse,apocalyptic fiction,struggle to survive|dystopia=dystopian|anti-hero=antihero|dragons=dragon|shapeshifting=transformations,animal transformation|otaku culture=otaku|artificial intelligence|working life=work life,workplace,office,office worker,occupation and career|training=hard work and guts|teamwork|yokai=youkai|video games=video game,mmorpg,game elements,rpg|virtual worlds=virtual world,virtual reality|survival|death games=death game,battle royale|superheroes=superhero,sentai|ninja|samurai|assassins=assassin,contract killer / assassin|cyberpunk|steampunk|dark fantasy|fairy tales=fairy tale,folklore|bands=band,musical band,rock music|delinquents=delinquent,gangs|mafia=yakuza|royalty=nobility,nobleman,aristocracy,royal affairs|secret identity|exorcism=exorcists|magic school|gambling=brain games and gambling,high stakes games,high-stakes game,high stakes game|card games=card battle,card battles,card game|chuunibyou|genius=prodigy|villainess|creature taming=gotta catch them all,creature collecting|kemonomimi=nekomimi|dancing|acting=performing arts,theater,entertainment industry,showbiz|art=drawing,painting,visual arts|medicine=medical,healthcare and medicine|parenting=childcare,parenthood|college=university|pirates=pirate,space pirates|detailed landscapes|environment=environmental,environmentalism,ecology|witches=witch|elves=elf|circus|espionage|heists=thievery,thief,thieves|cosmic horror|body horror=mutilation|dungeons=dungeon|battle of wits=strategy game,just as planned|photography|mermaids=mermaid|dinosaurs=dinosaur|shogi|astronomy|gore=violence,excessive violence,splatter & gore|conspiracy=conspiracies|tragedy|time skip|amnesia|orphan=orphans|reincarnation`;
const FOLD = new Map(THEMES.split(/[|\n]/).flatMap((g) => { const [to, ...from] = g.split("="); return [to!, ...from.join(",").split(",")].filter(Boolean).map((t): [string, string] => [t.trim(), to!.trim()]); }));

const slug = (s: string) => s.normalize("NFKD").toLowerCase().replace(/['’.!?]/g, "").replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** "Attack on Titan" rather than "Shingeki no Kyojin": Anime-Planet's address is usually the English name. */
function name(x: Raw): string {
  const s = x.sources.find((u) => u.includes("anime-planet.com"))?.split("/").pop();
  const all = [x.title, ...x.synonyms], exact = all.filter((t) => slug(t) === s), same = exact.length ? exact : all.filter((t) => s && [t, t.replace(/\+/g, " plus ")].some((u) => slug(u).replace(/-/g, "") === s.replace(/-/g, "")));   // "3.0+1.0" is "3-0-plus-1-0" there
  const mixed = (t: string) => /[a-z]/.test(t) && /[A-Z]/.test(t);                  // "The Promised Neverland" over "THE PROMISED NEVERLAND"
  const pick = same.find((t) => t === x.title && mixed(t)) ?? same.find((t) => mixed(t) && / - /.test(t) === false) ?? same.find(mixed) ?? same[0] ?? x.title;
  const found = pick.replace(/^[\u3040-\u30ff\u4e00-\u9fff]+\s+(?=[A-Z])/, "").replace(/\s*[-–]?\s*[\u0e00-\u0e7f\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af].*$/, "").trim() || x.title;
  return found.replace(/\s*[～~].*$/u, "").replace(/\s*(\(\d{4}\)|\d(st|nd|rd|th) Season|Season \d+)$/i, "").replace(/\s+:/g, ":").trim() || x.title;
}
/** Seasons, films and spin-offs: linked in the dataset and starting with the same word. */
function sameSeries(a: string, b: string): boolean {
  const [p, q] = [slug(a).split("-"), slug(b).split("-")], alone = (t: string) => !slug(t.split(/[:(]/)[0]!).includes("-");
  return p[0] === q[0] && (p[1] === q[1] || alone(a) || alone(b));      // Death Note and Death Parade are linked, but aren't one series
}
const fame = (x: Raw) => x.synonyms.length + x.sources.length * 3 + (x.score?.median ?? 4) * 4;

const usable = all.filter((x) => ["TV", "MOVIE", "ONA", "OVA"].includes(x.type) && x.score && !x.tags.some((t) => ADULT.has(t)) && x.sources.some((s) => s.includes("anilist.co")));
const at = new Map(usable.flatMap((x, i) => x.sources.map((u): [string, number] => [u, i])));
const parent = usable.map((_, i) => i);
const root = (i: number): number => { while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!; return i; };
usable.forEach((x, i) => { for (const u of x.relatedAnime) { const j = at.get(u); if (j !== undefined && sameSeries(x.title, usable[j]!.title)) parent[root(i)] = root(j); } });
/** Parts of one series whose names don't start alike, by AniList id, first part first. Separate stories and crossovers stay apart. */
const JOIN: [number, ...number[]][] = [
  [5081, 11597, 17074, 21262, 21520, 100815, 9260],   // Monogatari, from Bakemonogatari to Kizumonogatari
  [6746, 20652, 20879, 20880],                        // Durarara!! and the three X2 arcs
  [2759, 3786],                                       // Evangelion: 1.0 to 3.0+1.0. Neon Genesis Evangelion is another telling.
  [20, 16870],                                        // Naruto and The Last
  [3455, 9181],                                       // To LOVE-Ru
  [350, 352],                                         // Ojamajo Doremi
  [22, 11371, 113254],                                // The Prince of Tennis, II and Ryoma!
  [1491, 1302],                                       // Galaxy Express 999 and Adieu
  [287, 87501, 124195],                               // Baki The Grappler, Baki and Son of Ogre
  [108463, 159074],                                   // Toilet-Bound and After-School Hanako-kun
  [126403, 140175],                                   // Link Click and The Daily Life in Lightime
  [20912, 194116],                                    // Sound! Euphonium and the Final Movie
  [14741, 19021],                                     // Love, Chunibyo & Other Delusions and Rikka Version
  [101280, 116741, 146503],                           // That Time I Got Reincarnated as a Slime, The Slime Diaries and Ramiris Saved
  [467, 468],                                         // Ghost in the Shell and Innocence
  [1650, 3067, 3069],                                 // Space Battleship Yamato, Farewell and Be Forever
  [2605, 3228, 4872, 6377],                           // Sayonara Zetsubou Sensei
  [16732, 20654],                                     // Kinmoza!
  [129, 130],                                         // Saiyuki and RELOAD
  [331, 332],                                         // Mahoujin Guru Guru and Doki Doki Legend
  [1087, 2098],                                       // Kimagure Orange Road and New Kimagure Orange Road
  [2548, 2558],                                       // Little Women and Jo's Boys
  [2150, 2313],                                       // Delightful Moomin Family and Comet in Moominland
  [4060, 4061],                                       // Grimm's Fairy Tale Classics and the second series
];
const entry = (id: number) => { const i = at.get(`https://anilist.co/anime/${id}`); if (i === undefined) throw new Error(`Nothing usable to join for AniList ${id}`); return i; };
for (const [first, ...rest] of JOIN) for (const id of rest) parent[root(entry(id))] = root(entry(first));
const JOINED = new Set(JOIN.flat());
/** Later parts that keep their own star but make no sense as a first step: suggested only to people who have the first series. */
const AFTER: Record<number, number> = { 97938: 20 /* Boruto after Naruto */, 118399: 249 /* Yashahime after InuYasha */, 185736: 21459 /* My Hero Academia: Vigilantes */, 190327: 14719 /* JoJo: Steel Ball Run */, 143327: 185 /* MF Ghost after Initial D */,
  162890: 918 /* Gintama: Mr. Ginpachi's Zany Class */, 104051: 9756 /* Magia Record after Madoka Magica */, 21855: 157 /* UQ Holder! after Negima! */ };
const groups = new Map<number, Raw[]>();
usable.forEach((x, i) => { const k = root(i); groups.set(k, [...(groups.get(k) ?? []), x]); });
/** Each theme with how many of the show's tags name it, most first: one stray tag shouldn't describe a show. */
const themes = (x: Raw) => { const n = new Map<string, number>(); for (const t of x.tags) { const to = FOLD.get(t); if (to) n.set(to, (n.get(to) ?? 0) + 1); } 
  const sporty = n.has("sports") || n.has("team sports");
  return [...n].filter(([t, k]) => (k > 2 || t !== "gender bending") && (sporty || !SPORT.has(t))).sort((a, b) => b[1] - a[1]); };
/** One baseball episode doesn't make Jujutsu Kaisen a baseball show. */
const SPORT = set("baseball,basketball,football,volleyball,tennis,swimming,racing,boxing");
const STYLED: Record<string, string> = { mappa: "MAPPA", "j.c. staff": "J.C.Staff", "j.c.staff": "J.C.Staff", "tms entertainment": "TMS Entertainment", "production i.g.": "Production I.G", "production i.g": "Production I.G", olm: "OLM", "p.a. works": "P.A. Works", aic: "AIC", "ajia-do": "Ajia-do", ufotable: "ufotable", "feel.": "feel.", "silver link.": "Silver Link", "a.c.g.t.": "A.C.G.T", "emt squared": "EMT Squared", "wit studio": "Wit Studio", cloverworks: "CloverWorks", "comix wave films": "CoMix Wave Films", "science saru": "Science SARU", "liden films": "LIDENFILMS", "studio 4°c": "Studio 4°C", c2c: "C2C", "signal.md": "Signal.MD", gohands: "GoHands", "david production": "David Production", "studio a-cat": "Studio A-Cat", tnk: "TNK", naz: "NAZ", engi: "ENGI", "aic a.s.t.a.": "AIC ASTA", "aic spirits": "AIC Spirits" };
function studio(x: Raw): string { const s = (x.studios[0] ?? "").replace(/[\s,]+(co\.?,?\s*ltd\.?|inc\.?|k\.k\.?|llc\.?|ltd\.?)$/i, "").trim(); return STYLED[s] ?? s.replace(/(^|[\s-])([a-z])/g, (m) => m.toUpperCase()); }
/** "TV series from 2020 by MAPPA. First season: 24 episodes." Built only from the dataset. */
function facts(x: Raw, seasons: number): string {
  const kind = x.type === "MOVIE" ? "Film" : x.type === "ONA" ? "Web series" : x.type === "OVA" ? "Video release (OVA)" : "TV series", by = studio(x);
  const count = x.type !== "MOVIE" && x.episodes > 1 ? ` ${seasons > 1 ? "First season: " : ""}${x.episodes} episodes.` : "";
  return `${kind}${x.animeSeason.year ? ` from ${x.animeSeason.year}` : ""}${by ? ` by ${by}` : ""}.${count}`;
}
/** Optional: made by `npm run describe`. */
const WIKI: Record<string, WikiText> = existsSync("data/wikipedia.json") ? JSON.parse(readFileSync("data/wikipedia.json", "utf8")) : {};
const WRITTEN = JSON.parse(readFileSync("tools/blurbs.json", "utf8")) as Record<string, { title?: string; text: string }>;
const shows = [...groups.values()].map((g) => {
  const tv = g.filter((x) => x.type === "TV"), start = g.find((x) => x.sources.includes("https://anilist.co/anime/227")) /* FLCL began as a video release */ ?? (tv.length ? tv : g).sort((a, b) => (a.animeSeason.year ?? 9999) - (b.animeSeason.year ?? 9999) || a.title.length - b.title.length)[0]!;
  const named = themes(start);
  return { x: start, members: g, seasons: tv.length, tags: named.map(([t]) => t), firm: new Set(named.filter(([, k]) => k > 1).map(([t]) => t)), fame: Math.max(...g.map(fame)) + Math.log2(g.length) * 4 };
}).filter((s) => s.tags.length >= 4).sort((a, b) => b.fame - a.fame).slice(0, want);

const used = new Map<string, number>();
for (const s of shows) for (const t of s.tags) used.set(t, (used.get(t) ?? 0) + 1);
const keep = (t: string) => { const n = used.get(t)!; return n >= 5; };   // too rare or too common says nothing
const idOf = (x: Raw) => Number(x.sources.find((s) => s.includes("anilist.co"))!.split("/").pop());
const title = (x: Raw) => name(x).replace(/ \(TV\)$/, "").replace(/ +([!?])/g, "$1");
/** Sexual comedies about children or siblings. The dataset doesn't tag them as adult. */
const BLOCKED = /^(kiss-x-sis|kodomo-no-jikan|astarotte|recently-my-sister|moetan|kyou-no-5|listen-to-me-girls|gushing-over-magical|magikano|dance-in-the-vampire|onii-chan-dakedo|i-dont-like-you-at-all-big)/;
/** Other names worth finding a show by: its Japanese title, and its sequels and films ("Naruto: Shippuden"). Parts joined by hand come first, as they once had stars of their own. */
function others(main: string, x: Raw, members: Raw[]): string[] {
  const seen = new Set([slug(main)]), joined = (m: Raw) => Number(JOINED.has(idOf(m)));
  return [x.title, ...[...members].sort((a, b) => joined(b) - joined(a) || fame(b) - fame(a)).flatMap((m) => [title(m), m.title])].filter((t) => { const k = slug(t).replace(/-(\d+|i+|part-\d+|(\d+(st|nd|rd|th)-)?season(-\d+)?)$/, ""); return k !== "" && t.length < 70 && !seen.has(k) && seen.add(k); }).slice(0, 8);
}
/** What the show was adapted from, if that was a comic. import-manga.ts uses this. */
function origin(x: Raw): string | undefined {
  const has = (...t: string[]) => t.some((n) => x.tags.includes(n));
  if (has("original work", "based on a video game", "based on a mobile game")) return undefined;
  return has("manhua") ? "Manhua" : has("manhwa") ? "Manhwa" : has("based on a webtoon") ? "Webtoon" : has("based on a manga", "based on a 4-koma manga", "4-koma manga") ? "Manga" : undefined;
}
/** For the filters: how much there is to watch, when it began, and whether more is on the way. "soon" means none of it is out yet. */
function size(x: Raw, members: Raw[]) {
  const series = members.filter((m) => m.type === "TV" || m.type === "ONA"), out_ = (m: Raw) => m.status === "FINISHED" || m.status === "ONGOING";
  const main = series.some((m) => m.type === "TV") ? series.filter((m) => m.type === "TV") : series;
  const best = Math.max(...members.filter((m) => m.type === "TV" || m.type === "MOVIE" || m === x).map((m) => m.score?.arithmeticMean ?? 0)), first = x.score?.arithmeticMean ?? best;
  return { rated: Math.round(((first * 2 + best) / 3) * 10) / 10, eps: x.type === "MOVIE" ? 1 : main.filter(out_).reduce((n, m) => n + m.episodes, 0) || x.episodes, year: x.animeSeason.year, ...(x.type === "MOVIE" && { film: 1 }), ...(members.some((m) => m.type !== "OVA" && (m.status === "ONGOING" || m.status === "UPCOMING")) && { on: 1 }), ...(x.status === "UPCOMING" && !members.some((m) => m.type !== "SPECIAL" && m.type !== "OVA" && out_(m)) && { soon: 1 as const }) };
}
const seen = new Map<string, number>(), lost = new Set(Object.keys(WRITTEN));
const out = shows.flatMap(({ x, members, seasons, tags, firm }) => {
  const id = idOf(x), own = WRITTEN[id], wiki = WIKI[id], main = own?.title ?? title(x), good = tags.filter(keep), key = slug(main) || main;
  if (own) lost.delete(String(id));
  if (good.length < 4 || seen.has(key) || BLOCKED.test(key)) return [];      // the dataset doesn't link every season
  seen.set(key, id);
  const much = size(x, members), kinds = good.filter((t) => !GENRES.has(t)), sure = firmCount(kinds.filter((t) => firm.has(t)).length);
  return [{ id, title: main, alt: others(main, x, members), facts: much.soon ? `Not out yet. ${facts(x, seasons)}` : facts(x, seasons), origin: origin(x), ...much, ...(own ? { text: own.text } : wiki?.text && { text: wiki.text, page: wiki.page }), genres: good.filter((t) => GENRES.has(t)).map((t) => t[0]!.toUpperCase() + t.slice(1)), tags: kinds.map((n, i) => ({ name: n, rank: i < sure ? FIRM : STRAY, spoiler: SPOILER.has(n) })), prequelId: AFTER[id] ?? null }];
});
const kept = new Set(out.map((s) => s.id));
for (const [later, first] of Object.entries(AFTER)) if (kept.has(Number(later)) && !kept.has(first)) throw new Error(`${later} waits for ${first}, which isn't kept`);
writeFileSync("data/catalogue.json", JSON.stringify(out));
// Which AniList and MyAnimeList entries belong to each series, so an imported list with "Season 3" on it finds the right star.
const numbers = (g: Raw[], site: string) => [...new Set(g.flatMap((x) => x.sources.filter((s) => s.includes(site)).map((s) => Number(s.split("/").pop()))))].filter((n) => n > 0);
const rows = shows.filter((s) => kept.has(idOf(s.x)));
mkdirSync("public", { recursive: true });
writeFileSync("public/ids.json", JSON.stringify({ version: 1, anilist: rows.map((s) => [idOf(s.x), ...numbers(s.members, "anilist.co").filter((n) => n !== idOf(s.x))]), mal: rows.map((s) => [idOf(s.x), ...numbers(s.members, "myanimelist.net")]) }));
console.log(`${all.length} entries → ${usable.length} usable → ${groups.size} franchises → kept ${out.length}`);
console.log(out.slice(0, 90).map((s) => s.title).join(" | "));
console.log([...used].filter(([t]) => keep(t)).sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t} ${n}`).join(", "));
for (const id of lost) { const g = shows.find((s) => s.members.some((m) => idOf(m) === Number(id))); console.log("unused description", id, WRITTEN[id]!.title ?? (WRITTEN[id] as { was?: string }).was, "→", g ? `${idOf(g.x)} ${title(g.x)}` : "not kept"); }
