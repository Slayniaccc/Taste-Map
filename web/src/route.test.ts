import { expect, test } from "vitest";
import { route } from "./route";
import type { Links, Ready } from "./suggest";
import { buildVectors, STRAY, type Show } from "./taste";

const show = (id: number, ...tags: string[]): Show => ({ id, title: `Show ${id}`, genres: [], prequelId: null, tags: tags.map((name) => ({ name, rank: 80, spoiler: false })) });
/** 1 to 6 have been rated. 7 and 8 are too new, and 9 has nothing in common with anything. */
const shows = [show(1, "sport", "school"), show(2, "sport", "war"), show(3, "war", "magic"), show(4, "magic", "ghosts"), show(5, "ghosts", "war"), show(6, "idols"), show(7, "sport", "school", "idols"), show(8, "ghosts", "magic", "war"), show(9, "trains")];
const links: Links = new Map([[1, { fans: 9, also: [[2, 1], [4, 0.05]] }], [2, { fans: 9, also: [[3, 1], [1, 0.9]] }], [3, { fans: 9, also: [[4, 1], [2, 0.8]] }], [4, { fans: 9, also: [[3, 1], [5, 0.9]] }], [5, { fans: 9, also: [[4, 1]] }], [6, { fans: 9, also: [[1, 1]] }]]);
const base = { shows, facts: new Map(shows.map((s) => [s.id, { cluster: 0 }])), byId: new Map(shows.map((s) => [s.id, s])), vectors: buildVectors(shows) } as Ready, ready: Ready = { ...base, links };
const ids = (r: ReturnType<typeof route>) => r?.map((s) => s.id);

test("strong links beat one weak jump, and a strong link needs no detour", () => { expect(ids(route(ready, 1, 4))).toEqual([1, 2, 3, 4]); expect(ids(route(ready, 1, 2))).toEqual([1, 2]); });
test("each stop says how it follows from the last", () => { const r = route(ready, 1, 3)!; expect(r[0]).toEqual({ id: 1, themes: [] }); expect(r[1]).toEqual({ id: 2, fans: true, themes: ["sport"] }); expect(r[2]).toEqual({ id: 3, fans: true, themes: ["war"] }); });
test("shows the ratings don't know join on by theme, at either end", () => { const from = route(ready, 7, 3)!, to = route(ready, 1, 8)!; expect(ids(from)![0]).toBe(7); expect(from[1]!.fans).toBeUndefined(); expect(from.at(-1)!.id).toBe(3); expect(to.at(-1)).toMatchObject({ id: 8 }); expect(to.at(-1)!.fans).toBeUndefined(); expect(to[1]!.fans).toBe(true); });
test("with no ratings at all it goes by theme alone", () => { const r = route(base, 1, 4)!; expect(r[0]!.id).toBe(1); expect(r.at(-1)!.id).toBe(4); expect(r.some((s) => s.fans)).toBe(false); });
test("a stray theme isn't named beside fans, only when a step has no other reason", () => { const list = shows.map((s) => (s.id === 2 ? { ...s, tags: s.tags.map((t) => ({ ...t, rank: STRAY })) } : s)), stray = { shows: list, byId: new Map(list.map((s) => [s.id, s])), vectors: buildVectors(list) }; expect(route({ ...ready, ...stray }, 1, 2)![1]).toEqual({ id: 2, fans: true, themes: [] }); expect(route({ ...base, ...stray }, 1, 2)![1]).toEqual({ id: 2, themes: ["sport"] }); });
test("no way there, or nowhere to go", () => { expect(route(ready, 1, 9)).toBeNull(); expect(route(ready, 1, 99)).toBeNull(); expect(ids(route(ready, 2, 2))).toEqual([2]); });
test("a show that isn't out yet is never a stop on the way", () => { const facts = new Map([...base.facts].map(([id, f]) => [id, id === 3 ? { ...f, soon: 1 as const } : f])); expect(ids(route({ ...ready, facts }, 1, 4))).toEqual([1, 4]); });
