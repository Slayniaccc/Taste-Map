import type { Page } from "./code";
import type { Person } from "./suggest";
import { LIMIT, PAGES } from "./words";

/** Everyone on one page: you first, then the friends you've added. */
export type Party = Person[];
export const MOST_FRIENDS = 5;
export const you = (picks: number[] = [], seen: number[] = [], not: number[] = []): Person => ({ name: "You", picks, seen, not });

export const read = (key: string): unknown => { try { return JSON.parse(localStorage.getItem(key) ?? "null"); } catch { return null; } };
/** For things that only save time, so it doesn't matter if this one can't. */
export const write = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private window, or full */ } };
const numbers = (v: unknown, most: number) => (Array.isArray(v) ? [...new Set(v.filter((n): n is number => Number.isSafeInteger(n) && n > 0))].slice(0, most) : []);

/** Saved favourites, checked piece by piece, so one damaged value doesn't lose the rest. */
export function loadParty(page: Page): Party {
  const key = PAGES[page].kept, friends = read(`${key}-friends`);
  return [you(numbers(read(key), LIMIT), numbers(read(`${key}-seen`), 5000), numbers(read(`${key}-not`), 1000)), ...(Array.isArray(friends) ? friends : []).slice(0, MOST_FRIENDS).flatMap((f) => (typeof f?.name === "string" && f.name.trim() ? [{ name: f.name.trim().slice(0, 24), picks: numbers(f.picks, LIMIT), seen: numbers(f.seen, 3000), not: numbers(f.not, 1000) }] : []))];
}
export function saveParty(page: Page, [me, ...friends]: Party) {
  const key = PAGES[page].kept;
  try {
    localStorage.setItem(key, JSON.stringify(me!.picks));
    localStorage.setItem(`${key}-seen`, JSON.stringify(me!.seen));
    localStorage.setItem(`${key}-not`, JSON.stringify(me!.not ?? []));
    localStorage.setItem(`${key}-friends`, JSON.stringify(friends));
  } catch { /* private window */ }
}
/** Reads or changes a saved yes or no. Until someone changes it, it's whatever it starts as. */
export const flag = (name: string, starts: boolean, on?: boolean): boolean => { try { if (on !== undefined) localStorage.setItem(name, on ? "1" : ""); const kept = localStorage.getItem(name); return kept === null ? starts : kept === "1"; } catch { return on ?? starts; } };
