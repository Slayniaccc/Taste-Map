import { expect, test } from "vitest";
import { EVERYTHING, readLinks, suggest, type LinkFile, type Person, type Ready } from "./suggest";
import { buildVectors, type Show } from "./taste";

/** Of the first 24 shows, even ones are cooking stories and odd ones are war stories. Show 1 has a bit of both, and its fans liked the lot. The rest keep those two themes rare enough to count as reasons. */
const themes = (i: number) => (i === 0 ? ["war", "cooking", "found family"] : i < 24 ? [i % 2 ? "cooking" : "war", i % 2 ? "restaurants" : "soldiers", `t${i % 6}`] : [`other ${i}`]);
const shows: Show[] = Array.from({ length: 80 }, (_, i) => ({ id: i + 1, title: `Show ${i + 1}`, genres: [], prequelId: null, tags: themes(i).map((name) => ({ name, rank: 80, spoiler: false })) }));
const base = { shows, facts: new Map(shows.map((s) => [s.id, { cluster: s.id % 3 }])), byId: new Map(shows.map((s) => [s.id, s])), vectors: buildVectors(shows) } as Ready;
const file: LinkFile = { version: 1, people: 9, until: 2025, rows: [[1, 50, ...shows.slice(1, 24).flatMap((s) => [s.id, 500])]] }, rated: Ready = { ...base, links: readLinks(file), trust: 0.9, until: 2025 };
const me = (not: number[] = []): Person => ({ name: "You", picks: [1], seen: [], not }), cooking = (r: { id: number }[]) => r.filter((x) => x.id % 2 === 0).length;

for (const [name, ready] of [["ratings", rated], ["themes alone", base]] as const) {
  test(`with ${name}, a show you turned down never comes back`, () => { const first = suggest(ready, [me()])[0]!.id; expect(suggest(ready, [me([first])], EVERYTHING, 0, 40).map((r) => r.id)).not.toContain(first); });
  test(`with ${name}, shows closer to it than to your favourites give way to others`, () => { const before = cooking(suggest(ready, [me()])), after = cooking(suggest(ready, [me([2, 4])])); expect(before).toBeGreaterThan(2); expect(after).toBeLessThan(before); });
}
test("it changes nothing for someone who hasn't used it", () => expect(suggest(rated, [me()])).toEqual(suggest(rated, [{ name: "You", picks: [1], seen: [] }])));
test("in a group, what one person turned down isn't suggested to anyone", () => { const first = suggest(rated, [me(), { name: "Sam", picks: [3], seen: [] }])[0]!.id; expect(suggest(rated, [me(), { name: "Sam", picks: [3], seen: [], not: [first] }], EVERYTHING, 0, 40).map((r) => r.id)).not.toContain(first); });
