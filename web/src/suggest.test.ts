import { expect, test } from "vitest";
import file from "../public/base-map.json?raw";
import { readMap, toShows } from "./map";
import { EVERYTHING, suggest, type Person } from "./suggest";
import { buildVectors } from "./taste";

const map = readMap(JSON.parse(file)), shows = toShows(map);
const ready = { shows, facts: new Map(map.shows.map((s) => [s.id, s])), byId: new Map(shows.map((s) => [s.id, s])), vectors: buildVectors(shows) };
const id = (title: string) => map.shows.find((s) => s.title === title)!.id;

test("Boruto isn't suggested until Naruto is a favourite or seen", () => {
  const naruto = id("Naruto"), boruto = id("Boruto: Naruto Next Generations"), bleach = id("Bleach");
  // A list long enough to hold every match, so this tests what may be suggested rather than how it ranks.
  const offered = (p: Partial<Person>) => suggest(ready, [{ name: "", picks: [bleach], seen: [], ...p }], EVERYTHING, 0, shows.length).some((r) => r.id === boruto);
  expect([offered({}), offered({ seen: [naruto] }), offered({ picks: [bleach, naruto] })]).toEqual([false, true, true]);
});
