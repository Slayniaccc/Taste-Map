import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Page } from "./code";
import { read, write } from "./keep";
import { plain } from "./lists";
import type { MapShow } from "./map";

/**
 * Cover art drawn from a title's own themes, printed like an old matchbox label: two flat inks on coloured paper.
 * It shows until the real cover has loaded, or when there isn't one (see useRealCovers).
 * Pictures sit in a 48 by 48 box. Each is [filled shapes, cut-out details].
 */
const PICTURES: Record<string, [string, string?]> = {
  ball: ["M24 5a19 19 0 1 0 0 38a19 19 0 1 0 0-38Z", "M24 5v38M5 24h38M10.500 10.500C17 17 17 31 10.500 37.500M37.500 10.500C31 17 31 31 37.500 37.500"],
  sword: ["M22 3h4l2 5v23h-8V8ZM13 31h22v4H13ZM21.500 35h5v9h-5Z", "M24 8v22"],
  robot: ["M9 14h30v24H9ZM22 5h4v9h-4ZM4 21h5v10H4ZM39 21h5v10h-5Z", "M15 21h6v6h-6ZM27 21h6v6h-6ZM16 33h16"],
  note: ["M18 8l22-4v28a6 5 0 1 1-4-4.700V13l-14 2.600V36a6 5 0 1 1-4-4.700Z"],
  heart: ["M24 42C6 29 4 20 8 13c4-6 12-5 16 2c4-7 12-8 16-2c4 7 2 16-16 29Z"],
  mask: ["M10 14C8 9 9 5 12 3c1 5 4 7 7 8h10c3-1 6-3 7-8c3 2 4 6 2 11c3 14-3 25-14 30C13 39 7 28 10 14Z", "M14 20l7 3l-6 3ZM34 20l-7 3l6 3ZM17 32h14l-2 4h-2l-1-2l-2 2l-2-2l-1 2h-2Z"],
  cup: ["M7 20h27v13a10 9 0 0 1-10 9h-7A10 9 0 0 1 7 33ZM34 23h4a5 6 0 0 1 0 13h-4v-4h3a2 3 0 0 0 0-5h-3ZM14 15c-4-4 3-5 0-10h3c3 5-3 6 0 10ZM23 15c-4-4 3-5 0-10h3c3 5-3 6 0 10Z"],
  wand: ["M32 3l3.500 8.500L44 15l-8.500 3.500L32 27l-3.500-8.500L20 15l8.500-3.500ZM22 22l4 4L9 43l-4-4ZM10 6l1.500 3.500L15 11l-3.500 1.500L10 16l-1.500-3.500L5 11l3.500-1.500Z"],
  rocket: ["M24 2c8 7 10 16 8 28H16C14 18 16 9 24 2ZM14 22l-7 9v8l8-5ZM34 22l7 9v8l-8-5ZM20 33h8l-4 12Z", "M24 13a4 4 0 1 0 0 8a4 4 0 1 0 0-8Z"],
  lens: ["M20 4a16 16 0 1 0 0 32a16 16 0 1 0 0-32ZM31 34l4-4l10 10l-4 4Z", "M20 10a10 10 0 1 0 0 20a10 10 0 1 0 0-20Z"],
  ghost: ["M24 4c-10 0-15 8-15 18v22l5-4l5 4l5-4l5 4l5-4l5 4V22C39 12 34 4 24 4Z", "M18 17v6M30 17v6M21 30h6"],
  cat: ["M8 6l9 7h14l9-7v20a16 16 0 0 1-32 0Z", "M17 22v4M31 22v4M22 31l2 2l2-2M3 27h9M36 27h9M4 34l8-2M44 34l-8-2"],
  bolt: ["M28 2L9 27h13l-4 19l21-27H26Z"],
  book: ["M4 8c8-2 14 0 20 4c6-4 12-6 20-4v30c-8-2-14 0-20 4c-6-4-12-6-20-4Z", "M24 12v29M10 16c4-.500 7 0 9 1.500M10 23c4-.500 7 0 9 1.500M38 16c-4-.500-7 0-9 1.500M38 23c-4-.500-7 0-9 1.500"],
  gate: ["M3 7c14 3 28 3 42 0v6c-14 2.500-28 2.500-42 0ZM10 13h6v31h-6ZM32 13h6v31h-6ZM8 20h32v5H8Z"],
  hill: ["M2 42L18 13l8 13l6-8l14 24Z", "M13 22l5 4l4-6"],
  crown: ["M5 14l10 9l9-16l9 16l10-9l-4 27H9Z", "M10 35h28"],
  castle: ["M6 44V16h5v4h4v-4h5v4h8v-4h5v4h4v-4h5v28H29V34a5 5 0 0 0-10 0v10ZM22 15V3l12 4l-9 4v4Z"],
  target: ["M21 2h6v8h-6ZM21 38h6v8h-6ZM2 21h8v6H2ZM38 21h8v6h-8ZM24 8a16 16 0 1 0 0 32a16 16 0 1 0 0-32Z", "M24 14a10 10 0 1 0 0 20a10 10 0 1 0 0-20ZM24 21v6M21 24h6"],
  flower: ["M24 4a8 8 0 0 1 7 11a8 8 0 1 1 5 15a8 8 0 1 1-12 9a8 8 0 1 1-12-9a8 8 0 1 1 5-15A8 8 0 0 1 24 4Z", "M24 19a5 5 0 1 0 0 10a5 5 0 1 0 0-10Z"],
  gear: ["M20 2h8l1 6l5 2l5-4l5 6l-4 5l1 5l6 2v7l-6 1l-2 5l4 5l-6 5l-5-3l-4 2l-1 5h-7l-1-5l-5-2l-5 3l-5-5l3-5l-2-5l-5-1v-7l6-2l1-5l-4-5l5-5l5 3l5-2Z", "M24 17a7 7 0 1 0 0 14a7 7 0 1 0 0-14Z"],
  anchor: ["M21 13h6v24c6-1 9-4 10-8l-4 1l7-9l5 10l-4-1c-2 9-8 14-17 15C15 44 9 39 7 30l-4 1l5-10l7 9l-4-1c1 4 4 7 10 8ZM15 16h18v5H15ZM24 2a6 6 0 1 0 0 12a6 6 0 1 0 0-12Z", "M24 6a2 2 0 1 0 0 4a2 2 0 1 0 0-4Z"],
  bowl: ["M4 22h40c0 9-5 15-12 18v4H16v-4C9 37 4 31 4 22ZM26 19L40 2l3 2L31 19ZM18 19L33 1l3 2L23 19Z", "M9 28h30"],
  moon: ["M32 4a20 20 0 1 0 12 30A17 17 0 0 1 32 4ZM36 12l1.500 4L41 17.500L37.500 19L36 23l-1.500-4L31 17.500L34.500 16Z"],
  cards: ["M5 10l20-6l9 30l-20 7ZM30 6l13 5l-9 28l-1-3Z", "M20 14l6 8l-4 9l-6-8Z"],
  burst: ["M24 1l5 11l11-6l-4 12l11 5l-11 5l5 12l-12-4l-5 11l-5-11l-12 4l5-12L1 23l11-5L8 6l11 6Z", "M17 20v3M31 20v3M16 28c4 6 12 6 16 0Z"],
  brush: ["M41 3c4 3 3 6 0 10L25 31l-8-7L33 6c3-3 5-4 8-3ZM15 26l8 7c-1 9-9 12-19 10c5-3 3-6 4-11c1-4 4-6 7-6Z"],
  clock: ["M24 4a20 20 0 1 0 0 40a20 20 0 1 0 0-40Z", "M24 12v12l8 6M24 7v2M24 39v2M7 24h2M39 24h2"],
  glove: ["M12 24C8 12 14 4 25 4c12 0 17 8 14 20l-3 9H15ZM15 35h21v9H15Z", "M15 20c5 3 9 3 12-1M15 39h21"],
  wheel: ["M24 4a20 20 0 1 0 0 40a20 20 0 1 0 0-40Z", "M24 13a11 11 0 1 0 0 22a11 11 0 1 0 0-22ZM24 13v22M13 24h22"],
  city: ["M3 44V20h9v-9h11v13h4V5h10v14h8v25Z", "M8 26v3M8 34v3M17 17v3M17 26v3M17 34v3M32 11v3M32 20v3M32 29v3M41 26v3M41 34v3"],
};
/** The first theme on a title's list that has a picture wins. */
const FOR = new Map(Object.entries({
  ball: "basketball,baseball,football,volleyball,tennis,team sports,sports", sword: "swordplay,samurai,ninja,Historical,historical", robot: "mecha,robots,cyborgs,artificial intelligence", note: "idols,bands,Music,dancing",
  heart: "romcom,love triangle,Romance,harem,reverse harem,tsundere", mask: "demons,yokai,exorcism,dark fantasy,acting,secret identity", cup: "working life,iyashikei,college", wand: "magical girls,magic,witches,magic school", rocket: "space,aliens,Sci-fi,astronomy",
  lens: "detectives,crime,Mystery,espionage,heists,battle of wits,genius", ghost: "ghosts,undead,Supernatural,Horror,cosmic horror", cat: "animal cast,kemonomimi,creature taming", bolt: "super powers,superheroes,monsters,shapeshifting", book: "school,school clubs,coming of age,otaku culture,chuunibyou",
  gate: "mythology", hill: "travel,rural,detailed landscapes,environment,Adventure,survival", crown: "royalty,politics,villainess", castle: "isekai,dungeons,elves,dragons,fairy tales,Fantasy", target: "guns,war,assassins,death games", flower: "girls' love,boys' love,family,friendship,parenting,found family,kuudere",
  gear: "steampunk,time loops", anchor: "pirates,mermaids,swimming", bowl: "food", moon: "vampires,urban fantasy,Psychological", cards: "card games,gambling,shogi", burst: "slapstick,parody,surreal humour,Comedy", brush: "art,photography", clock: "time travel", glove: "boxing,martial arts,delinquents,training,tournaments,mafia,rivalry", wheel: "racing", city: "cyberpunk,dystopia,post-apocalyptic,video games,virtual worlds,bullying,medicine",
}).flatMap(([picture, themes]) => themes.split(",").map((t): [string, string] => [t, picture])));

/** Picked by hand for the best-known titles, where their themes lead to an odd picture. By id, on both pages. */
const CHOSEN: Record<number, string> = {
  21: "anchor" /* One Piece */, 1251: "anchor" /* Nadia: Secret of Blue Water */, 2890: "anchor" /* Ponyo */,
  45: "sword" /* Rurouni Kenshin */, 20: "sword" /* Naruto */, 249: "sword" /* InuYasha */, 918: "sword" /* Gintama */, 20789: "sword" /* The Seven Deadly Sins */, 11757: "sword" /* Sword Art Online */, 355: "sword" /* Shakugan no Shana */, 356: "sword" /* Fate/stay night */, 151970: "sword" /* Shangri-La Frontier */,
  16498: "castle" /* Attack on Titan */, 431: "castle" /* Howl's Moving Castle */, 20920: "castle" /* DanMachi */, 513: "castle" /* Laputa: Castle in the Sky */, 101280: "castle" /* That Time I Got Reincarnated as a Slime */, 109979: "castle" /* The Boy and the Heron */,
  572: "hill" /* Nausicaa */, 486: "hill" /* Kino's Journey */, 97986: "hill" /* Made in Abyss */, 98444: "hill" /* Laid-Back Camp */,
  1689: "flower" /* 5 Centimeters Per Second */, 578: "flower" /* Grave of the Fireflies */, 7711: "flower" /* Arrietty */, 415: "flower" /* My Neighbors the Yamadas */, 1704920619: "flower" /* A Bride's Story */, 20954: "flower" /* A Silent Voice */,
  121: "gear" /* Fullmetal Alchemist */, 16662: "gear" /* The Wind Rises */, 105333: "gear" /* Dr. Stone */,
  512: "wand" /* Kiki's Delivery Service */, 232: "wand" /* Cardcaptor Sakura */, 6702: "wand" /* Fairy Tail */,
  21459: "bolt" /* My Hero Academia */, 1293: "bolt" /* Urusei Yatsura */, 6213: "bolt" /* A Certain Scientific Railgun */, 105310: "bolt" /* Fire Force */,
  1254: "glove" /* Saint Seiya */, 21087: "glove" /* One Punch Man */, 967: "glove" /* Fist of the North Star */,
  6045: "heart" /* Kimi ni Todoke */, 101921: "heart" /* Kaguya-sama */, 103572: "heart" /* The Quintessential Quintuplets */, 24: "heart" /* School Rumble */,
  108268: "book" /* Ascendance of a Bookworm */, 21827: "book" /* Violet Evergarden */, 97940: "book" /* Black Clover */, 133965: "book" /* Komi Can't Communicate */,
  164: "mask" /* Princess Mononoke */, 1808126332: "mask" /* Homunculus */, 20605: "mask" /* Tokyo Ghoul */,
  1340139880: "moon" /* Goodnight Punpun */, 1845772697: "moon" /* Tomie */, 1937614519: "moon" /* Remina */, 151514: "moon" /* Orb: On the Movements of the Earth */,
  1: "rocket" /* Cowboy Bebop */, 433: "rocket" /* The Place Promised in Our Early Days */,
  2756: "cat" /* Yobi, the Five Tailed Fox */, 934: "ghost" /* Higurashi */, 2579: "clock" /* Willy Fog */, 966: "burst" /* Crayon Shin-chan */, 1202938227: "burst" /* Yotsuba&! */, 1969463520: "brush" /* Billy Bat */, 1371: "gate" /* Phoenix */,
};

/** These say the most about a title, so they win wherever they are on its list. */
const TELLING = new Set("basketball,baseball,football,volleyball,tennis,team sports,racing,boxing,swimming,idols,bands,magical girls,mecha,card games,shogi,gambling,food,ninja,samurai,pirates,vampires,detectives,time travel,time loops,exorcism,steampunk,cyberpunk,yokai".split(","));
/** Half of everything is set in a school. Use these only when nothing more telling fits. */
const COMMON = new Set("school,school clubs,coming of age,friendship,family,super powers,magic,monsters,robots,college,Historical,historical".split(","));

const PAPERS: Record<Page, [paper: string, shape: string, ink: string][]> = {
  anime: [["#ffd0ae", "#ee6a4d", "#1b1f58"], ["#cfe0ff", "#5b86e5", "#14205e"], ["#cdeed8", "#3f9e78", "#12305a"], ["#ffe49a", "#ec7a5c", "#2b1a57"], ["#f6d2ea", "#a65cc4", "#231a58"], ["#bfeaf0", "#e0709a", "#17265c"], ["#e8e0ff", "#ffb347", "#241c5e"]],
  manga: [["#fbfdf9", "#9fcdb6", "#11211a"], ["#dff1e7", "#6fa58b", "#11211a"], ["#ecefe8", "#b4bcb4", "#11211a"], ["#b9e0cc", "#fbfdf9", "#11211a"], ["#ffffff", "#c9d6cf", "#11211a"]],
};
const mix = (id: number, k: number) => { const x = Math.imul(id ^ (k * 0x9e3779b1), 0x85ebca6b) >>> 0; return ((x ^ (x >>> 15)) >>> 0) / 4294967296; };

export function pictureFor(s: Pick<MapShow, "id" | "genres" | "tags" | "firm">, hidden: string[] = []): string {
  const chosen = CHOSEN[s.id];
  if (chosen) return chosen;
  const fits = (themes: string[]) => themes.filter((t) => FOR.has(t) && !hidden.includes(t));
  // One stray tag can put "food" on a pirate story, so only firm themes choose, unless none of them has a picture.
  const firm = fits([...s.tags.slice(0, s.firm), ...s.genres]), all = firm.length ? firm : fits(s.tags);
  return FOR.get(all.find((t) => TELLING.has(t)) ?? all.find((t) => !COMMON.has(t)) ?? all[0] ?? "") ?? "burst";
}

/** `real` is the address of the real cover, or null while it's being looked up. */
export function Cover({ show, page, real, hidden }: { show: MapShow; page: Page; real?: string | null; hidden: string[] }) {
  const [whole, setWhole] = useState("");
  const papers = PAPERS[page], [paper, shape, ink] = papers[Math.floor(mix(show.id, 1) * papers.length)]!, [solid, detail] = PICTURES[pictureFor(show, hidden)]!;
  const behind = Math.floor(mix(show.id, 2) * 5), size = 0.92 + mix(show.id, 3) * 0.3, tilt = Math.round((mix(show.id, 4) - 0.5) * 26), x = 40 + (mix(show.id, 5) - 0.5) * 12, y = 58 + (mix(show.id, 6) - 0.5) * 18;
  return (
    <div className="cover" data-real={real === undefined ? undefined : real && real === whole ? "here" : "coming"}><svg viewBox="0 0 80 114" aria-hidden="true" focusable="false">
      <rect width="80" height="114" fill={paper} />
      <g className="art">
        {behind === 0 && <circle cx={x} cy={y} r="31" fill={shape} />}
        {behind === 1 && <path d="M0 72 80 34V114H0Z" fill={shape} />}
        {behind === 2 && Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6, b = a + 0.26; return <path key={i} d={`M${x} ${y}L${x + 140 * Math.cos(a)} ${y + 140 * Math.sin(a)}L${x + 140 * Math.cos(b)} ${y + 140 * Math.sin(b)}Z`} fill={shape} />; })}
        {behind === 3 && [0, 1, 2, 3, 4].map((i) => <rect key={i} y={64 + i * 11} width="80" height={3 + i * 1.6} fill={shape} />)}
        {behind === 4 && <path d={`M12 114V${y - 8}a28 28 0 0 1 56 0V114Z`} fill={shape} />}
        <g transform={`translate(${x} ${y}) rotate(${tilt}) scale(${size}) translate(-24 -24)`}>
          <path d={solid} fill={ink} />
          {detail && <path d={detail} fill={/Z/.test(detail) ? paper : "none"} stroke={paper} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />}
        </g>
      </g>
      <rect x="3" y="3" width="74" height="108" fill="none" stroke={ink} strokeWidth="1.6" />
    </svg>{real && <img src={real} alt="" referrerPolicy="no-referrer" onLoad={() => setWhole(real)} onError={() => forget(real)} />}</div>);
}

/** Pictures are only ever loaded from here, whatever AniList sends back. Its stand-in for a missing cover doesn't count as one. */
const SAFE = /^https:\/\/s4\.anilist\.co\/file\/[\w./-]+$/, BLANK = /\/default\.\w+$/, usable = (url: unknown): url is string => typeof url === "string" && SAFE.test(url) && !BLANK.test(url);
type Found = { id?: unknown; title?: { romaji?: unknown; english?: unknown } | null; synonyms?: unknown; coverImage?: { large?: unknown } | null } | null;

/** One question for every title on screen. Anime here have AniList's own numbers. Manga use their anime's number, so those are looked up by name. */
export function question(page: Page, shows: MapShow[]): { query: string; variables: Record<string, unknown> } {
  if (page === "anime") return { query: "query ($ids: [Int]) { Page(perPage: 50) { media(id_in: $ids, type: ANIME) { id coverImage { large } } } }", variables: { ids: shows.map((s) => s.id) } };
  return { query: `query (${shows.map((_, i) => `$v${i}: String`).join(", ")}) { ${shows.map((_, i) => `m${i}: Page(perPage: 5) { media(search: $v${i}, type: MANGA, format_not: NOVEL, sort: SEARCH_MATCH) { title { romaji english } synonyms coverImage { large } } }`).join(" ")} }`, variables: Object.fromEntries(shows.map((s, i) => [`v${i}`, s.title])) };
}
/** The cover addresses in AniList's answer: empty for a title with no cover, and missing for one it said nothing about. Searching by name nearly always finds something, so a manga's cover only counts when the name is the same. */
export function addresses(page: Page, shows: MapShow[], data: unknown): Map<number, string> {
  const pages = (data ?? {}) as Record<string, { media?: Found[] | null } | null>, found = new Map<number, string>();
  shows.forEach((s, i) => {
    const media = (page === "anime" ? pages.Page : pages[`m${i}`])?.media;
    if (!Array.isArray(media)) return;
    const mine = new Set([s.title, ...(s.alt ?? [])].map(plain)), named = (m: Found) => [m?.title?.english, m?.title?.romaji, ...(Array.isArray(m?.synonyms) ? m.synonyms : [])].some((t) => typeof t === "string" && mine.has(plain(t)));
    const url = media.find((m) => (page === "anime" ? m?.id === s.id : named(m)))?.coverImage?.large;
    found.set(s.id, usable(url) ? url : "");
  });
  return found;
}

/** Opens the connections to AniList before they're needed. A browser soon drops one that goes unused, so taps and typing open them again. */
const SITES = [["https://graphql.anilist.co", true], ["https://s4.anilist.co", false]] as const;       // questions carry no cookies, and that takes its own kind of connection
let links: HTMLLinkElement[] | undefined, opened = 0;
export function connect() {
  if (Date.now() - opened < 5000) return;
  opened = Date.now();
  links ??= SITES.map(([href, plainly]) => Object.assign(document.createElement("link"), { rel: "preconnect", href, ...(plainly ? { crossOrigin: "anonymous" } : {}) }));
  document.head.append(...links);
}

/** Where a cover is, and the day AniList said so. An empty address means it has none. Day 0 means AniList never said, so that isn't kept. */
export type Place = { at: string; day: number };
const KEPT = "taste-map-covers-at", today = () => Math.floor(Date.now() / 86_400_000);
/** Addresses this browser kept from before, checked one by one. They last a month, or a week for a title that had no cover. */
export const readPlaces = (kept: unknown, day: number) => new Map((Array.isArray(kept) ? kept : []).flatMap((r: unknown): [string, Place][] => {
  const [key, at, since] = Array.isArray(r) ? r as unknown[] : [], age = day - Number(since);
  return typeof key === "string" && (at === "" || usable(at)) && Number.isInteger(since) && age >= 0 && age < (at ? 30 : 7) ? [[key, { at, day: Number(since) }]] : [];
}));
export const toKeep = (places: Map<string, Place>) => [...places].filter(([, p]) => p.day > 0).slice(-400).map(([key, p]) => [key, p.at, p.day]);
let kept: Map<string, Place> | undefined;
const places = () => (kept ??= readPlaces(read(KEPT), today()));
/** A picture that no longer loads may have moved, so its address is asked for again next time. */
function forget(url: string) {
  for (const [key, p] of places()) if (p.at === url) places().set(key, { at: "", day: 0 });
  write(KEPT, toKeep(places())); tell();
}

const asking = new Set<string>(), listening = new Set<() => void>(), MOST = { anime: 50, manga: 25 };
let round = 0, restUntil = 0, moved = 0, asked: number[] = [];
const listen = (l: () => void) => { listening.add(l); return () => { listening.delete(l); }; }, tell = () => { round++; for (const l of listening) l(); };

/** Asks AniList where these covers are. If the list changes meanwhile, the answer still counts: it's nearly here, and those titles often come back. */
async function ask(page: Page, shows: MapShow[]) {
  const keys = shows.map((s) => `${page}${s.id}`);
  for (const k of keys) asking.add(k);
  asked = [...asked.filter((t) => Date.now() - t < 60_000), Date.now()];
  const res = await fetch("https://graphql.anilist.co", { method: "POST", signal: AbortSignal.timeout(15_000), headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(question(page, shows)) }).catch(() => null);
  const found = res?.ok ? addresses(page, shows, (await res.json().catch(() => null) as { data?: unknown } | null)?.data) : null;
  for (const k of keys) asking.delete(k);
  if (found) { for (const s of shows) places().set(`${page}${s.id}`, { at: found.get(s.id) ?? "", day: found.has(s.id) ? today() : 0 }); write(KEPT, toKeep(places())); }
  else { restUntil = Date.now() + 60_000; setTimeout(tell, 61_000); }      // busy or offline: the drawn covers stay, and it tries again in a minute
  tell();
}

/**
 * Finds the covers of the titles `shown` on screen, and of those that may come `soon`, in one question. The pictures load from AniList once they're on screen. This browser keeps their addresses, never the pictures.
 * It asks straight away, unless the list is still changing: `settled` is false until the ratings have loaded, because the first list gives way to a better one then.
 */
export function useRealCovers(page: Page, { on, settled, shown, soon }: { on: boolean; settled: boolean; shown: MapShow[]; soon: MapShow[] }): (id: number) => string | null | undefined {
  useSyncExternalStore(listen, () => round);
  const lacking = (s: MapShow) => on && !places().has(`${page}${s.id}`) && !asking.has(`${page}${s.id}`), first = shown.filter(lacking), need = [...new Set([...first, ...soon.filter(lacking)])].slice(0, MOST[page]);
  const latest = useRef(need), urgent = first.length > 0, key = (urgent ? first : need).map((s) => s.id).join(), resting = Date.now() < restUntil;
  useEffect(() => { latest.current = need; });
  useEffect(() => {
    if (!key || resting || (!urgent && asked.filter((t) => Date.now() - t < 60_000).length > 11)) return;       // AniList allows 30 questions a minute, so guesses leave room for what's on screen
    const calm = settled && Date.now() - moved > 1000;
    if (settled && urgent) moved = Date.now();
    const wait = setTimeout(() => { if (latest.current.length) void ask(page, latest.current); }, !urgent ? 500 : calm ? 0 : 250);
    return () => clearTimeout(wait);
  }, [key, urgent, page, resting, settled]);
  useEffect(() => {
    if (!on) return;
    const acts = ["pointerdown", "keydown"] as const;
    connect(); for (const a of acts) addEventListener(a, connect, { passive: true });
    return () => { for (const a of acts) removeEventListener(a, connect); };
  }, [on]);
  return (id) => { const place = places().get(`${page}${id}`); return !on || (!place && resting) ? undefined : place ? place.at || undefined : null; };
}
