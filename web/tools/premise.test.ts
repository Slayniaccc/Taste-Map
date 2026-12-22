import { expect, test } from "vitest";
import { isAnime, premise } from "./premise";
const page = (heading: string, body: string) => `Star Harbour (星の港, Hoshi no Minato) is a Japanese anime series.\n\n\n== ${heading} ==\n${body}\n\n\n== Characters ==\nMina\nThe captain dies in the end.`;
test("takes the first two sentences of the plot", () => expect(premise(page("Plot", "Mina (ミナ) repairs boats in a town above the clouds. One night a ship with no crew docks. Later, the captain is revealed as her father.")))
  .toBe("Mina repairs boats in a town above the clouds. One night a ship with no crew docks."));
test("finds other headings, never other sections", () => { expect(premise(page("Synopsis", "A quiet girl repairs boats in a town above the clouds."))).toMatch(/^A quiet girl/); expect(premise("Star Harbour is an anime.\n\n== Reception ==\nCritics liked it very much indeed, all of them.")).toBeNull(); });
test("skips text that is too long or too short", () => { expect(premise(page("Plot", "Boats."))).toBeNull(); expect(premise(page("Plot", `${"word ".repeat(90)}.`))).toBeNull(); });
test("spots the wrong page", () => { expect(isAnime("Monster is a creature in folklore.")).toBe(false); expect(isAnime("Monster is a Japanese manga series.")).toBe(true); });
