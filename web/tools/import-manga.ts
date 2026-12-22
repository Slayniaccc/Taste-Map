// Builds data/manga.json: comics behind the anime in data/catalogue.json, plus the ones in manga-extra.json that never had an anime.
// Run `npm run import` first. Creators, dates and wording live in manga-facts.json, by AniList anime ID.
import { readFileSync, writeFileSync } from "node:fs";
import { SPOILER } from "./spoilers";
import { FIRM, firmCount, STRAY } from "../src/taste";

type Tag = { name: string; rank: number; spoiler: boolean };
type Anime = { id: number; title: string; alt: string[]; facts: string; origin?: string; year?: number; text?: string; page?: string; genres: string[]; tags: Tag[] };
type Notes = { by?: string; from?: number; title?: string; kind?: string; text?: string; genres?: string[]; themes?: string[] };
type Extra = { title: string; alt?: string[]; kind: string; by: string; from: number; genres: string[]; themes: string[]; text: string };
const read = <T>(path: string) => JSON.parse(readFileSync(path, "utf8")) as T;
const anime = read<Anime[]>("data/catalogue.json"), notes = read<Record<string, Notes>>("tools/manga-facts.json"), extras = read<Extra[]>("tools/manga-extra.json");

/** Films, sequels and spin-offs that share a comic with another entry, or never had one. */
const SKIP = new Set(["The Last: Naruto the Movie", "Stand By Me Doraemon", "Ghost in The Shell 2: Innocence", "Initial D Legend 1 Awakening", "Adieu Galaxy Express 999", "Hello! KINMOZA!", "Memories", "Jin Roh the Wolf Brigade", "Porco Rosso", "Captain Harlock: Arcadia of My Youth - Endless Orbit SSX", "Harlock Saga", "Harlock Space Pirate", "Baki", "Baki: Son of Ogre", "New Kimagure Orange Road: Summer's Beginning", "Zoku Sayonara Zetsubou Sensei", "Goku Sayonara Zetsubou Sensei", "Zan Sayonara Zetsubou Sensei", "Motto To LOVE-Ru", "Chi's Sweet Adventure", "Magic Knight Rayearth (OVA)", "Rumiko Takahashi Anthology", "Infini-T Force", "CB Chara Go Nagai World", "Negima 2", "Mahoujin Guru Guru Doki Doki Legend", "Lupin the 3rd: The Woman Called Fujiko Mine", "FLCL", "Nasu: Summer in Andalusia", "Space Adventure Cobra Movie", "B-Legend! Battle B-Daman"]);
const slug = (s: string) => s.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "");
/** Words that only make sense for something you watch. Such a description isn't used here. */
const SCREEN = /\b(films?|episodes?|animated|animation|anime gets|visuals|soundtrack|watch(ed|ing)? (it|the|knowing)|hard to watch|hand-drawn|dance music|seasons?)\b/i;
const by = (kind: string, n: Notes) => `${kind}${n.by ? ` by ${n.by}` : ""}${n.from ? `, from ${n.from}` : ""}.`;
const tag = (name: string, rank = FIRM): Tag => ({ name, rank, spoiler: SPOILER.has(name) });
/** Themes picked by hand for a comic. Firm ones go first. Only a theme the anime has from one stray tag stays stray. */
function picked(themes: string[], anime: Tag[]): Tag[] {
  const stray = new Set(anime.filter((t) => t.rank < FIRM).map((t) => t.name)), sorted = [...themes].sort((a, b) => Number(stray.has(a)) - Number(stray.has(b))), sure = firmCount(sorted.filter((t) => !stray.has(t)).length);
  return sorted.map((t, i) => tag(t, i < sure ? FIRM : STRAY));
}

const seen = new Set<string>();
const once = (title: string) => { const k = slug(title) || title; return !seen.has(k) && seen.add(k); };
const known = anime.flatMap((a) => {
  const n = notes[a.id] ?? {};
  if ((!a.origin && !n.by) || SKIP.has(a.title)) return [];
  if (!n.title && /\b(OVA|Movie|the Movie|Film)\b/.test(a.title)) return [];
  const title = n.title ?? a.title, text = n.text ?? (a.text && !a.page && !SCREEN.test(a.text) ? a.text : undefined);
  if (!once(title)) return [];
  const show = a.facts.replace("Not out yet. ", "").split(". ")[0]!.replace(/\.$/, "").replace(/^(Film|Web|Video)/, (w) => w.toLowerCase());
  return [{ id: a.id, title, alt: [...new Set([...(title === a.title ? [] : [a.title]), ...a.alt])].slice(0, 8), facts: `${by(n.kind ?? a.origin ?? "Manga", n)} The anime is a ${show}.`, ...(text && { text }), twin: true, kind: n.kind ?? a.origin ?? "Manga", ...(n.from && { year: n.from }), prequelId: null,
    genres: n.genres ?? a.genres, tags: n.themes ? picked(n.themes, a.tags) : a.tags }];
});
/** Hand-written entries have no AniList number, so they get one from their name. It never changes when the list does. */
const number = (title: string) => { let h = 0x811c9dc5; for (const c of title) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193) >>> 0; return 1_000_000_000 + (h % 1_000_000_000); };
const own = extras.filter((e) => once(e.title)).map((e) => ({ id: number(e.title), title: e.title, alt: e.alt ?? [], facts: by(e.kind, e), kind: e.kind, year: e.from, text: e.text, prequelId: null, genres: e.genres, tags: e.themes.map((t) => tag(t)) }));
if (new Set(own.map((m) => m.id)).size !== own.length) throw new Error("Two titles share a number");

// The list is in order of fame. Spread the hand-written ones through the better-known part.
const out: object[] = [...known];
own.forEach((m, i) => out.splice(Math.min(out.length, 14 + i * 5), 0, m));
writeFileSync("data/manga.json", JSON.stringify(out));
console.log(`${known.length} with an anime + ${own.length} without = ${out.length} comics`);
console.log(known.filter((m) => "text" in m).length + own.length, "with a description;", Object.values(notes).filter((n) => n.by).length + own.length, "with a creator");
const ids = new Set(known.map((m) => String(m.id)));
const unused = Object.keys(notes).filter((id) => !ids.has(id));
if (unused.length) console.log(unused.length, "notes are for anime that aren't in this catalogue");
