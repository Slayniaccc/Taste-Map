// Scores the suggestions on real people's ratings.
//   tsx tools/evaluate.ts ratings.csv                              learns from most of the people, tests on 500 others
//   tsx tools/evaluate.ts test-ratings.csv public/liked.json       tests links that were learned elsewhere, on people kept out of that
//   tsx tools/evaluate.ts test-ratings.csv public/liked.json next  scores "Not for me" as well
// The file needs user_id,anime_id,rating columns with MyAnimeList IDs. It isn't included: see the README.
import { readFileSync } from "node:fs";
import { readMap, toShows } from "../src/map";
import { byTheme, evenly, EVERYTHING, readLinks, suggest, trustIn, type LinkFile, type Links, type Ready } from "../src/suggest";
import { buildVectors } from "../src/taste";
import { learn, order, people } from "./learn";

const map = readMap(JSON.parse(readFileSync("public/base-map.json", "utf8"))), shows = toShows(map), byId = new Map(shows.map((s) => [s.id, s])), facts = new Map(map.shows.map((s) => [s.id, s]));
const everyone = await people(process.argv[2]!);
let seed = 7;
const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const mixed = everyone.map((p) => ({ p, k: random() })).sort((a, b) => a.k - b.k).map((x) => x.p), file = process.argv[3] ? (JSON.parse(readFileSync(process.argv[3], "utf8")) as LinkFile) : null, testing = file ? mixed.slice(0, 1000) : mixed.slice(300, 800), others = file ? [] : mixed.slice(800);   // the first 300 were for choosing settings
// Newer shows can't have been rated, so counting them would be unfair. Only shows somebody rated can be suggested here.
const rated = new Set(everyone.flatMap((p) => [...p.keys()])), last = Math.max(...[...rated].map((id) => facts.get(id)?.year ?? 0).sort((a, b) => a - b).slice(0, Math.floor(rated.size * 0.98)));
const ready: Ready = { shows: shows.filter((s) => rated.has(s.id) && (facts.get(s.id)!.year ?? 9999) <= last), facts, byId, vectors: buildVectors(shows) };
const { near, count } = learn(others), links: Links = file ? readLinks(file) : new Map(near.flatMap((r, i) => (r.length ? [[order[i]!, { fans: count[i]!, also: evenly(r.map(([b, w]): [number, number] => [order[b]!, w])) }]] : [])));
const fans = new Map<number, number>(); for (const p of others) for (const [id, s] of p) if (s >= 8) fans.set(id, (fans.get(id) ?? 0) + 1);
if (file) for (const [id, l] of links) fans.set(id, l.fans);
const popular = [...fans].sort((a, b) => b[1] - a[1]).map(([id]) => id);

/** Someone's own middle score, and ten of their top-rated series to play the part of their favourites. */
function about(p: Map<number, number>) {
  const all = [...p.values()].sort((a, b) => a - b);
  return { middle: all[Math.floor(all.length / 2)]!, top: [...p].filter(([, s]) => s >= Math.min(9, all.at(-1)!)).map((e) => ({ e, k: random() })).sort((a, b) => a.k - b.k).slice(0, 10).map(({ e }) => e[0]) };
}
/** Shows ten of someone's top-rated series, then asks what they really thought of the suggestions. "Liked" = above their own middle score. */
function trial(name: string, recommend: (picks: number[]) => number[]) {
  let suggested = 0, seen = 0, liked = 0, someone = 0, n = 0; const different = new Set<number>(); seed = 11;
  for (const p of testing) {
    const { middle, top } = about(p);
    if (top.length < 5) continue;
    const rest = new Map([...p].filter(([id]) => !top.includes(id))), recs = recommend(top), hits = recs.filter((id) => (rest.get(id) ?? 0) > middle).length;
    n++; suggested += recs.length; seen += recs.filter((id) => rest.has(id)).length; liked += hits; someone += Number(hits > 0); for (const id of recs) different.add(id);
  }
  console.log(name.padEnd(40), `liked, out of 10: ${((10 * liked) / suggested).toFixed(2)}`, `| already rated: ${((10 * seen) / suggested).toFixed(2)}, and liked ${((100 * liked) / Math.max(1, seen)).toFixed(0)}% of those`, `| people with at least one: ${((100 * someone) / n).toFixed(0)}%`, `| different shows: ${different.size}`);
}
const you = (picks: number[]) => [{ name: "", picks, seen: [] }], full: Ready = { ...ready, links, until: file?.until ?? last, ...(file ? { trust: trustIn(file) } : {}) };
console.log(`${everyone.length.toLocaleString("en-GB")} people with 60 or more series. Tested on ${testing.length} of them, learned from ${(file?.people ?? others.length).toLocaleString("en-GB")} others. Shows up to ${last}.`);
trial("Themes only", (p) => byTheme(ready, you(p)).map((r) => r.id));
for (const s of [0, 0.5, 1]) trial(`Fans, surprise ${s}`, (p) => suggest(full, you(p), EVERYTHING, s, 14).filter((r) => r.because[0]!.fans).slice(0, 10).map((r) => r.id));
trial("The whole list, as shown in the app", (p) => suggest({ ...full, shows }, you(p)).map((r) => r.id));
trial("The most popular ones", (p) => popular.filter((id) => !p.includes(id)).slice(0, 10));
trial("Picked at random", () => Array.from({ length: 10 }, () => ready.shows[Math.floor(random() * ready.shows.length)]!.id));

/** "Not for me": people turn down whatever they rated below their middle score on the first list. Is the next list better for being told? */
function again() {
  const asked: { p: Map<number, number>; middle: number; top: number[]; first: number[]; not: number[] }[] = [], list = (picks: number[], seen: number[], not: number[]) => suggest({ ...full, shows }, [{ name: "", picks, seen, not }]).map((r) => r.id); seed = 11;
  for (let round = 0; round < 4; round++) for (const p of testing) {       // four draws of favourites each, because few people turn much down
    const { middle, top } = about(p); if (top.length < 5) continue;
    const first = list(top, [], []).filter((id) => p.has(id)), not = first.filter((id) => p.get(id)! < middle);
    if (not.length) asked.push({ p, middle, top, first, not });
  }
  for (const told of [false, true]) {
    let suggested = 0, liked = 0, disliked = 0;
    for (const { p, middle, top, first, not } of asked) { const next = list(top, first, told ? not : []); suggested += next.length; liked += next.filter((id) => (p.get(id) ?? 0) > middle).length; disliked += next.filter((id) => p.has(id) && p.get(id)! < middle).length; }
    console.log((told ? "Next list, told" : "Next list, not told what was turned down").padEnd(40), `liked, out of 10: ${((10 * liked) / suggested).toFixed(2)}`, `| disliked: ${((10 * disliked) / suggested).toFixed(2)}`, `| ${asked.length.toLocaleString("en-GB")} lists`);
  }
}
if (process.argv[4] === "next") again();
