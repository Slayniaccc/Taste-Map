import { buildSchema, parse, validate } from "graphql";
import { expect, test } from "vitest";
import { addresses, pictureFor, question, readPlaces, toKeep, type Place } from "./cover";
import { readMap, type MapShow } from "./map";
import schema from "../../anilist/schema.graphql?raw";
import file from "../public/base-map.json?raw";
import headers from "../public/_headers?raw";
import vercel from "../vercel.json?raw";

const map = readMap(JSON.parse(file));
const picture = (title: string) => pictureFor(map.shows.find((s) => s.title === title)!, map.hidden);

test("well-known shows get a picture a fan would expect", () =>
  expect(["One Piece", "Naruto", "Demon Slayer: Kimetsu no Yaiba", "Hunter x Hunter", "Bleach"].map(picture)).toEqual(["anchor", "sword", "mask", "glove", "sword"]));
test("a stray tag can't choose the picture", () => {
  const show = { id: -1, genres: [], tags: ["swordplay", "food"] };
  expect([pictureFor({ ...show, firm: 1 }), pictureFor({ ...show, firm: 2 })]).toEqual(["sword", "bowl"]);
});

const at = (name: string) => `https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/${name}`, cover = (large: string) => ({ coverImage: { large } });
const shows = [{ id: 20, title: "Naruto" }, { id: 21, title: "One Piece" }, { id: 45, title: "Rurouni Kenshin", alt: ["Samurai X"] }] as MapShow[];

test("AniList's own schema accepts both questions", () => { for (const page of ["anime", "manga"] as const) expect(validate(buildSchema(schema), parse(question(page, shows).query))).toEqual([]); });
test("each anime gets its own cover, whatever order they come back in", () =>
  expect([...addresses("anime", shows, { Page: { media: [{ id: 21, ...cover(at("bx21-a.jpg")) }, { id: 20, ...cover(at("bx20-b.jpg")) }] } })]).toEqual([[20, at("bx20-b.jpg")], [21, at("bx21-a.jpg")], [45, ""]]));
test("a picture from anywhere else, or AniList's blank one, is never used", () =>
  expect([...addresses("anime", shows, { Page: { media: [{ id: 20, ...cover("https://evil.example/20.jpg") }, { id: 21, ...cover(at("default.jpg")) }, { id: 45, ...cover(`${at("bx45.jpg")}" onload="x`) }] } }).values()]).toEqual(["", "", ""]));
test("a manga's cover only counts when the name is the same", () => {
  const title = (english: string | null, romaji = "") => ({ title: { romaji, english } });
  expect([...addresses("manga", shows, { m0: { media: [{ ...title("Boruto"), ...cover(at("1.jpg")) }, { ...title(null, "NARUTO"), ...cover(at("2.jpg")) }] }, m1: { media: [{ ...title("One Punch"), synonyms: null, ...cover(at("3.jpg")) }] }, m2: { media: [null, { ...title("Kenshin"), synonyms: ["Samurai X"], ...cover(at("4.jpg")) }] } })]).toEqual([[20, at("2.jpg")], [21, ""], [45, at("4.jpg")]]);
});
test("an odd or empty answer isn't taken to mean there's no cover", () => { for (const data of [null, undefined, {}, { Page: null }, { Page: { media: null } }]) expect(addresses("anime", shows, data).size).toBe(0); });
test("addresses are kept for a month, and 'no cover' for a week", () => {
  const kept = [["anime20", at("a.jpg"), 71], ["anime21", at("b.jpg"), 70], ["anime45", "", 94], ["manga45", "", 93]];
  expect([...readPlaces(kept, 100)]).toEqual([["anime20", { at: at("a.jpg"), day: 71 }], ["anime45", { at: "", day: 94 }]]);
});
test("a damaged or unsafe address is dropped, and the rest still count", () => {
  for (const bad of [null, "x", 5, {}, [null], [["anime20"]], [["anime20", "https://evil.example/20.jpg", 99]], [["anime20", at("default.jpg"), 99]], [["anime20", at("a.jpg"), "soon"]], [["anime20", at("a.jpg"), 101]], [[20, at("a.jpg"), 99]]]) expect(readPlaces(bad, 100).size).toBe(0);
  expect([...readPlaces([["anime20", "javascript:x", 99], ["anime21", at("b.jpg"), 99]], 100).keys()]).toEqual(["anime21"]);
});
test("only the newest 400 are kept, and nothing that AniList never answered", () => {
  const places = new Map<string, Place>([...Array.from({ length: 450 }, (_, i): [string, Place] => [`anime${i}`, { at: at(`${i}.jpg`), day: 99 }]), ["anime999", { at: "", day: 0 }]]), rows = toKeep(places);
  expect([rows.length, rows[0]![0], rows.at(-1)![0]]).toEqual([400, "anime50", "anime449"]);
  expect([...readPlaces(JSON.parse(JSON.stringify(rows)), 100)]).toEqual([...places].slice(50, 450));
});
test("both sets of security headers let covers load, and match", () => { const rule = (text: string) => /default-src[^"\n]+/.exec(text)![0]; expect(rule(vercel)).toBe(rule(headers)); expect(rule(vercel)).toContain("connect-src 'self' https://graphql.anilist.co; img-src 'self' blob: data: https://s4.anilist.co;"); });
