import { NEWSPRINT, NIGHT } from "./galaxy";
import type { Page } from "./code";

export const LIMIT = 10;
/** A copy with no server behind it: there are no share links or AniList lists, and the only other site it contacts is AniList, for covers. */
export const SOLO = import.meta.env.VITE_SOLO === "1";
export const list = new Intl.ListFormat("en-GB", { type: "conjunction" });

/** What differs between the two pages. Colours are in style.css (data-page) and the chart's own look is in galaxy.ts. Starters are one or two from each part of the chart. */
export const PAGES = {
  anime: { file: "base-map.json", look: NIGHT, tab: "Anime", title: "Taste Map", what: "show", placeholder: "Show title", start: "Start your constellation", yours: "Your constellation", theirs: "constellation", next: "Watch next", seen: "I've seen it", unseen: "Not seen it after all", pastSeen: "Already seen it", notMine: "Not for me", party: "Watch together", other: "manga", cross: "See the manga", kept: "taste-map-picks",
    starters: ["Attack on Titan", "Haikyuu!!", "Frieren: Beyond Journey's End", "Spy x Family", "One Piece", "Death Note", "Kaguya-Sama: Love Is War", "Steins;Gate", "Sailor Moon", "Jujutsu Kaisen", "Laid-Back Camp", "Spirited Away"] },
  manga: { file: "manga-map.json", look: NEWSPRINT, tab: "Manga", title: "Taste Map: manga", what: "manga", placeholder: "Manga title", start: "Start your line-up", yours: "Your line-up", theirs: "line-up", next: "Read next", seen: "I've read it", unseen: "Not read it after all", pastSeen: "Already read it", notMine: "Not for me", party: "Read together", other: "anime", cross: "See the anime", kept: "taste-map-manga",
    starters: ["Berserk", "One Piece", "Vagabond", "Chainsaw Man", "Nana", "Solo Leveling", "Slam Dunk", "Fruits Basket", "Goodnight Punpun", "Witch Hat Atelier", "Yotsuba&!", "Uzumaki"] },
} as const satisfies Record<Page, unknown>;
export type Words = (typeof PAGES)[Page];
