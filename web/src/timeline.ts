import type { MapShow } from "./map";

/** How the chart filled up: the first year with enough to look at, the last one that's out, and how many titles there were by the end of any year. */
export type Timeline = { first: number; last: number; by: (year: number) => number };

/** Null when most titles have no year, as on the manga page, because the sky would stay half empty. */
export function timeline(shows: Pick<MapShow, "year" | "soon">[], enough = 100): Timeline | null {
  const out = shows.filter((s) => !s.soon), years = out.flatMap((s) => s.year ?? []).sort((a, b) => a - b);
  if (years.length <= enough || years.length < out.length * 0.8) return null;
  const by = (year: number) => { let low = 0, high = years.length; while (low < high) { const mid = (low + high) >> 1; if (years[mid]! <= year) low = mid + 1; else high = mid; } return low; };
  return { first: years[enough - 1]!, last: years.at(-1)!, by };
}
