import { FIRM, STRAY, type Show } from "./taste";
/** One show as the page uses it. The file stores genres and tags as positions in two shared lists, to stay small. */
export type MapShow = { id: number; title: string; alt?: string[]; facts?: string; text: string; page?: string; twin?: 1; year?: number; eps?: number; rated?: number; film?: 1; on?: 1; soon?: 1; kind?: string; after?: number; read?: Reading; written: boolean; x: number; y: number; cluster: number; genres: string[]; tags: string[]; firm: number };
/** Chapters to start from after each season or film, from published guides. */
export type Reading = { stops: { after: string; chapter: number; about?: 1; note?: string; guides: number; url: string }[]; whole?: { url: string; note?: string } };
type FileShow = Omit<MapShow, "genres" | "tags" | "text" | "written"> & { text?: string; near?: number[]; genres: number[]; tags: number[] };
type MapFile = { version: 2; credit?: { name: string; url: string; licence: string }; features: string[]; genres: string[]; hidden: number[]; clusters: { id: number; label: string; x: number; y: number }[]; shows: FileShow[] };
export type BaseMap = Pick<MapFile, "credit" | "clusters"> & { hidden: string[]; shows: MapShow[] };

const and = new Intl.ListFormat("en-GB", { type: "conjunction" });

/** Checks the file before anything relies on it. */
export function readMap(raw: unknown): BaseMap {
  const f = raw as MapFile | null;
  if (f?.version !== 2 || !Array.isArray(f.shows) || f.shows.length === 0 || !Array.isArray(f.features)) throw new Error("Unexpected map file");
  const titles = new Map(f.shows.map((s) => [s.id, s.title])), hidden = new Set(f.hidden);
  return {
    credit: f.credit, clusters: f.clusters, hidden: f.hidden.map((i) => f.features[i]!),
    shows: f.shows.map(({ near, text, ...s }) => {
      const genres = s.genres.map((g) => f.genres[g]!), tags = s.tags.map((t) => f.features[t]!);
      return { ...s, genres, tags, written: !!text, text: text ?? summary(genres, s.tags.filter((t) => !hidden.has(t)).map((t) => f.features[t]!), (near ?? []).flatMap((id) => titles.get(id) ?? [])) };
    }),
  };
}
/** For shows nobody has written up: what kind of story it is, what's in it, and which known shows it's closest to. */
function summary(genres: string[], themes: string[], near: string[]): string {
  const kind = and.format(genres.slice(0, 3).map((g) => g.toLowerCase())) || "a mix of styles";
  return `${kind[0]!.toUpperCase()}${kind.slice(1)}${themes.length ? `, with ${and.format(themes.slice(0, 4))}` : ""}.${near.length ? ` Closest to ${and.format(near)}.` : ""}`;
}
export const toShows = (m: BaseMap): Show[] => { const hidden = new Set(m.hidden); return m.shows.map((s) => ({ id: s.id, title: s.title, genres: s.genres, prequelId: s.after ?? null, tags: s.tags.map((name, i) => ({ name, rank: i < s.firm ? FIRM : STRAY, spoiler: hidden.has(name) })) })); };
