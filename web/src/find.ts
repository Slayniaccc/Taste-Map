import { plain } from "./lists";
import type { MapShow } from "./map";

/** Exact names first, then a balance of how well the name matches and how popular the show is (the file's order). A sequel's name finds its series. */
export function find(shows: MapShow[], query: string, most = 7): { s: MapShow; via: string }[] {
  const q = plain(query);
  if (!q) return [];
  const rank = (t: string) => { const l = plain(t); return l === q ? 0 : l.startsWith(q) ? 1 : l.includes(` ${q}`) ? 2 : l.includes(q) ? 3 : 9; };
  return shows.flatMap((s, i) => { const own = rank(s.title), alt = (s.alt ?? []).map((t) => ({ t, r: rank(t) })).sort((a, b) => a.r - b.r)[0], r = Math.min(own, (alt?.r ?? 9) + 0.5); return r < 9 ? [{ s, r: r < 1 ? r - 9 : r + i / 800, via: own < 9 ? "" : alt!.t }] : []; })
    .sort((a, b) => a.r - b.r).slice(0, most);
}
