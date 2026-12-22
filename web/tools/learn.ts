// Learns "people who liked this also liked that" from real ratings. Usage: tsx tools/learn.ts ratings.csv [check]
// The file needs user_id,anime_id,rating columns with MyAnimeList IDs. Only totals across everyone are written: nothing about any one person.
import { createReadStream, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { readMap } from "../src/map";

/** Chosen on people who aren't in the final test. A lower POWER favours famous shows and a higher one favours lesser-known ones. */
export const KEEP = 80, FEWEST = 25, POWER = 0.5;
const map = readMap(JSON.parse(readFileSync("public/base-map.json", "utf8"))), ids = JSON.parse(readFileSync("public/ids.json", "utf8")) as { mal: number[][] };
export const order = map.shows.map((s) => s.id), at = new Map(order.map((id, i) => [id, i])), N = order.length;
const mal = new Map(ids.mal.flatMap(([id, ...rest]) => rest.map((n): [number, number] => [n, id!])));

export async function people(file: string, fewest = 60) {
  const out: Map<number, number>[] = []; let user = "", rows = new Map<number, number>();
  const flush = () => { if (rows.size >= fewest) out.push(rows); rows = new Map(); };
  for await (const line of createInterface({ input: createReadStream(file) })) {
    const [u, a, r] = line.split(","), score = Number(r); if (u !== user) { flush(); user = u!; }
    const id = score > 0 ? mal.get(Number(a)) : undefined; if (id !== undefined) rows.set(id, Math.max(rows.get(id) ?? 0, score));
  }
  flush(); return out;
}
/** A person's likes are the shows they scored above their own middle score. Long lists count for less, so nobody dominates. */
export function learn(group: Map<number, number>[], keep = KEEP, power = POWER) {
  const both = new Float32Array(N * N), fans = new Float32Array(N), count = new Uint32Array(N);
  for (const p of group) {
    const all = [...p.values()].sort((a, b) => a - b), middle = all[Math.floor(all.length / 2)]!, liked = [...p].filter(([, s]) => s > middle).map(([id]) => at.get(id)!), w = 1 / Math.sqrt(liked.length + 1);
    for (const a of liked) { fans[a]! += w; count[a]!++; for (const b of liked) both[a * N + b]! += w; }
  }
  const near: [number, number][][] = Array.from({ length: N }, (_, a) => {
    if (count[a]! < FEWEST) return [];
    const row: [number, number][] = []; for (let b = 0; b < N; b++) if (b !== a && count[b]! >= FEWEST && both[a * N + b]! > 0) row.push([b, both[a * N + b]! / (Math.sqrt(fans[a]!) * (fans[b]! + 3) ** power)]);
    return row.sort((x, y) => y[1] - x[1]).slice(0, keep);
  });
  return { near, count };
}
if (import.meta.filename === process.argv[1]) {
  const group = await people(process.argv[2]!, 20), { near, count } = learn(group);
  // One row per show: [id, how many fans, then pairs of neighbour ID and strength from 1 to 999, against its closest neighbour].
  const rows = near.flatMap((row, a) => (row.length ? [[order[a]!, count[a]!, ...row.flatMap(([b, w]) => [order[b]!, Math.max(1, Math.round((999 * w) / row[0]![1]))])]] : []));
  writeFileSync("public/liked.json", JSON.stringify({ version: 1, people: group.length, until: 2016, rows }));
  console.log(`${group.length.toLocaleString("en-GB")} people, ${rows.length} shows with links`);
}
