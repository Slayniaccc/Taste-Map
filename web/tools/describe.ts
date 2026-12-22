// Adds short plot summaries from English Wikipedia (CC BY-SA 4.0) for shows with no written description.
// Usage: npm run describe -- you@example.com 500     Safe to stop and run again: it carries on where it left off.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { isAnime, premise, type WikiText } from "./premise";

const contact = process.argv[2] ?? "", want = Number(process.argv[3] ?? 500), FILE = "data/wikipedia.json";
if (!/@|^https?:/.test(contact)) { console.error("Wikimedia asks every script to say who runs it. Add your email or GitHub address:\n  npm run describe -- you@example.com 500"); process.exit(1); }
const headers = { "User-Agent": `TasteMap/0.1 (${contact}) node-fetch` };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get<T>(url: string): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers }).catch(() => null);
    if (res?.ok) return (await res.json()) as T;
    if (attempt === 4 || (res && res.status < 500 && res.status !== 429)) throw new Error(`Request failed: ${res?.status ?? "no connection"}`);
    await wait(Number(res?.headers.get("Retry-After") ?? 5 * attempt) * 1000);
  }
}

type Show = { id: number; title: string; text?: string; page?: string };
const shows = JSON.parse(readFileSync("data/catalogue.json", "utf8")) as Show[];
const done: Record<string, WikiText | { text: ""; page: string }> = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : {};
const todo = shows.filter((s) => (!s.text || s.page) && !done[s.id]).slice(0, want);

// Wikidata knows which article belongs to which AniList ID (property P8729).
const query = `SELECT ?id ?name WHERE { ?item wdt:P8729 ?id. ?page schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?name. }`;
const links = await get<{ results: { bindings: { id: { value: string }; name: { value: string } }[] } }>(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`);
const pageOf = new Map(links.results.bindings.map((b) => [Number(b.id.value), b.name.value]));
console.log(`${pageOf.size} AniList shows have an English Wikipedia page. Checking ${todo.length}…`);

let found = 0;
for (const [i, s] of todo.entries()) {
  const known = pageOf.get(s.id), title = known ?? s.title;
  const url = `https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&prop=extracts&explaintext=1&redirects=1&maxlag=5&titles=${encodeURIComponent(title)}`;
  const page = (await get<{ query?: { pages?: { title: string; extract?: string }[] } }>(url)).query?.pages?.[0];
  const text = page?.extract && (known || isAnime(page.extract)) ? premise(page.extract) : null;
  done[s.id] = text ? { text, page: page!.title } : { text: "", page: "" };      // remember misses too
  if (text) found++;
  if (i % 25 === 24 || i === todo.length - 1) { writeFileSync(FILE, JSON.stringify(done)); console.log(`${i + 1} checked, ${found} found`); }
  await wait(300);                                                               // one at a time, politely
}
console.log("Now run: npm run import && npm run map");
