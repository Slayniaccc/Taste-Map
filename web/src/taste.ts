export type Tag = { name: string; rank: number; spoiler: boolean };
export type Show = { id: number; title: string; genres: string[]; tags: Tag[]; prequelId: number | null };
export type Vector = Map<string, number>;          // unit length
export type Rating = { id: number; status: "COMPLETED" | "CURRENT" | "DROPPED" | "PAUSED" | "REPEATING" | "PLANNING"; score: number };

/** Rare tags count for more. Genres count half. */
export function buildVectors(shows: Show[], genreWeight = 0.5): Map<number, Vector> {
  const features = (s: Show): [string, number][] => [
    ...s.tags.map((t): [string, number] => [`tag:${t.name}`, t.rank / 100]),
    ...s.genres.map((g): [string, number] => [`genre:${g}`, genreWeight]),
  ];
  const seenIn = new Map<string, number>();
  for (const s of shows) for (const [f] of features(s)) seenIn.set(f, (seenIn.get(f) ?? 0) + 1);

  return new Map(shows.map((s) => {
    const raw = features(s).map(([f, w]): [string, number] =>
      [f, w * (Math.log((shows.length + 1) / (seenIn.get(f)! + 1)) + 1)]);
    const length = Math.hypot(...raw.map(([, w]) => w)) || 1;
    return [s.id, new Map(raw.map(([f, w]) => [f, w / length]))];
  }));
}

export function similarity(a: Vector, b: Vector): number {
  let sum = 0;
  for (const [f, w] of a) sum += w * (b.get(f) ?? 0);
  return sum;
}

/** Turns scores into "how far above this person's usual", so harsh and generous raters compare fairly. */
export function tasteOf(ratings: Rating[]): Map<number, number> {
  const watched = ratings.filter((r) => r.status !== "PLANNING");
  const scored = watched.filter((r) => r.score > 0).map((r) => r.score);   // AniList uses 0 for "no score"
  const mean = scored.reduce((a, b) => a + b, 0) / (scored.length || 1);
  const spread = Math.max(5, Math.sqrt(scored.reduce((a, b) => a + (b - mean) ** 2, 0) / (scored.length || 1)));
  return new Map(watched.map((r) =>
    [r.id, r.score > 0 ? (r.score - mean) / spread : r.status === "DROPPED" ? -0.5 : 0]));
}

export type Affinity = { score: number; because: number[] };

export function affinity(id: number, taste: Map<number, number>, vectors: Map<number, Vector>, k = 10): Affinity | null {
  const target = vectors.get(id);
  if (!target) return null;
  const near = [...taste]
    .flatMap(([w, t]) => { const v = vectors.get(w); return v ? [{ w, t, sim: similarity(target, v) }] : []; })
    .filter((n) => n.sim >= 0.1)
    .sort((a, b) => b.sim - a.sim)
    .slice(0, k);
  const total = near.reduce((a, n) => a + n.sim, 0);
  if (total === 0) return null;                    // too little in common to judge
  return {
    score: near.reduce((a, n) => a + n.sim * n.t, 0) / total,
    because: near.filter((n) => n.t > 0).sort((a, b) => b.sim * b.t - a.sim * a.t).slice(0, 3).map((n) => n.w),
  };
}

/** Shared themes, never naming a tag that spoils either show. */
export function sharedThemes(a: Show, b: Show, vectors: Map<number, Vector>, n = 3): string[] {
  const hidden = new Set([...a.tags, ...b.tags].filter((t) => t.spoiler).map((t) => `tag:${t.name}`));
  const va = vectors.get(a.id), vb = vectors.get(b.id);
  if (!va || !vb) return [];
  return [...va].filter(([f]) => vb.has(f) && !hidden.has(f))
    .sort((x, y) => y[1] * vb.get(y[0])! - x[1] * vb.get(x[0])!)
    .slice(0, n).map(([f]) => f.slice(f.indexOf(":") + 1));
}

export function recommend(shows: Show[], people: Rating[][], vectors: Map<number, Vector>, limit = 10) {
  const tastes = people.map(tasteOf);
  const done = people.map((p) => new Set(p.filter((r) => r.status === "COMPLETED" || r.status === "REPEATING").map((r) => r.id)));
  return shows.flatMap((s) => {
    if (tastes.some((t) => t.has(s.id))) return [];                                      // someone has seen it
    if (s.prequelId !== null && done.some((d) => !d.has(s.prequelId!))) return [];       // earlier season first
    const each = tastes.map((t) => affinity(s.id, t, vectors));
    if (each.some((a) => a === null)) return [];
    return [{ id: s.id, score: Math.min(...each.map((a) => a!.score)), because: each.map((a) => a!.because) }];
  }).sort((a, b) => b.score - a.score).slice(0, limit);
}

/** For hand-picked favourites or lists with no scores: average similarity to the three closest picks. */
export function similarToPicks(id: number, picks: number[], vectors: Map<number, Vector>): Affinity | null {
  const target = vectors.get(id);
  if (!target || picks.includes(id)) return null;
  const near = picks
    .flatMap((p) => { const v = vectors.get(p); return v ? [{ p, sim: similarity(target, v) }] : []; })
    .sort((a, b) => b.sim - a.sim)
    .slice(0, 3);
  if (!near.length || near[0]!.sim < 0.1) return null;
  return { score: near.reduce((a, n) => a + n.sim, 0) / near.length, because: near.filter((n) => n.sim >= 0.1).map((n) => n.p) };
}
