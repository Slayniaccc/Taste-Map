import { expect, test } from "vitest";
import { fromCode, toCode } from "./code";
import { fetchAniList, ListError, match, readMal, readTitles, type Ids } from "./lists";
import { compare, EVERYTHING, passes, suggest, type Person, type Ready } from "./suggest";
import { buildVectors, FIRM, shareFirmTheme, sharedThemes, similarity, STRAY, type Show } from "./taste";

const all = { has: () => true };
test("a friend's code comes back the same, whatever the name", () => {
  const p: Person = { name: "Zoë 🎴", picks: [5, 113415, 1_999_999_999], seen: Array.from({ length: 900 }, (_, i) => 1 + i * 151) };
  const code = toCode("manga", p); expect(code).toMatch(/^TM1\.m\.[\w-]+\.[\w-]+\.[\w-]+$/); expect(fromCode(`  ${code}\n`, all)).toEqual({ page: "manga", person: p });
  expect(fromCode(toCode("anime", { name: "Jo", picks: [7, 3], seen: [] }), new Set([3]))).toEqual({ page: "anime", person: { name: "Jo", picks: [3], seen: [] } });
});
test.each(["", "hello", "TM1.a.Sm8", "TM1.x.Sm8.Aw.", "TM1.a.Sm8.!!!.", "TM1.a.Sm8.gICAgICAgICAgAE.", "TM1.a.Sm8.gA.", `TM1.a.Sm8.${"AQ".repeat(9000)}.`])("a damaged code is refused or holds nothing: %s", (c) => { const r = fromCode(c, all); expect(r === null || r.person.picks.length === 0).toBe(true); });

const XML = `<?xml version="1.0"?><myanimelist><myinfo><user_name>x</user_name></myinfo>
<anime><series_animedb_id>21</series_animedb_id><series_title><![CDATA[One Piece]]></series_title><my_score>9</my_score><my_status>Watching</my_status></anime>
<anime><series_animedb_id>999</series_animedb_id><series_title><![CDATA[Sky Relay Season 2]]></series_title><my_score>10</my_score><my_status>Completed</my_status></anime>
<anime><series_animedb_id>998</series_animedb_id><series_title>Tom &amp; Co</series_title><my_score>0</my_score><my_status>Dropped</my_status></anime>
<anime><series_animedb_id>5</series_animedb_id><series_title><![CDATA[Later]]></series_title><my_score>0</my_score><my_status>Plan to Watch</my_status></anime></myanimelist>`;
const shows = [{ id: 1, title: "Sky Relay", alt: ["Sora Relay"] }, { id: 21, title: "One Piece" }, { id: 7, title: "Tom & Co" }], ids: Ids = { version: 1, anilist: [[21], [1, 50, 51]], mal: [[21, 21], [1, 60]] };
test("a MyAnimeList file is matched by number, then by name, without its season", () => expect(match(readMal(XML, "anime"), shows, ids)).toEqual({ ids: [21, 1, 7], best: [1, 21, 7], missed: [] }));
test("the wrong kind of file says what to do", () => { expect(() => readMal(XML, "manga")).toThrow(/list of anime/); expect(() => readMal("<html>", "anime")).toThrow(ListError); });
test("pasted titles keep their scores, and unknown ones are reported", () => { const e = readTitles("1. Sora Relay 8/10\n\n- One Piece\nNope, Never"); expect(e.map((x) => x.score)).toEqual([80, 0, 0]); expect(match(e, shows, null)).toEqual({ ids: [1, 21], best: [1, 21], missed: ["Nope, Never"] }); });
test("short names find the full title", () => expect(match(readTitles("Frieren\nOne Piece"), [...shows, { id: 9, title: "Frieren: Beyond Journey's End" }], null).ids).toEqual([9, 21]));
const reply = (body: unknown, status = 200, headers = {}) => (async () => new Response(JSON.stringify(body), { status, headers })) as typeof fetch;
test("AniList: seasons fold together and plans don't count", async () => {
  const row = (mediaId: number, status: string, score: number) => ({ mediaId, status, score, media: { title: { romaji: null, english: "?" } } });
  const e = await fetchAniList("me", "anime", reply({ data: { MediaListCollection: { lists: [{ entries: [row(50, "COMPLETED", 70), row(51, "CURRENT", 95)] }, { entries: [row(21, "PLANNING", 0)] }] } } }));
  expect(match(e, shows, ids)).toEqual({ ids: [1], best: [1], missed: [] });
});
test("AniList: each failure has its own message", async () => { await expect(fetchAniList("x", "anime", reply({}, 404))).rejects.toThrow(/username/); await expect(fetchAniList("x", "anime", reply({}, 429, { "Retry-After": "12" }))).rejects.toThrow(/12 seconds/); await expect(fetchAniList("x", "anime", reply({ data: null }))).rejects.toThrow(/couldn't answer/); await expect(fetchAniList("x", "anime", (async () => { throw new TypeError(); }) as typeof fetch)).rejects.toThrow(/reach AniList/); });

// ---- suggestions for groups: sport on one side, magic on the other, and a few that are both
const tag = (name: string) => ({ name, rank: 80, spoiler: false }), make = (id: number, ...tags: string[]): Show => ({ id, title: `T${id}`, genres: [], prequelId: null, tags: tags.map(tag) });
const list = [make(1, "sport", "school"), make(2, "sport", "rivalry"), make(3, "magic", "school"), make(4, "magic", "quest"), make(5, "sport", "magic", "school"), make(6, "sport", "team"), make(7, "magic", "witch"), make(8, "sport", "magic", "quest"), make(9, "cooking", "school"),
  ...Array.from({ length: 20 }, (_, i) => make(100 + i, `other${i}`))];   // so no theme is on more than a fifth of titles
const ready: Ready = { shows: list, facts: new Map(list.map((s) => [s.id, { cluster: s.id % 3, eps: s.id * 5, year: 2000 + s.id * 3, ...(s.id === 5 && { on: 1 as const }) }])), byId: new Map(list.map((s) => [s.id, s])), vectors: buildVectors(list) };
const sam: Person = { name: "Sam", picks: [1, 2], seen: [] }, jo: Person = { name: "Jo", picks: [4], seen: [] };
test("a group gets what suits everyone first", () => { const r = suggest(ready, [sam, jo]); expect([5, 8]).toContain(r[0]!.id); expect(r[0]!.because.map((b) => b.who)).toEqual([0, 1]); });
test("nobody is offered something anyone has seen", () => expect(suggest(ready, [sam, { ...jo, seen: [5, 8] }]).map((r) => r.id)).not.toEqual(expect.arrayContaining([5])));
test("someone with no favourites yet doesn't block the rest, but what they've seen still counts", () => { const r = suggest(ready, [sam, { name: "Al", picks: [], seen: [6] }]).map((x) => x.id); expect(r.length).toBeGreaterThan(0); expect(r).not.toContain(6); });
test("turning up the surprise moves away from the closest match", () => { const close = suggest(ready, [sam], EVERYTHING, 0), far = suggest(ready, [sam], EVERYTHING, 1); expect(far[0]!.id).not.toBe(close[0]!.id); expect(far.every((r) => r.because.length > 0)).toBe(true); });
test("a firm theme beats a stray one", () => {
  const as = (id: number, ...tags: [string, number][]): Show => ({ ...make(id), tags: tags.map(([name, rank]) => ({ name, rank, spoiler: false })) });
  const fan = as(1, ["pirates", FIRM], ["food", STRAY]), pirates = as(2, ["pirates", FIRM]), cooks = as(3, ["food", FIRM]), both = as(4, ["food", FIRM], ["pirates", FIRM]);
  const v = buildVectors([fan, pirates, cooks, both, ...list.filter((s) => s.id >= 100)]);
  expect(similarity(v.get(1)!, v.get(2)!)).toBeGreaterThan(similarity(v.get(1)!, v.get(3)!));
  expect(sharedThemes(fan, both, v)).toEqual(["pirates", "food"]);
  expect([shareFirmTheme(fan, pirates, v), shareFirmTheme(fan, cooks, v)]).toEqual([true, false]);
});
test("filters", () => { const f = { cluster: 0, eps: 12, year: 2015 }; expect(passes(f, { ...EVERYTHING, length: "short", since: 2010 })).toBe(true); expect(passes({ ...f, eps: 24 }, { ...EVERYTHING, length: "short" })).toBe(false); expect(passes({ ...f, on: 1 }, { ...EVERYTHING, finished: true })).toBe(false); expect(passes({ cluster: 0 }, { ...EVERYTHING, since: 2010 })).toBe(false); expect(passes({ cluster: 0, kind: "Manhwa" }, { ...EVERYTHING, kind: "webtoon" })).toBe(true); expect(passes({ cluster: 0, twin: 1 }, { ...EVERYTHING, noAnime: true })).toBe(false); });
test("comparing: the same taste is 100%, and a tip is something you haven't seen", () => { expect(compare(ready, sam, { ...sam })?.alike).toBeCloseTo(1); const c = compare(ready, sam, { name: "Jo", picks: [1, 6, 7], seen: [] })!; expect(c.both).toEqual([1]); expect(c.borrow).toBe(6); expect(compare(ready, sam, { name: "n", picks: [], seen: [] })).toBeNull(); });
