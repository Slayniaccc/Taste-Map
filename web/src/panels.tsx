import { useRef, useState, type FormEvent } from "react";
import { fromCode, toCode, type Page } from "./code";
import { MOST_FRIENDS, type Party } from "./keep";
import { fetchAniList, ListError, match, readMal, readTitles, type Entry, type Ids, type Matched } from "./lists";
import type { MapShow, Reading } from "./map";
import type { Filter, Person, Together } from "./suggest";
import type { Tracked } from "./shield";
import { LIMIT, list, SOLO, type Words } from "./words";

const message = (e: unknown) => (e instanceof ListError ? e.message : "Something went wrong. Try again.");

/** Bring a list from somewhere else. The best-rated ten become favourites and the rest count as seen. */
export function BringList({ page, words, shows, loadIds, onList }: { page: Page; words: Words; shows: MapShow[]; loadIds: () => Promise<Ids | null>; onList: (m: Matched) => string }) {
  const [said, setSaid] = useState(""), [missed, setMissed] = useState<string[]>([]), [busy, setBusy] = useState(false);
  async function take(read: () => Promise<Entry[]>) {
    setBusy(true); setSaid("Reading your list…"); setMissed([]);
    try {
      const entries = await read(), m = match(entries, shows, await loadIds()), seen = entries.filter((e) => e.seen).length;
      setSaid(m.ids.length === 0 ? (seen === 0 ? `There's nothing finished or in progress on that list.` : "None of those titles are on this chart.") : onList(m));
      setMissed(m.missed);
    } catch (e) { setSaid(message(e)); }
    setBusy(false);
  }
  const field = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return String(new FormData(e.currentTarget).get("v") ?? "").trim(); };
  /** The export arrives as .xml or, more often, squashed as .xml.gz. */
  const unpack = async (f: File): Promise<string> => {
    if (f.size > 20_000_000) throw new ListError("That file is too big to be a list.");
    const zipped = new Uint8Array(await f.slice(0, 2).arrayBuffer());
    if (zipped[0] !== 0x1f || zipped[1] !== 0x8b) return f.text();
    return new Response(f.stream().pipeThrough(new DecompressionStream("gzip"))).text().catch(() => { throw new ListError("That file is damaged. Export it again."); });
  };
  return (
    <details className="panel" id="bring"><summary>Bring a list you already have</summary><div>
      {!SOLO && <form onSubmit={(e) => { const name = field(e); if (name) void take(() => fetchAniList(name, page)); }}>
        <label htmlFor="ani">AniList username</label><div className="row"><input id="ani" name="v" maxLength={50} autoComplete="off" spellCheck={false} /><button disabled={busy}>Import</button></div></form>}
      <div><label htmlFor="mal">MyAnimeList export file</label><p className="hint">On myanimelist.net, open your list and choose Export. Then pick the file here. It's read on this device and isn't uploaded.</p>
        <input id="mal" type="file" accept=".xml,.gz" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void take(async () => readMal(await unpack(f), page)); }} /></div>
      <form onSubmit={(e) => { const text = field(e); if (text) void take(async () => readTitles(text)); }}>
        <label htmlFor="titles">Or paste titles, one per line</label><textarea id="titles" name="v" rows={4} maxLength={200_000} placeholder={page === "anime" ? "Monster 9/10\nHaikyuu!!" : "Berserk 10/10\nNana"} /><button disabled={busy}>Add these</button></form>
      {SOLO && <p className="hint">Importing by AniList username works in your own copy of the app. This page can't contact other sites.</p>}
      <p role="status">{said}</p>
      {missed.length > 0 && <details className="missed"><summary>{missed.length} not on this chart</summary><p>{missed.slice(0, 60).join(", ")}{missed.length > 60 ? `, and ${missed.length - 60} more` : ""}</p></details>}
      <p className="hint">{`Your ten best-rated become your favourites. The rest count as ${page === "anime" ? "seen" : "read"}, so they won't be suggested.`}</p>
    </div></details>);
}

/** Friends on the same chart: suggestions become ones that nobody has seen and everyone should like. */
export function Company({ page, words, party, together, colours, shows, onAdd, onRemove, onGo, openShare }: { page: Page; words: Words; party: Party; together: (Together | null)[]; colours: string[]; shows: Map<number, MapShow>; onAdd: (p: Person, pickNow: boolean) => void; onRemove: (i: number) => void; onGo: (id: number) => void; openShare: (id: string) => Promise<{ page: Page; person: Person } | null> }) {
  const [said, setSaid] = useState(""), [code, setCode] = useState("");
  const form = useRef<HTMLFormElement>(null), friends = party.slice(1), full = friends.length >= MOST_FRIENDS;
  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget), name = String(data.get("name") ?? "").trim().slice(0, 24), pasted = String(data.get("code") ?? "").trim();
    if (!pasted) {
      if (!name) { setSaid("Type their name first."); return; }
      onAdd({ name, picks: [], seen: [] }, true); setSaid(""); form.current?.reset(); return;
    }
    const link = SOLO ? null : /\/m\/([\w-]{22})$/.exec(pasted)?.[1], found = link ? await openShare(link) : fromCode(pasted, shows);
    if (!found) { setSaid(link ? "That map has expired or was deleted." : "That code isn't complete. Ask for it again and paste all of it."); return; }
    if (found.page !== page) { setSaid(`That one is for ${found.page}. Open the ${found.page === "anime" ? "Anime" : "Manga"} page and paste it there.`); return; }
    if (!found.person.picks.length) { setSaid("None of their favourites are on this chart."); return; }
    onAdd({ ...found.person, name: name || (found.person.name === "You" ? `Friend ${friends.length + 1}` : found.person.name) }, false); setSaid(""); form.current?.reset();
  }
  async function copy() {
    const text = toCode(page, party[0]!);
    setCode(text);
    setSaid(await navigator.clipboard?.writeText(text).then(() => "Copied. Send it to a friend.", () => "Select the code and copy it.") ?? "Select the code and copy it.");
  }
  return (
    <section className="company"><h2>{words.party}</h2>
      <p>{friends.length ? `Suggestions now fit ${friends.length > 1 ? "all" : "both"} of you, and skip anything anyone has ${page === "anime" ? "seen" : "read"}.` : `Add friends to compare taste and find something nobody has ${page === "anime" ? "seen" : "read"}.`}</p>
      {friends.length > 0 && <ul className="friends">{friends.map((f, i) => { const t = together[i], borrow = t?.borrow ? shows.get(t.borrow) : undefined;
        return <li key={i} style={{ ["--who" as string]: colours[i + 1] }}><div className="name"><i /><b>{f.name}</b><button type="button" className="quiet" aria-label={`Remove ${f.name}`} onClick={() => onRemove(i + 1)}>Remove</button></div>
          {t ? <p>You're {Math.round(t.alike * 100)}% alike{t.both.length ? `, and you both picked ${list.format(t.both.slice(0, 3).map((id) => shows.get(id)?.title ?? ""))}` : ""}.{borrow && <> From their favourites, try <button type="button" className="inline" onClick={() => onGo(borrow.id)}>{borrow.title}</button>.</>}</p>
            : <p>{f.picks.length ? "Add a favourite of your own to compare." : "No favourites yet. Tap their name at the top and pick some."}</p>}</li>; })}</ul>}
      {full ? <p className="hint">Six people is the limit.</p> : <details className="panel"><summary>Add a friend</summary><form ref={form} onSubmit={(e) => void add(e)}>
        <label htmlFor="friend">Their name</label><input id="friend" name="name" maxLength={24} autoComplete="off" />
        <label htmlFor="code">Their Taste Map code{SOLO ? "" : " or share link"} (optional)</label><p className="hint">Leave this empty to pick their favourites yourself. If they use Taste Map too, they can tap "Copy my code" and send it to you.</p><textarea id="code" name="code" rows={2} spellCheck={false} />
        <button>Add friend</button></form></details>}
      <h3>Your code</h3>
      <p className="hint">{party[0]!.picks.length ? "Send this to a friend. They paste it on their Taste Map to compare with you." : `Add a favourite ${page === "anime" ? "show" : "manga"} of your own first, then you can make a code here.`}</p>
      {party[0]!.picks.length > 0 && <button type="button" className="share" onClick={() => void copy()}>Copy my code</button>}
      {code && <textarea className="code" readOnly rows={3} aria-label="Your code" value={code} onFocus={(e) => e.target.select()} />}
      <p role="status">{said}</p>
    </section>);
}

const YEARS = [2020, 2010, 2000];
/** Narrow the suggestions, or ask for ones further from home. */
export function Tune({ page, filter, surprise, covers, onFilter, onSurprise, onCovers }: { page: Page; filter: Filter; surprise: number; covers: boolean; onFilter: (f: Filter) => void; onSurprise: (n: number) => void; onCovers: (on: boolean) => void }) {
  return (
    <div className="tune">
      <label className="slide"><span>Close to your taste</span><input type="range" min={0} max={100} step={10} value={surprise} aria-label="How surprising the suggestions are" aria-valuetext={surprise < 20 ? "Close to your taste" : surprise < 60 ? "A little further out" : "Surprise me"} onChange={(e) => onSurprise(Number(e.target.value))} /><span>Surprise me</span></label>
      <div className="row">
        {page === "anime" ? <label>Length<select value={filter.length} onChange={(e) => onFilter({ ...filter, length: e.target.value as Filter["length"] })}><option value="any">Any</option><option value="film">Films</option><option value="short">Up to 13 episodes</option><option value="mid">Up to 26 episodes</option></select></label>
          : <label>Kind<select value={filter.kind} onChange={(e) => onFilter({ ...filter, kind: e.target.value as Filter["kind"] })}><option value="any">Any</option><option value="manga">Manga</option><option value="webtoon">Manhwa, manhua, webtoons</option></select></label>}
        <label>From<select value={filter.since} onChange={(e) => onFilter({ ...filter, since: Number(e.target.value) })}><option value={0}>Any year</option>{YEARS.map((y) => <option key={y} value={y}>{y} or later</option>)}</select></label>
      </div>
      {page === "anime" ? <label className="tick"><input type="checkbox" checked={filter.finished} onChange={(e) => onFilter({ ...filter, finished: e.target.checked })} />Finished, with no more on the way</label>
        : <label className="tick"><input type="checkbox" checked={filter.noAnime} onChange={(e) => onFilter({ ...filter, noAnime: e.target.checked })} />No anime on the other page</label>}
      {!SOLO && <label className="tick"><input type="checkbox" checked={covers} onChange={(e) => onCovers(e.target.checked)} /><span>Real covers<small>Asks AniList for the titles on screen.</small></span></label>}
    </div>);
}

/** Shows you're part-way through, straight from the Spoiler Shield extension. A tap here moves the same count there. */
export function Watching({ shows, onStep, onGo }: { shows: { tracked: Tracked; id: number | undefined }[]; onStep: (id: number, by: 1 | -1) => void; onGo: (id: number) => void }) {
  return (
    <section className="watching"><h2>Watching now</h2><p>Shared with Spoiler Shield. Mark an episode in either one.</p>
      <ul>{shows.map(({ tracked: t, id }) => <li key={t.id}><div>{id === undefined ? <b>{t.title}</b> : <button type="button" className="inline" onClick={() => onGo(id)}>{t.title}</button>}<p>{t.done ? "All caught up" : t.episode === 0 ? `Season ${t.season}, not started` : `Season ${t.season}, episode ${t.episode}`}</p></div>
        <button type="button" className="quiet" disabled={t.progress === 0} aria-label={`Go back one episode of ${t.title}`} onClick={() => onStep(t.id, -1)}>−</button>
        <button type="button" className="one" disabled={t.done} aria-label={`I've watched the next episode of ${t.title}`} onClick={() => onStep(t.id, 1)}>Watched one</button></li>)}</ul>
    </section>);
}

/** Which chapter to open after the anime. */
export function WhereToRead({ page, read }: { page: Page; read: Reading }) {
  return (
    <div className="read"><h3>{page === "anime" ? "Carry on in the manga" : "Coming from the anime?"}</h3>
      {read.whole && <p>The anime covers all of it{read.whole.note ? `, in ${read.whole.note}` : ""}. <a href={read.whole.url} target="_blank" rel="noreferrer">Source</a></p>}
      {read.stops.length > 0 && <ul>{read.stops.map((s) => <li key={s.after}>After {s.after}: <b>{s.about ? "about " : ""}chapter {s.chapter}</b> <small><a href={s.url} target="_blank" rel="noreferrer">{s.about ? "a rough guide" : s.guides > 1 ? `${s.guides} guides agree` : "from one guide"}</a>{s.note ? `. ${s.note}.` : ""}</small></li>)}</ul>}
    </div>);
}
export { LIMIT };
