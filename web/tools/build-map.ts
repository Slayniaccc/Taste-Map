// Lays out the anime or manga chart. Usage: tsx tools/build-map.ts manga     Run `npm run import` first.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { UMAP } from "umap-js";
import { buildVectors, FIRM, similarity, type Show } from "../src/taste";

const seeded = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const KIND = process.argv[2] === "manga" ? "manga" : "anime", FROM = { anime: "data/catalogue.json", manga: "data/manga.json" }[KIND], TO = { anime: "public/base-map.json", manga: "public/manga-map.json" }[KIND];
const K = Number(process.env.K ?? (KIND === "manga" ? 12 : 14)), NEAR = Number(process.env.N ?? 15), GAP = Number(process.env.D ?? 0.2), SPREAD = Number(process.env.S ?? 1.2);
/** Names you'd rather use than the automatic ones: "auto name": "your name". */
const RENAME = JSON.parse(readFileSync("tools/region-names.json", "utf8")) as Record<string, string>;
const shows = JSON.parse(readFileSync(FROM, "utf8")) as (Show & { alt: string[]; facts: string; text?: string; page?: string; twin?: boolean; eps?: number; rated?: number; year?: number; film?: 1; on?: 1; soon?: 1; kind?: string })[];   // most famous first
const vectors = buildVectors(shows), features = [...new Set([...vectors.values()].flatMap((v) => [...v.keys()]))];
const dense = shows.map((s) => Float64Array.from(features, (f) => vectors.get(s.id)!.get(f) ?? 0));
const dot = (a: Float64Array, b: Float64Array) => { let t = 0; for (let i = 0; i < a.length; i++) t += a[i]! * b[i]!; return t; };

// Group by theme (k-means on the full vectors, not the flattened picture). Best of 8 starts.
let best = { fit: -1, of: [] as number[], centres: [] as Float64Array[] };
for (let start = 0; start < 8; start++) {
  const rnd = seeded(100 + start), centres = [dense[Math.floor(rnd() * dense.length)]!];
  while (centres.length < K) { const d = dense.map((v) => (1 - Math.max(...centres.map((c) => dot(v, c)))) ** 2); let r = rnd() * d.reduce((a, b) => a + b, 0), i = 0; while ((r -= d[i]!) > 0 && i < d.length - 1) i++; centres.push(dense[i]!); }
  let of: number[] = [], fit = 0;
  for (let round = 0; round < 40; round++) {
    fit = 0;
    const next = dense.map((v) => { let b = 0, m = -1; centres.forEach((c, k) => { const s = dot(v, c); if (s > m) { m = s; b = k; } }); fit += m; return b; });
    if (next.every((k, i) => k === of[i])) break;
    of = next;
    centres.forEach((_, k) => { const sum = new Float64Array(features.length); of.forEach((g, i) => { if (g === k) dense[i]!.forEach((x, j) => { sum[j]! += x; }); }); const len = Math.hypot(...sum) || 1; centres[k] = sum.map((x) => x / len); });
  }
  if (fit > best.fit) best = { fit, of, centres };
}
const mean = Float64Array.from(features, (_, j) => dense.reduce((a, v) => a + v[j]!, 0) / dense.length);
const spoiler = new Set(shows.flatMap((s) => s.tags.filter((t) => t.spoiler).map((t) => `tag:${t.name}`)));

console.log(`${shows.length} shows, ${features.length} themes. Laying out…`);
const xy = new UMAP({ nComponents: 2, nNeighbors: NEAR, minDist: GAP, spread: SPREAD, random: seeded(42) }).fit(dense.map((v) => [...v])) as [number, number][];
// Fit the bulk of the shows to the chart, and draw strays in gently, so they can't squash everyone else.
const at = (v: number[], q: number) => [...v].sort((a, b) => a - b)[Math.floor(q * (v.length - 1))]!;
const mid = [0, 1].map((k) => at(xy.map((p) => p[k]!), 0.5)), reach = at(xy.map((p) => Math.hypot(p[0] - mid[0]!, p[1] - mid[1]!)), 0.93);
const pos = xy.map((p) => { let x = (p[0] - mid[0]!) / reach, y = (p[1] - mid[1]!) / reach; const r = Math.hypot(x, y), soft = r > 0.86 ? 0.86 + 0.24 * (1 - Math.exp(-(r - 0.86) / 0.24)) : r; if (r > 0) { x *= soft / r; y *= soft / r; } return [+x.toFixed(3), +y.toFixed(3)] as const; });

let overlap = 0, n = 0;
for (let i = 0; i < shows.length; i += Math.ceil(shows.length / 600)) {
  const top = (score: (j: number) => number) => new Set(shows.map((_, j) => ({ j, s: j === i ? -Infinity : score(j) })).sort((a, b) => b.s - a.s).slice(0, 10).map((o) => o.j));
  const full = top((j) => dot(dense[i]!, dense[j]!)), flat = top((j) => -Math.hypot(pos[i]![0] - pos[j]![0], pos[i]![1] - pos[j]![1]));
  overlap += [...full].filter((j) => flat.has(j)).length / 10; n++;
}
const share = overlap / n, chance = 10 / shows.length;
console.log(`neighbour overlap: ${(share * 100).toFixed(1)}% (${Math.round(share / chance)} times better than chance)`);

if (share < 0.2) { console.error("Layout hides too much: under 20% overlap."); process.exit(1); }

const clusters = best.centres.map((c, id) => {
  const words = features.map((f, j) => ({ f, lift: c[j]! - mean[j]! })).filter((w) => !spoiler.has(w.f)).sort((a, b) => b.lift - a.lift).slice(0, 2).map((w) => w.f.slice(w.f.indexOf(":") + 1).toLowerCase());
  const auto = words.join(" and "), members = shows.flatMap((_, i) => (best.of[i] === id ? [i] : []));
  // Put the name where the region is densest, not at an average that may be empty sky.
  const spot = members.map((i) => ({ i, near: members.filter((j) => Math.hypot(pos[i]![0] - pos[j]![0], pos[i]![1] - pos[j]![1]) < 0.14).length })).sort((a, b) => b.near - a.near)[0]!.i;
  const label = RENAME[auto] ?? auto[0]!.toUpperCase() + auto.slice(1);
  console.log(`${String(members.length).padStart(4)}  ${auto}${RENAME[auto] ? ` → ${label}` : ""}: ${members.slice(0, 6).map((i) => shows[i]!.title).join(", ")}`);
  return { id, label, x: pos[spot]![0], y: pos[spot]![1] };
});
/** The two best-known shows each one is closest to. */
const near = shows.map((_, i) => shows.map((o, j) => ({ j, s: j === i || !o.text ? 0 : dot(dense[i]!, dense[j]!) })).sort((a, b) => b.s - a.s).slice(0, 2).map((o) => shows[o.j]!.id));
/** Series on both charts, so each page can link to the other. */
const twins = new Set((JSON.parse(readFileSync("data/manga.json", "utf8")) as { id: number; twin?: boolean }[]).filter((m) => m.twin).map((m) => m.id));
/** Where the manga carries on after the anime. Its sources are in the same file. */
type Stop = { after: string; chapter: number; about?: boolean; note?: string; sources: number[] };
const guide = JSON.parse(readFileSync("tools/read-from.json", "utf8")) as { sources: string[]; series: Record<string, { stops: Stop[]; whole?: { sources: number[]; note?: string } }> };
const reading = (id: number) => { const g = guide.series[id]; return g && { read: { stops: g.stops.map(({ after, chapter, about, note, sources }) => ({ after, chapter, ...(about && { about: 1 }), ...(note && { note }), guides: sources.length, url: guide.sources[sources[0]!]! })), ...(g.whole && { whole: { url: guide.sources[g.whole.sources[0]!]!, ...(g.whole.note && { note: g.whole.note }) } }) } }; };
/** How many of the first themes are firm. The import puts firm ones first. */
const firm = (s: Show) => { const n = s.tags.findIndex((t) => t.rank < FIRM); return n < 0 ? s.tags.length : n; };
const names = [...new Set(shows.flatMap((s) => s.tags.map((t) => t.name)))], genres = [...new Set(shows.flatMap((s) => s.genres))];
const json = JSON.stringify({ version: 2, credit: { name: "anime-offline-database", url: "https://github.com/cedya77/anime-offline-database", licence: "ODbL 1.0" },
  features: names, genres, hidden: names.flatMap((n, i) => (spoiler.has(`tag:${n}`) ? [i] : [])), clusters,
  shows: shows.map((s, i) => ({ id: s.id, title: s.title, ...(s.alt.length && { alt: s.alt }), facts: s.facts, ...(twins.has(s.id) && { twin: 1 }), ...(s.year && { year: s.year }), ...(s.eps && { eps: s.eps }), ...(s.rated && { rated: s.rated }), ...(s.film && { film: 1 }), ...(s.on && { on: 1 }), ...(s.soon && { soon: 1 }), ...(s.kind && s.kind !== "Manga" && { kind: s.kind }), ...(s.prequelId && { after: s.prequelId }), ...reading(s.id), ...(s.text ? { text: s.text, ...(s.page && { page: s.page }) } : { near: near[i] }), x: pos[i]![0], y: pos[i]![1], cluster: best.of[i], genres: s.genres.map((g) => genres.indexOf(g)), tags: s.tags.map((t) => names.indexOf(t.name)), firm: firm(s) })) });
mkdirSync("public", { recursive: true });
writeFileSync(TO, json);
console.log("file KB:", (json.length / 1024).toFixed(0));
console.log(shows.filter((s) => s.text).length, "with a description");
