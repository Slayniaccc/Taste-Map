import { expect, test } from "vitest";
import { pictureFor } from "./cover";
import { readMap } from "./map";
import file from "../public/base-map.json?raw";

const map = readMap(JSON.parse(file));
const picture = (title: string) => pictureFor(map.shows.find((s) => s.title === title)!, map.hidden);

test("well-known shows get a picture a fan would expect", () =>
  expect(["One Piece", "Naruto", "Demon Slayer: Kimetsu no Yaiba", "Hunter x Hunter", "Bleach"].map(picture)).toEqual(["anchor", "sword", "mask", "glove", "sword"]));
test("a stray tag can't choose the picture", () => {
  const show = { id: -1, genres: [], tags: ["swordplay", "food"] };
  expect([pictureFor({ ...show, firm: 1 }), pictureFor({ ...show, firm: 2 })]).toEqual(["sword", "bowl"]);
});
