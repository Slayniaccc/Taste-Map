import { toShows, type BaseMap } from "./map";
import { route, type Stop } from "./route";
import { compare, readLinks, suggest, trustIn, type Filter, type LinkFile, type Person, type Pick, type Ready, type Together } from "./suggest";
import { buildVectors } from "./taste";

export type Question = { map?: BaseMap; links?: LinkFile; people: Person[]; filter: Filter; surprise: number; ends?: [from: number, to: number] };
/** `rated` is false for a list made before the ratings arrived. */
export type Answer = { recs: Pick[]; together: (Together | null)[]; route: Stop[] | null; rated: boolean };
/** Titles that one tap could add for this person, and the covers that would bring, most likely first. */
export type Taps = { next: number[]; who: number };
export type Likely = { likely: number[] };
let ready: Ready | null = null, last: Omit<Question, "map" | "links" | "ends"> | null = null, turn = 0;

self.onmessage = (e: MessageEvent<Question | Taps>) => {
  turn++;
  if ("next" in e.data) { void lookAhead(e.data, turn); return; }
  const { map, links, people, filter, surprise, ends } = e.data;
  last = { people, filter, surprise };
  if (map) { const shows = toShows(map); ready = { shows, facts: new Map(map.shows.map((s) => [s.id, s])), byId: new Map(shows.map((s) => [s.id, s])), vectors: buildVectors(shows) }; }
  if (links && ready) { ready.links = readLinks(links); ready.trust = trustIn(links); ready.until = links.until; }
  if (!ready) return;
  const r = ready, [you, ...friends] = people;
  self.postMessage({ recs: suggest(r, people, filter, surprise), together: friends.map((f) => (you ? compare(r, you, f) : null)), route: ends ? route(r, ...ends) : null, rated: !!r.links } satisfies Answer);
};

/** Goes through a few more of the list on screen, then the list that each tap would lead to. One at a time, so a real question never waits for it. */
async function lookAhead({ next, who }: Taps, mine: number) {
  const often = new Map<number, number>();
  for (const id of [null, ...next]) {
    await new Promise((go) => setTimeout(go));
    if (mine !== turn || !ready || !last) return;
    const { people, filter, surprise } = last, then = id === null ? people : people.map((p, i) => (i === who ? { ...p, picks: [...p.picks, id] } : p));
    for (const r of suggest(ready, then, filter, surprise, id === null ? 14 : 10)) often.set(r.id, (often.get(r.id) ?? 0) + 1);
  }
  self.postMessage({ likely: [...often].sort((a, b) => b[1] - a[1]).map(([id]) => id) } satisfies Likely);
}
