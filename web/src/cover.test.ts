import { buildSchema, parse, validate } from "graphql";
import { expect, test } from "vitest";
import { addresses, pictureFor, question } from "./cover";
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
  expect([...addresses("anime", shows, { Page: { media: [{ id: 21, ...cover(at("bx21-a.jpg")) }, { id: 20, ...cover(at("bx20-b.jpg")) }] } })]).toEqual([[20, at("bx20-b.jpg")], [21, at("bx21-a.jpg")]]));
test("a picture from anywhere else, or AniList's blank one, is never used", () =>
  expect(addresses("anime", shows, { Page: { media: [{ id: 20, ...cover("https://evil.example/20.jpg") }, { id: 21, ...cover(at("default.jpg")) }, { id: 45, ...cover(`${at("bx45.jpg")}" onload="x`) }] } }).size).toBe(0));
test("a manga's cover only counts when the name is the same", () => {
  const title = (english: string | null, romaji = "") => ({ title: { romaji, english } });
  expect([...addresses("manga", shows, { m0: { media: [{ ...title("Boruto"), ...cover(at("1.jpg")) }, { ...title(null, "NARUTO"), ...cover(at("2.jpg")) }] }, m1: { media: [{ ...title("One Punch"), synonyms: null, ...cover(at("3.jpg")) }] }, m2: { media: [null, { ...title("Kenshin"), synonyms: ["Samurai X"], ...cover(at("4.jpg")) }] } })]).toEqual([[20, at("2.jpg")], [45, at("4.jpg")]]);
});
test("an odd or empty answer leaves the drawn covers", () => { for (const data of [null, undefined, {}, { Page: null }, { Page: { media: null } }]) expect(addresses("anime", shows, data).size).toBe(0); });
test("both sets of security headers let covers load, and match", () => { const rule = (text: string) => /default-src[^"\n]+/.exec(text)![0]; expect(rule(vercel)).toBe(rule(headers)); expect(rule(vercel)).toContain("connect-src 'self' https://graphql.anilist.co; img-src 'self' blob: data: https://s4.anilist.co;"); });
