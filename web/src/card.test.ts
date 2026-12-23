import { expect, test } from "vitest";
import { frame, inCommon, rarest, spotFor, wrap } from "./card";
import type { MapShow } from "./map";

/** The first four themes are firm, and any after that are stray. */
const show = (id: number, tags: string[], genres: string[] = []) => ({ id, title: `Show ${id}`, tags, firm: 4, genres, text: "", written: true, x: 0, y: 0, cluster: 0 }) as MapShow;
const measure = (t: string) => t.length * 10;

test("what favourites share comes first, and a stray theme doesn't beat a firm one by being rarer", () => {
  const shows = [show(1, ["sport", "teams", "a", "b", "gore"]), show(2, ["sport", "c", "d", "e", "gore"]), show(3, ["idols"]), ...Array.from({ length: 20 }, (_, i) => show(10 + i, [i < 4 ? "sport" : "x"]))];
  expect(inCommon(shows.slice(0, 2), shows, [])).toEqual(["sport", "gore"]);
  expect(inCommon(shows.slice(0, 2), shows, ["gore"])).toEqual(["sport"]);
  expect(inCommon([show(1, ["team sports"], ["Sports"]), show(2, ["team sports"], ["Sports"])], shows, [])).toHaveLength(1);
  expect(inCommon([shows[0]!, shows[2]!], shows, [], 2)).toHaveLength(2);          // nothing shared, so it says what's there
});
test("the rarest pick is the one the fewest people liked, and unrated shows don't count", () => { const liked = new Map([[1, 500], [2, 50], [3, 900]]), fans = { people: 1000, of: (id: number) => liked.get(id) }; expect(rarest([1, 2, 3, 4], fans)).toEqual({ id: 2, oneIn: 20 }); expect(rarest([4, 5], fans)).toBeNull(); expect(rarest([2], fans)).toBeNull(); });
test("favourites are centred with room round them, and two close ones don't fill the sky", () => {
  const far = [{ x: -1, y: -0.5 }, { x: 1, y: 0.5 }], at = frame(far, 1000, 800); for (const p of far.map(at)) { expect(p.x).toBeGreaterThanOrEqual(160); expect(p.x).toBeLessThanOrEqual(840); } expect(at({ x: 0, y: 0 })).toEqual({ x: 500, y: 400 });
  const near = [{ x: 0, y: 0 }, { x: 0.01, y: 0 }], close = frame(near, 1000, 800); expect(close(near[1]!).x - close(near[0]!).x).toBeLessThan(20); expect(frame([], 1000, 800)({ x: 0, y: 0 })).toEqual({ x: 500, y: 400 });
});
test("a name moves aside for others, stays on the picture, and is left out if nothing fits", () => { const p = { x: 200, y: 200 }, first = spotFor(p, 60, 20, [], 1000, 800)!; expect(first.x).toBeGreaterThan(p.x); expect(spotFor(p, 60, 20, [first], 1000, 800)!.x).toBeLessThan(p.x); expect(spotFor({ x: 950, y: 200 }, 60, 20, [], 1000, 800)!.x).toBeLessThan(950); expect(spotFor(p, 600, 20, [], 1000, 800)).toBeNull(); });
test("long text wraps, then ends in an ellipsis", () => { expect(wrap("one two three four", 80, 2, measure)).toEqual(["one two", "three…"]); expect(wrap("short", 80, 2, measure)).toEqual(["short"]); expect(wrap("one two three", 80, 3, measure)).toEqual(["one two", "three"]); });
