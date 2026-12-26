import { toShows, type BaseMap } from "./map";
import { route, type Stop } from "./route";
import { compare, readLinks, suggest, trustIn, type Filter, type LinkFile, type Person, type Pick, type Ready, type Together } from "./suggest";
import { buildVectors } from "./taste";

export type Question = { map?: BaseMap; links?: LinkFile; people: Person[]; filter: Filter; surprise: number; ends?: [from: number, to: number] };
/** `rated` is false for a list made before the ratings arrived. */
export type Answer = { recs: Pick[]; together: (Together | null)[]; route: Stop[] | null; rated: boolean };
let ready: Ready | null = null;

self.onmessage = (e: MessageEvent<Question>) => {
  const { map, links, people, filter, surprise, ends } = e.data;
  if (map) { const shows = toShows(map); ready = { shows, facts: new Map(map.shows.map((s) => [s.id, s])), byId: new Map(shows.map((s) => [s.id, s])), vectors: buildVectors(shows) }; }
  if (links && ready) { ready.links = readLinks(links); ready.trust = trustIn(links); ready.until = links.until; }
  if (!ready) return;
  const r = ready, [you, ...friends] = people;
  self.postMessage({ recs: suggest(r, people, filter, surprise), together: friends.map((f) => (you ? compare(r, you, f) : null)), route: ends ? route(r, ...ends) : null, rated: !!r.links } satisfies Answer);
};
