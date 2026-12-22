import type { MapShow } from "./map";
import type { Page } from "./code";

/** Lists from other places: a MyAnimeList export, an AniList username, or titles typed one per line. */
export type Entry = { ani?: number; mal?: number; titles: string[]; score: number; seen: boolean };
export type Ids = { version: 1; anilist: number[][]; mal: number[][] };
export type Matched = { ids: number[]; best: number[]; missed: string[] };
export class ListError extends Error {}
const MOST = 5000;

export const plain = (t: string) => t.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** "Attack on Titan Season 3 Part 2" also counts as "Attack on Titan". */
const series = (t: string) => plain(t.replace(/\s*[(\[]\s*(tv|\d{4}|manga|novel)\s*[)\]]\s*$/i, "").replace(/\s*[:\-–]?\s*(the )?(final season|(\d+(st|nd|rd|th) )?season( \d+)?|part \d+|cour \d+|[ivx]{2,4}|\d)(\s*[:\-–]?\s*(part|cour) \d+)?\s*$/i, ""));

const UNSAFE: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const inside = (block: string, tag: string) => {
  const m = new RegExp(`<${tag}>\\s*(?:<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>|([^<]*))\\s*</${tag}>`).exec(block);
  return (m?.[1] ?? m?.[2]?.replace(/&(amp|lt|gt|quot|apos);/g, (_, k: string) => UNSAFE[k]!) ?? "").trim();
};
/** Reads the XML file from myanimelist.net's own Export page. Text only: nothing in it is ever run or drawn. */
export function readMal(xml: string, page: Page): Entry[] {
  const tag = page === "anime" ? "anime" : "manga", blocks = xml.match(new RegExp(`<${tag}>[\\s\\S]*?</${tag}>`, "g")) ?? [];
  if (blocks.length === 0) throw new ListError(/<(anime|manga)>/.test(xml) ? `That's a list of ${page === "anime" ? "manga" : "anime"}. Open the ${page === "anime" ? "Manga" : "Anime"} page and add it there.` : "That isn't a MyAnimeList export.");
  return blocks.slice(0, MOST).map((b) => ({ mal: Number(inside(b, page === "anime" ? "series_animedb_id" : "manga_mangadb_id")) || undefined, titles: [inside(b, page === "anime" ? "series_title" : "manga_title")].filter(Boolean), score: (Number(inside(b, "my_score")) || 0) * 10, seen: !/^plan/i.test(inside(b, "my_status")) }));
}
/** One title per line. A line can end with a score, as in "Monster 9/10". */
export function readTitles(text: string): Entry[] {
  return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, MOST).map((l) => {
    const m = /^(.*?)[\s,;:–-]+(\d{1,2})\s*\/\s*10$/.exec(l), score = m ? Math.min(10, Number(m[2])) * 10 : 0;
    return { titles: [(m ? m[1]! : l).replace(/^(\d+[.)]|[-*•])\s+/, "")], score, seen: true };
  });
}

const LIST = `query ($userName: String!, $type: MediaType!) { MediaListCollection(userName: $userName, type: $type) {
  lists { entries { mediaId status score(format: POINT_100) media { title { romaji english } } } } } }`;
export async function fetchAniList(userName: string, page: Page, get: typeof fetch = fetch): Promise<Entry[]> {
  let res: Response;
  try { res = await get("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ query: LIST, variables: { userName, type: page === "anime" ? "ANIME" : "MANGA" } }) }); } catch { throw new ListError("Can't reach AniList. Check your connection, or paste your titles instead."); }
  if (res.status === 429) throw new ListError(`AniList is busy. Try again in ${res.headers.get("Retry-After") ?? 60} seconds.`);
  if (res.status === 404) throw new ListError("AniList has no one with that username, or the list is private.");
  type Row = { mediaId: number; status: string; score: number; media: { title: { romaji: string | null; english: string | null } } | null };
  const body = await res.json().catch(() => null) as { data?: { MediaListCollection: { lists: { entries: Row[] }[] } | null } } | null, lists = body?.data?.MediaListCollection?.lists;
  if (!res.ok || !Array.isArray(lists)) throw new ListError("AniList couldn't answer that. Try again in a minute.");
  return [...new Map(lists.flatMap((l) => l.entries).map((e) => [e.mediaId, e])).values()].slice(0, MOST)
    .map((e) => ({ ani: page === "anime" ? e.mediaId : undefined, titles: [e.media?.title.english, e.media?.title.romaji].filter((t): t is string => !!t), score: Number(e.score) || 0, seen: e.status !== "PLANNING" }));
}

/** Finds each entry on the chart by its number, then by its name. Seasons fold into their series, keeping the best score. */
export function match(entries: Entry[], shows: Pick<MapShow, "id" | "title" | "alt">[], ids: Ids | null): Matched {
  const known = new Set(shows.map((s) => s.id)), ani = new Map<number, number>(), mal = new Map<number, number>(), names = new Map<string, number>();
  for (const [id, ...rest] of ids?.anilist ?? []) for (const n of [id!, ...rest]) ani.set(n, id!);
  for (const [id, ...rest] of ids?.mal ?? []) for (const n of rest) mal.set(n, id!);
  for (const s of shows) if (!names.has(plain(s.title))) names.set(plain(s.title), s.id);
  for (const s of shows) for (const t of s.alt ?? []) if (!names.has(plain(t))) names.set(plain(t), s.id);
  // People write "Frieren" and "Demon Slayer". The list runs from most to least famous, so the best-known one gets the short name.
  for (const s of shows) { const head = plain(s.title.split(/:|\s[-–]\s/)[0]!); if (head.length >= 4 && !names.has(head)) names.set(head, s.id); }
  const found = new Map<number, number>(), missed: string[] = [];
  for (const e of entries) {
    if (!e.seen) continue;
    const id = [e.ani !== undefined ? ani.get(e.ani) : undefined, e.mal !== undefined ? mal.get(e.mal) : undefined, ...e.titles.map((t) => names.get(plain(t))), ...e.titles.map((t) => names.get(series(t)))].find((x) => x !== undefined && known.has(x));
    if (id === undefined) { if (e.titles[0]) missed.push(e.titles[0]); } else found.set(id, Math.max(found.get(id) ?? 0, e.score));
  }
  const place = new Map(shows.map((s, i) => [s.id, i]));
  return { ids: [...found.keys()], best: [...found].sort((a, b) => b[1] - a[1] || place.get(a[0])! - place.get(b[0])!).map(([id]) => id), missed };
}
