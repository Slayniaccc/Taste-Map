import type { Ready } from "./suggest";
import { firmThemes, sharedThemes, type Vector } from "./taste";

/** One stop on a route, and how it follows from the one before: that show's fans like this too, or the two share themes. */
export type Stop = { id: number; fans?: true; themes: string[] };

/**
 * Every stop costs a little, so a route is no longer than it needs to be. Lesser-known stops cost more, because they help nobody find their way.
 * That matters most when there are only themes to go on, since plenty of unknown titles share them.
 */
const STOP = 0.06, OBSCURE = { fans: 0.0001, themes: 0.0006 }, ALIKE = 12;

/** Hands back the cheapest thing in it first (a binary heap). */
class Cheapest {
  private rows: [cost: number, id: number][] = [];
  add(cost: number, id: number) {
    const rows = this.rows; let i = rows.push([cost, id]) - 1;
    for (let up = (i - 1) >> 1; i > 0 && rows[up]![0] > rows[i]![0]; i = up, up = (i - 1) >> 1) [rows[up], rows[i]] = [rows[i]!, rows[up]!];
  }
  take(): [cost: number, id: number] | undefined {
    const rows = this.rows, first = rows[0], last = rows.pop();
    if (first && rows.length) {
      rows[0] = last!;
      for (let i = 0; ;) { const l = 2 * i + 1, r = l + 1, low = r < rows.length && rows[r]![0] < rows[l]![0] ? r : l; if (low >= rows.length || rows[low]![0] >= rows[i]![0]) break; [rows[low], rows[i]] = [rows[i]!, rows[low]!]; i = low; }
    }
    return first;
  }
}

/** Which shows have each theme, so finding the ones most like a show doesn't mean comparing it with all of them. Made once for each chart. */
const indexes = new WeakMap<Map<number, Vector>, { order: number[]; sums: Float32Array; has: Map<string, [place: number, weight: number][]> }>();
function mostAlike(id: number, vectors: Map<number, Vector>, fits: (id: number) => boolean): [id: number, alike: number][] {
  let index = indexes.get(vectors);
  if (!index) {
    index = { order: [...vectors.keys()], sums: new Float32Array(vectors.size), has: new Map() };
    for (const [place, show] of index.order.entries()) for (const [f, w] of vectors.get(show)!) { const list = index.has.get(f); if (list) list.push([place, w]); else index.has.set(f, [[place, w]]); }
    indexes.set(vectors, index);
  }
  const { order, sums, has } = index, best: [number, number][] = [];
  sums.fill(0);
  for (const [f, w] of vectors.get(id) ?? []) for (const [place, x] of has.get(f)!) sums[place]! += w * x;
  for (let place = 0; place < sums.length; place++) {
    const alike = sums[place]!, other = order[place]!;
    if (alike === 0 || other === id || (best.length === ALIKE && alike <= best[ALIKE - 1]![1]) || !fits(other)) continue;
    best.push([other, alike]); best.sort((a, b) => b[1] - a[1]); if (best.length > ALIKE) best.pop();
  }
  return best;
}

/**
 * The easiest way from one show to another: Dijkstra's shortest path, where a strong link is a short step.
 * Links are what fans of each show also liked. A show the ratings don't know joins on at the rated ones most like it, and manga has no ratings, so it goes by theme all the way.
 */
export function route({ shows, facts, byId, vectors, links }: Ready, from: number, to: number): Stop[] | null {
  if (!byId.has(from) || !byId.has(to)) return null;
  const place = new Map(shows.map((s, i) => [s.id, i])), rated = (id: number) => (links?.get(id)?.also.length ?? 0) > 0, dim = links ? OBSCURE.fans : OBSCURE.themes;
  const alike = (id: number) => mostAlike(id, vectors, (n) => !links || rated(n)), into = new Map(rated(to) ? [] : alike(to));      // no fans lead to an unrated show, so arrive from the ones most like it
  const next = (id: number): { id: number; strength: number; fans: boolean }[] => {
    const also = rated(id) ? links!.get(id)!.also : [], best = Math.max(...also.map(([, w]) => w));
    const ways = also.length ? also.map(([n, w]) => ({ id: n, strength: w / best, fans: true })) : alike(id).map(([n, w]) => ({ id: n, strength: w, fans: false }));
    return into.has(id) ? [...ways, { id: to, strength: into.get(id)!, fans: false }] : ways;
  };
  const cost = new Map([[from, 0]]), via = new Map<number, { id: number; fans: boolean }>(), queue = new Cheapest(), done = new Set<number>();
  queue.add(0, from);
  for (let at = queue.take(); at; at = queue.take()) {
    const [sofar, id] = at;
    if (id === to) break;
    if (done.has(id)) continue;
    done.add(id);
    for (const n of next(id)) {
      if (done.has(n.id) || !place.has(n.id) || (facts.get(n.id)?.soon && n.id !== to)) continue;
      const total = sofar + STOP + dim * place.get(n.id)! - Math.log(Math.max(0.001, Math.min(1, n.strength)));
      if (total < (cost.get(n.id) ?? Infinity)) { cost.set(n.id, total); via.set(n.id, { id, fans: n.fans }); queue.add(total, n.id); }
    }
  }
  if (!cost.has(to)) return null;
  // Fans are reason enough for a step, so a stray theme isn't named beside them. A step with nothing else to go on names the best it has.
  const why = (a: number, b: number, fans: boolean) => { const firm = firmThemes(byId.get(a)!, byId.get(b)!, vectors, 2); return fans || firm.length ? firm : sharedThemes(byId.get(a)!, byId.get(b)!, vectors, 2); };
  const stops: Stop[] = [];
  for (let id = to; ;) { const last = via.get(id); stops.unshift({ id, themes: last ? why(last.id, id, last.fans) : [], ...(last?.fans ? { fans: true as const } : {}) }); if (!last) return stops; id = last.id; }
}
