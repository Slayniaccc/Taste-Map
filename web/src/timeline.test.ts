import { expect, test } from "vitest";
import { timeline } from "./timeline";

const shows = Array.from({ length: 200 }, (_, i) => ({ year: 1950 + Math.floor(i / 4) }));       // four a year from 1950 to 1999

test("it starts once there's enough to look at, and counts what was out by any year", () => { const t = timeline(shows, 20)!; expect([t.first, t.last]).toEqual([1954, 1999]); expect([t.by(1949), t.by(1950), t.by(1954), t.by(1999), t.by(2050)]).toEqual([0, 4, 20, 200, 200]); });
test("shows that aren't out yet don't stretch it into the future", () => expect(timeline([...shows, { year: 2030, soon: 1 as const }], 20)!.last).toBe(1999));
test("there's nothing to play when most titles have no year", () => { expect(timeline([...shows, ...Array.from({ length: 200 }, () => ({}))], 20)).toBeNull(); expect(timeline(shows.slice(0, 20), 20)).toBeNull(); });
