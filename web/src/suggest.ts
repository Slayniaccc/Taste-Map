import { shareFirmTheme, sharedThemes, similarity, similarToPicks, type Show, type Vector } from "./taste";

/** One person's ten favourites, everything else they've already seen or read, and what they've said isn't for them. */
export type Person = { name: string; picks: number[]; seen: number[]; not?: number[] };
export type Filter = { length: "any" | "film" | "short" | "mid"; finished: boolean; since: number; kind: "any" | "manga" | "webtoon"; noAnime: boolean };
export const EVERYTHING: Filter = { length: "any", finished: false, since: 0, kind: "any", noAnime: false };
export type Pick = { id: number; score: number; because: { who: number; id: number; themes: string[]; fans?: true }[] };
export type Together = { alike: number; both: number[]; borrow: number | null };
export type Facts = { eps?: number; rated?: number; year?: number; film?: 1; on?: 1; soon?: 1; kind?: string; twin?: 1; cluster: number };

/** Unknown facts never pass a filter that needs them, and nothing passes before it comes out. */
export function passes(s: Facts, f: Filter): boolean {
  if (s.soon) return false;
  if (f.length === "film" && !s.film) return false;
  if ((f.length === "short" || f.length === "mid") && (s.film || !s.eps || s.eps > (f.length === "short" ? 13 : 26))) return false;
  if (f.finished && s.on) return false;
  if (f.since && !(s.year && s.year >= f.since)) return false;
  if (f.kind === "manga" && s.kind) return false;
  if (f.kind === "webtoon" && !s.kind) return false;
  return !(f.noAnime && s.twin);
}

/** Set by tools/evaluate.ts on real people's ratings: how much an audience's rating counts, and how much being well known does. */
export const WEIGHTS = { liked: 0.6, known: 0.4 };
export type Ready = { shows: Show[]; facts: Map<number, Facts>; byId: Map<number, Show>; vectors: Map<number, Vector>; links?: Links; trust?: number; until?: number };
/** From tools/learn.ts: for each show, how many fans it had in the ratings and what those fans also liked. */
export type Links = Map<number, { fans: number; also: [number, number][] }>;
export type LinkFile = { version: 1; people: number; until: number; who?: string; from?: { name: string; url: string; licence: string; licenceUrl: string }; rows: number[][] };
export const readLinks = (f: LinkFile): Links => new Map(f.rows.map(([id, fans, ...rest]) => [id!, { fans: fans!, also: evenly(Array.from({ length: rest.length / 2 }, (_, i): [number, number] => [rest[2 * i]!, rest[2 * i + 1]!])) }]));
/** Each favourite's links add up to 1, so a hugely popular favourite doesn't drown out the others. */
export const evenly = (also: [number, number][]) => { const all = also.reduce((n, [, w]) => n + w, 0) || 1; return also.map(([id, w]): [number, number] => [id, w / all]); };
/** The most of the list that can come from the ratings. Old ratings can't know about newer shows, so they get less of it. */
export const trustIn = (f: LinkFile) => (f.until >= 2024 ? 0.9 : 0.7);

/**
 * Ten suggestions for one person or a group. `surprise` runs from 0 (close to your favourites) to 1 (far from them, but still linked).
 * Most come from what fans of your favourites also liked. The rest match by theme, which is the only way to reach shows newer than the ratings.
 */
export function suggest(ready: Ready, people: Person[], filter: Filter = EVERYTHING, surprise = 0, limit = 10): Pick[] {
  const { links, facts } = ready, group = people.filter((p) => p.picks.length > 0), known = links ? group.map((p) => p.picks.filter((id) => links.has(id)).length / p.picks.length) : [], share = known.reduce((n, k) => n + k, 0) / Math.max(1, group.length);
  if (!links || share === 0) return byTheme(ready, people, filter, surprise, limit);
  const fans = byFans(ready, links, people, filter, surprise, limit), slots = Math.min(fans.length, Math.max(1, Math.round(limit * (ready.trust ?? 0.7) * share))), first = fans.slice(0, slots), taken = new Set(first.map((r) => r.id));
  // When the ratings know all your favourites, the other places go to shows that came out too late to be in them.
  const late = (s: Show) => !links.has(s.id) && (facts.get(s.id)!.year ?? 0) >= (ready.until ?? 0);
  const fresh = { ...ready, shows: ready.shows.filter((s) => share < 1 || late(s)) };
  let rest = byTheme(fresh, people, filter, surprise, limit).filter((r) => !taken.has(r.id)).slice(0, limit - slots);
  if (rest.length < limit - slots) { const more = [...fans.slice(slots), ...byTheme(ready, people, filter, surprise, 2 * limit)], got = new Set([...taken, ...rest.map((r) => r.id)]); for (const r of more) if (rest.length < limit - slots && !got.has(r.id)) { got.add(r.id); rest = [...rest, r]; } }
  // Spread the theme matches through the list instead of leaving them at the end.
  const out: Pick[] = [], total = first.length + rest.length;
  for (let i = 0, t = 0; i < total; i++) { const due = Math.floor(((i + 1) * rest.length) / total); if (t < due || i - t >= first.length) out.push(rest[t++]!); else out.push(first[i - t]!); }
  return out;
}

/** A later part such as Boruto is nowhere to start, so it only goes to a group where everyone has the first series among their favourites or seen. */
const inOrder = ({ prequelId: first }: Show, group: Person[]) => first === null || group.every((p) => p.picks.includes(first) || p.seen.includes(first));

/** Nothing that anyone has seen or turned down is suggested again. */
const done = (people: Person[]) => new Set(people.flatMap((p) => [...p.picks, ...p.seen, ...(p.not ?? [])]));

/**
 * A show that's closer in theme to something this person turned down than to any favourite drops by the difference.
 * Steering harder than this, or steering by the ratings, made the suggestions worse for real people: see tools/evaluate.ts.
 */
function held(id: number, { picks, not }: Person, vectors: Map<number, Vector>): number {
  if (!not?.length) return 1;
  const v = vectors.get(id)!, nearest = (ids: number[]) => Math.max(0, ...ids.map((n) => similarity(v, vectors.get(n) ?? new Map())));
  return 1 - Math.max(0, nearest(not) - nearest(picks));
}

/** What fans of these favourites also liked. For a group, the least keen person counts most. */
function byFans({ shows, facts, byId, vectors }: Ready, links: Links, people: Person[], filter: Filter, surprise: number, limit: number): Pick[] {
  const group = people.filter((p) => p.picks.length > 0), seen = done(people);
  const each = group.map((p) => { const sum = new Map<number, { w: number; from: number; best: number }>(); for (const id of p.picks) for (const [to, w] of links.get(id)?.also ?? []) { const r = sum.get(to) ?? { w: 0, from: id, best: 0 }; r.w += w; if (w > r.best) { r.best = w; r.from = id; } sum.set(to, r); } return sum; });
  const wanted = new Set(each.flatMap((m) => [...m.keys()])), pool = shows.filter((s) => wanted.has(s.id) && !seen.has(s.id) && passes(facts.get(s.id)!, filter) && inOrder(s, group));
  const top = each.map((m) => Math.max(1e-9, ...pool.map((s) => m.get(s.id)?.w ?? 0))), near = pool.map((s) => group.map((p) => similarToPicks(s.id, p.picks, vectors))), most = group.map((_, p) => Math.max(1e-9, ...near.map((n) => n[p]?.score ?? 0)));
  return pool.map((s, i) => {
    // Someone whose favourites have no link to this show falls back to its themes, at half strength.
    const v = group.map((who, p) => Math.max((each[p]!.get(s.id)?.w ?? 0) / top[p]!, (0.5 * (near[i]![p]?.score ?? 0)) / most[p]!) * held(s.id, who, vectors)), low = Math.min(...v), mean = v.reduce((a, b) => a + b, 0) / v.length;
    const rated = facts.get(s.id)!.rated, good = rated ? Math.min(1, Math.max(0, (rated - 5.5) / 3)) : 0.5;
    return { s, i, score: (0.65 * low + 0.35 * mean) * (0.6 + 0.4 * good) * (links.get(s.id)?.fans ?? 25) ** (-0.3 * surprise) };
  }).sort((a, b) => b.score - a.score).slice(0, limit).map(({ s, i, score }) => ({ id: s.id, score,
    because: group.map((p, n) => { const link = each[n]!.get(s.id), id = link?.from ?? near[i]![n]?.because[0] ?? p.picks[0]!; return { who: people.indexOf(p), id, themes: sharedThemes(s, byId.get(id)!, vectors), ...(link ? { fans: true as const } : {}) }; }) }));
}

/** Matches by genre and theme alone. */
export function byTheme({ shows, facts, byId, vectors }: Ready, people: Person[], filter: Filter = EVERYTHING, surprise = 0, limit = 10, { liked, known: reach } = WEIGHTS): Pick[] {
  const group = people.filter((p) => p.picks.length > 0);
  if (group.length === 0) return [];
  const seen_ = done(people);
  const rows = shows.flatMap((s, i) => {
    if (seen_.has(s.id) || !passes(facts.get(s.id)!, filter) || !inOrder(s, group)) return [];
    const each = group.map((p) => similarToPicks(s.id, p.picks, vectors));
    if (each.some((a) => a === null)) return [];
    const nearest = each.map((a) => similarity(vectors.get(s.id)!, vectors.get(a!.because[0]!)!));
    return [{ s, i, each: each.map((a) => a!), nearest }];
  });
  const most = group.map((_, p) => Math.max(...rows.map((r) => r.each[p]!.score), 1e-9)), closest = group.map((_, p) => Math.max(...rows.map((r) => r.nearest[p]!), 1e-9));
  const scored = rows.map(({ s, i, each, nearest }) => {
    const near = each.map((a, p) => a.score / most[p]!), far = nearest.map((n, p) => 1 - n / closest[p]!);
    const each_ = near.map((n, p) => ((1 - surprise) * n + surprise * far[p]!) * held(s.id, group[p]!, vectors)), low = Math.min(...each_), mean = each_.reduce((a, b) => a + b, 0) / each_.length;
    // Shows are in order of fame. Break near-ties towards ones people can find, and lean on that more when leaving their usual taste.
    const fame = 1 - (reach + 0.3 * surprise) * Math.min(1, Math.log1p(i) / Math.log(3000)) - 0.15 * Math.max(0, i / shows.length - 0.4);
    // Audience rating, from about 5.5 to 8.5 out of 10. Unrated ones sit in the middle.
    const rated = facts.get(s.id)!.rated, good = rated ? Math.min(1, Math.max(0, (rated - 5.5) / 3)) : 0.5;
    return { s, each, score: (0.65 * low + 0.35 * mean) * Math.max(0.05, fame) * (1 - liked + liked * good) };
  }).sort((a, b) => b.score - a.score);

  // Take turns, so one strong match doesn't fill the list: between favourites for one person, and between regions otherwise.
  const lanes = new Map<number, typeof scored>();
  for (const row of scored) {
    // Each reason needs a firm theme that few titles have. A shorter list is better than a weak one.
    const r = { ...row, each: row.each.map((a) => ({ ...a, because: a.because.filter((id) => shareFirmTheme(row.s, byId.get(id)!, vectors)) })) };
    if (r.each.some((a) => !a.because.length)) continue;
    const lane = group.length === 1 && surprise < 0.5 ? r.each[0]!.because[0]! : facts.get(r.s.id)!.cluster; lanes.set(lane, [...(lanes.get(lane) ?? []), r]); if (lanes.size > 60) break;
  }
  const mixed: typeof scored = [];
  for (let i = 0; mixed.length < limit && [...lanes.values()].some((l) => l[i]); i++) for (const l of lanes.values()) if (l[i]) mixed.push(l[i]!);
  return mixed.slice(0, limit).map(({ s, each, score }) => ({
    id: s.id, score,
    because: each.flatMap((a, p) => (group.length === 1 ? a.because : a.because.slice(0, 1)).map((id) => ({ who: people.indexOf(group[p]!), id, themes: sharedThemes(s, byId.get(id)!, vectors) }))),
  }));
}

/** How close two people are: each favourite against the nearest one on the other list, from 0 to 1. */
export function compare({ vectors }: Pick_<Ready, "vectors">, a: Person, b: Person): Together | null {
  if (!a.picks.length || !b.picks.length) return null;
  const best = (id: number, others: number[]) => Math.max(...others.map((o) => { const v = vectors.get(id), w = vectors.get(o); return v && w ? similarity(v, w) : 0; }));
  const oneWay = (from: number[], to: number[]) => from.reduce((n, id) => n + best(id, to), 0) / from.length;
  const known = new Set([...a.picks, ...a.seen]), both = b.picks.filter((id) => a.picks.includes(id));
  const borrow = b.picks.filter((id) => !known.has(id)).map((id) => ({ id, s: best(id, a.picks) })).sort((x, y) => y.s - x.s)[0]?.id ?? null;
  return { alike: Math.min(1, (oneWay(a.picks, b.picks) + oneWay(b.picks, a.picks)) / 2), both, borrow };
}
type Pick_<T, K extends keyof T> = { [P in K]: T[P] };
