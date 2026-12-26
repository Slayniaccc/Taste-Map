import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { inCommon, rarest } from "./card";
import { TasteCard } from "./card-panel";
import type { Page } from "./code";
import { Cover, useRealCovers } from "./cover";
import { find } from "./find";
import { createGalaxy, type Galaxy } from "./galaxy";
import { flag, MOST_FRIENDS, you, type Party } from "./keep";
import { plain, type Ids, type Matched } from "./lists";
import type { BaseMap } from "./map";
import { BringList, Company, Tune, Watching, WhereToRead } from "./panels";
import { RouteFinder, type Ends } from "./route-panel";
import type { Answer, Likely, Question, Taps } from "./score.worker";
import { useShield } from "./shield";
import { Star } from "./star";
import { EVERYTHING, type Filter, type Person, type Pick, type Together, type LinkFile } from "./suggest";
import { LIMIT, list, PAGES, SOLO } from "./words";
import { Years } from "./years";

const hex = (c: number) => `#${c.toString(16).padStart(6, "0")}`;

/** What fans of each anime also liked. There are no ratings like this for manga, so that page matches by theme alone. */
const loadLinks = () => fetch(`${import.meta.env.BASE_URL}liked.json`).then((r) => (r.ok ? r.json() as Promise<LinkFile> : null)).then((d) => (d?.version === 1 ? d : null)).catch(() => null);

/** AniList and MyAnimeList numbers for every season. Only fetched when a list or the extension needs it. */
let ids: Promise<Ids | null> | undefined;
const loadIds = () => (ids ??= fetch(`${import.meta.env.BASE_URL}ids.json`).then((r) => (r.ok ? r.json() as Promise<Ids> : null)).then((d) => (d?.version === 1 ? d : null)).catch(() => { ids = undefined; return null; }));

export type AppProps = { page: Page; map: BaseMap; start: Party; note: string; focus: number | null; elsewhere: number[]; onParty: (party: Party) => void; onOpen: (page: Page, id?: number) => void; openShare: (id: string) => Promise<{ page: Page; person: Person } | null> };

export function App({ page, map, start, note, focus, elsewhere, onParty, onOpen, openShare }: AppProps) {
  const words = PAGES[page];
  const byId = useMemo(() => new Map(map.shows.map((s) => [s.id, s])), [map]);
  const [party, setParty] = useState<Party>(start);
  const [active, setActive] = useState(0);                         // who the search and the buttons are picking for
  const [answer, setAnswer] = useState<Answer>({ recs: [], together: [], route: null, rated: false }), [likely, setLikely] = useState<number[]>([]);
  const [selected, setSelected] = useState<number | null>(focus);
  const [ready, setReady] = useState(false);
  const [query, setQuery] = useState("");
  const [share, setShare] = useState("");
  const [filter, setFilter] = useState<Filter>(EVERYTHING);
  const [surprise, setSurprise] = useState(0);
  const [ends, setEnds] = useState<Ends>({ from: null, to: null }), [routing, setRouting] = useState(false), [carding, setCarding] = useState(false), [visits, setVisits] = useState(0);   // counted because going somewhere on the chart closes the years
  const [real, setReal] = useState(() => flag("taste-map-covers", true));
  const [mapError, setMapError] = useState(false);
  const [scoringFailed, setScoringFailed] = useState(false), [fans, setFans] = useState<LinkFile | null>(null), asked = useRef<Question>({ people: [], filter: EVERYTHING, surprise: 0 });
  const [series, setSeries] = useState<Map<number, number>>(new Map());
  const host = useRef<HTMLDivElement>(null), galaxy = useRef<Galaxy | null>(null), worker = useRef<Worker | null>(null), search = useRef<HTMLInputElement>(null);
  const who = party[active] ?? party[0]!, picks = who.picks, mine = active === 0, { recs, together, route: stops, rated } = answer;
  const colours = words.look.people.map(hex);

  useEffect(() => {
    let gone = false;
    createGalaxy(host.current!, map, setSelected, words.look).then((g) => { if (gone) g.destroy(); else { galaxy.current = g; if (import.meta.env.DEV || import.meta.env.MODE === "test") (window as unknown as { galaxy: Galaxy }).galaxy = g; if (focus !== null) g.focus(focus); setReady(true); host.current!.dataset.ready = "true"; } }, () => setMapError(true));
    const w = new Worker(new URL("./score.worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (e: MessageEvent<Answer | Likely>) => ("likely" in e.data ? setLikely(e.data.likely) : setAnswer(e.data));
    w.onerror = w.onmessageerror = () => setScoringFailed(true);
    w.postMessage({ map, people: [], filter: EVERYTHING, surprise: 0 } satisfies Question);
    worker.current = w;
    if (page === "anime") void loadLinks().then((links) => { if (links && !gone) { w.postMessage({ links, ...asked.current } satisfies Question); setFans(links); } });
    return () => { gone = true; galaxy.current?.destroy(); galaxy.current = null; w.terminate(); };
  }, [map, words, focus, page]);

  // ---- the extension's list, when it's there
  const shield = useShield(!SOLO && page === "anime"), tracked = shield.shows;
  useEffect(() => { if (tracked?.length && series.size === 0) void loadIds().then((d) => d && setSeries(new Map(d.anilist.flatMap(([id, ...rest]) => [id!, ...rest].map((n): [number, number] => [n, id!]))))); }, [tracked, series.size]);
  const watching = useMemo(() => (tracked ?? []).map((t) => ({ tracked: t, id: byId.has(series.get(t.id) ?? -1) ? series.get(t.id) : undefined })), [tracked, series, byId]);
  const following = useMemo(() => watching.flatMap((w) => w.id ?? []), [watching]);

  useEffect(() => { onParty(party); }, [party, onParty]);
  useEffect(() => {
    const people = party.map((p, i) => (i === 0 ? { ...p, seen: [...p.seen, ...following] } : p));
    asked.current = { people, filter, surprise: surprise / 100, ...(ends.from !== null && ends.to !== null ? { ends: [ends.from, ends.to] } : {}) };
    worker.current?.postMessage(asked.current);
  }, [party, following, filter, surprise, ends]);
  useEffect(() => { galaxy.current?.light(party.map((p, i) => ({ ids: p.picks, color: words.look.people[i]! })).filter((g) => g.ids.length), new Set(recs.map((r) => r.id))); }, [party, recs, ready, words]);
  useEffect(() => { galaxy.current?.select(selected); }, [selected, ready]);
  const way = stops?.map((s) => s.id).join() ?? "";                  // the same route found again doesn't start over
  useEffect(() => { galaxy.current?.route(way ? way.split(",").map(Number) : []); if (way) { setSelected(null); setVisits((n) => n + 1); } }, [way, ready]);

  const q = useDeferredValue(plain(query));
  const found = useMemo(() => find(map.shows, q), [q, map]);
  const setYear = useCallback((year: number | null, covered: number) => galaxy.current?.years(year, covered), []);
  const show = selected === null ? undefined : byId.get(selected);
  const change = (i: number, edit: (p: Person) => Person) => setParty((all) => all.map((p, k) => (k === i ? edit(p) : p)));
  const toggle = (id: number) => change(active, (p) => (p.picks.includes(id) ? { ...p, picks: p.picks.filter((x) => x !== id) } : p.picks.length < LIMIT ? { ...p, picks: [...p.picks, id], seen: p.seen.filter((x) => x !== id), not: p.not?.filter((x) => x !== id) } : p));
  const see = (id: number) => change(active, (p) => ({ ...p, seen: p.seen.includes(id) ? p.seen.filter((x) => x !== id) : [...p.seen, id] }));
  /** Never suggests it again, and holds back shows that are closer to it than to any favourite. */
  const refuse = (id: number) => change(active, (p) => ({ ...p, not: p.not?.includes(id) ? p.not.filter((x) => x !== id) : [...(p.not ?? []), id] }));
  const go = (id: number) => { setSelected(id); setQuery(""); setVisits((n) => n + 1); galaxy.current?.focus(id); };
  /** Opens the route finder with this show as one end, and a favourite as the other. */
  const routeTo = (id: number) => { const start = picks.find((p) => p !== id) ?? null; setEnds(picks.includes(id) ? { from: id, to: null } : { from: start, to: id }); setRouting(true); setTimeout(() => document.getElementById("route")?.scrollIntoView({ block: "start" })); };
  const pickFor = (i: number) => { setActive(i); setSelected(null); search.current?.scrollIntoView({ block: "center" }); search.current?.focus({ preventScroll: true }); };

  async function makeLink() {
    setShare("Making a link…");
    const me = party[0]!, entry = (id: number, score: number) => ({ id, status: "COMPLETED", score });    // favourites carry 100, so the page that opens it can tell them apart
    const res = await fetch("/api/shares", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ version: 1, kind: page, nickname: "Guest", entries: [...me.picks.map((id) => entry(id, 100)), ...me.seen.slice(0, 1900).map((id) => entry(id, 0))] }) }).catch(() => null);
    const body = await res?.json().catch(() => null) as { id?: string; error?: string } | null;
    setShare(res?.ok && body?.id ? `${location.origin}/m/${body.id}` : body?.error ?? "Couldn't make a link.");
  }
  /** Keeps favourites already chosen, tops them up to ten with the best-rated, and files the rest as seen. */
  function bring(m: Matched): string {
    const me = party[0]!, best = [...me.picks, ...m.best.filter((id) => !me.picks.includes(id))].slice(0, LIMIT), seen = [...new Set([...me.seen, ...m.ids])].filter((id) => !best.includes(id));
    change(0, (p) => ({ ...p, picks: best, seen }));
    setActive(0);
    return `Found ${m.ids.length.toLocaleString("en-GB")}. ${best.length - me.picks.length} joined your favourites, and ${(seen.length - me.seen.length).toLocaleString("en-GB")} count as ${page === "anime" ? "seen" : "read"}.`;
  }

  /** The two or three things this person's favourites share most. */
  const mostly = useMemo(() => inCommon(picks.map((id) => byId.get(id)!), map.shows, map.hidden), [picks, map, byId]);
  const starters = useMemo(() => { const known = words.starters.flatMap((t) => map.shows.find((s) => s.title === t) ?? []); return known.length > 5 ? known : map.clusters.flatMap((c) => map.shows.find((s) => s.cluster === c.id) ?? []); }, [map, words]);
  /** Favourites from the other page that are here too. */
  const carry = mine ? elsewhere.filter((id) => byId.has(id)) : [];
  const turned = who.not ?? [], full = picks.length >= LIMIT, anyone = party.some((p) => p.picks.length > 0), group = party.filter((p) => p.picks.length > 0).length > 1, narrowed = JSON.stringify(filter) !== JSON.stringify(EVERYTHING);
  const chips = picks.length === 0 ? starters : picks.length < 3 ? starters.filter((s) => !picks.includes(s.id)).slice(0, 8) : [];
  // What the next tap could bring: the titles in the search, and the lists that adding the open one, or a chip, would lead to. Manga is looked up by name, which is slower, so only its search counts.
  const taps = full ? "" : show ? (picks.includes(show.id) ? "" : `${show.id}`) : chips.map((s) => s.id).join();
  useEffect(() => { if (real && rated) worker.current?.postMessage({ next: taps ? taps.split(",").map(Number) : [], who: active } satisfies Taps); }, [taps, recs, real, rated, active]);
  const cover = useRealCovers(page, { on: real, settled: rated || page === "manga", shown: [...(show ? [show] : []), ...recs.flatMap((r) => byId.get(r.id) ?? [])], soon: [...(q.length > 1 ? found.map((f) => f.s) : []), ...likely.flatMap((id) => byId.get(id) ?? [])] });
  const themes = (t: string[]) => (t.length ? list.format(t.map((x) => x.toLowerCase())) : "a similar feel");
  const why = (r: Pick) => (group ? r.because.map((b) => `For ${b.who === 0 ? "you" : party[b.who]?.name}, ${b.fans ? `fans of ${byId.get(b.id)!.title} also liked it` : `it's close to ${byId.get(b.id)!.title} (${themes(b.themes.slice(0, 2))})`}.`).join(" ")
    : `Because ${r.because[0]!.who === 0 ? "you like" : `${party[r.because[0]!.who]?.name} likes`} ${byId.get(r.because[0]!.id)!.title}: ${r.because[0]!.fans ? `its fans also liked this${r.because[0]!.themes.length ? `, and both have ${themes(r.because[0]!.themes)}` : ""}` : `both have ${themes(r.because[0]!.themes)}`}.`);
  /** What the taste card says. Only the anime page has ratings to call a favourite rare by, so manga counts how much of the chart it covers. */
  const rare = useMemo(() => { const liked = fans && new Map(fans.rows.map(([id, n]) => [id!, n!])); return liked && rarest(picks, { people: fans.people, of: (id) => liked.get(id) }); }, [picks, fans]);
  const corners = new Set(picks.map((id) => byId.get(id)!.cluster)).size;
  const card = (name: string) => ({ title: `${name ? `${name}'s` : "My"} ${words.theirs}`, mostly: mostly.length ? `Mostly ${list.format(mostly)}` : "",
    more: rare && rare.oneIn > 2 ? `Rarest pick: ${byId.get(rare.id)!.title}, liked by about 1 in ${rare.oneIn.toLocaleString("en-GB")} anime fans` : corners > 1 ? `Reaches ${corners} of the chart's ${map.clusters.length} corners` : "",
    credit: `Made with Taste Map. ${page === "anime" ? "Anime" : "Most"} details: ${map.credit?.name ?? "anime-offline-database"} (${map.credit?.licence ?? "ODbL 1.0"}).${rare && fans?.from ? ` Ratings: ${fans.from.name} (${fans.from.licence}).` : ""}` });
  const names = party.filter((p) => p.picks.length > 0).map((p, i) => (i === 0 && p === party[0] ? "you" : p.name));

  return (
    <div className="app">
      <div ref={host} className="sky">{!mapError && <button type="button" className="whole" onClick={() => galaxy.current?.home()}>Whole chart</button>}{ready && <Years key={visits} shows={map.shows} onYear={setYear} />}{mapError && <p>The map can't draw on this device. Everything is in the list.</p>}</div>
      <main className="sheet">
        <header><h1>Taste Map</h1>
          <nav aria-label="Charts">{(["anime", "manga"] as const).map((p) => <a key={p} href={`#${p}`} aria-current={p === page ? "page" : undefined} onClick={() => onOpen(p)}>{PAGES[p].tab}</a>)}</nav></header>
        {note && <p role="note" className="note">{note}</p>}
        {party.length > 1 && <div className="who" role="group" aria-label="Who are you picking for?">{party.map((p, i) => <button key={i} type="button" aria-pressed={i === active} style={{ ["--who" as string]: colours[i] }} onClick={() => pickFor(i)}><i />{p.name}</button>)}</div>}
        <div className="find">
          <label htmlFor="q">{mine ? (picks.length ? `Add a favourite (${picks.length} of ${LIMIT})` : `Search for a ${words.what} you love`) : `Add a favourite for ${who.name} (${picks.length} of ${LIMIT})`}</label>
          <input id="q" ref={search} type="search" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={words.placeholder} />
          {q && <ul className="hits">{found.map(({ s, via }) => <li key={s.id}><button type="button" onClick={() => go(s.id)}>{s.title}{via && <small>includes {via}</small>}</button></li>)}{found.length === 0 && <li><p>No match. Try fewer letters.</p></li>}</ul>}
        </div>
        {show && <section aria-label={`Selected ${words.what}`} className="picked" key={show.id} data-show={show.id}>
          <Cover show={show} page={page} hidden={map.hidden} real={cover(show.id)} />
          <h2>{show.title}</h2>
          {show.text && <p className="about">{show.text}</p>}
          {show.page && <p className="from">From <a href={`https://en.wikipedia.org/wiki/${encodeURIComponent(show.page.replace(/ /g, "_"))}`}>Wikipedia</a>, shortened, <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></p>}
          {show.facts && <p className="themes">{show.facts}</p>}
          <p className="themes">{[...show.genres.slice(0, 3), ...show.tags.filter((t) => !map.hidden.includes(t)).slice(0, 3)].join(", ")}</p>
          {show.read && <WhereToRead page={page} read={show.read} />}
          <div className="acts"><button type="button" className="add" aria-pressed={picks.includes(show.id)} disabled={!picks.includes(show.id) && full} onClick={() => { if (!picks.includes(show.id)) galaxy.current?.home(); toggle(show.id); }}><Star />{picks.includes(show.id) ? "Remove favourite" : full ? "Ten is the limit" : "Add favourite"}</button>
            {!picks.includes(show.id) && <button type="button" className="cross" aria-pressed={who.seen.includes(show.id)} onClick={() => see(show.id)}>{who.seen.includes(show.id) ? words.unseen : mine ? words.seen : `${who.name} has ${page === "anime" ? "seen" : "read"} it`}</button>}
            {!picks.includes(show.id) && <button type="button" className="cross" aria-pressed={!!who.not?.includes(show.id)} onClick={() => refuse(show.id)}>{who.not?.includes(show.id) ? "Give it another chance" : mine ? words.notMine : `Not for ${who.name}`}</button>}
            <button type="button" className="cross" onClick={() => routeTo(show.id)}>{picks.includes(show.id) ? "Route from here" : "Route to here"}</button>
            {show.twin && <button type="button" className="cross" onClick={() => onOpen(words.other, show.id)}>{words.cross}</button>}
            {tracked && !following.includes(show.id) && <button type="button" className="cross" onClick={() => shield.track(show.id)}>Track in Spoiler Shield</button>}</div>
          {shield.failed === show.id && <p role="alert" className="themes">Spoiler Shield couldn't add that. AniList may be busy, so try again in a minute.</p>}
        </section>}
        {watching.length > 0 && <Watching shows={watching} onStep={shield.watched} onGo={go} />}
        {picks.length === 0 && <section><h2>{mine ? words.start : `${who.name}'s ${words.theirs}`}</h2><p>{mine ? "Tap a few you love, or search for others. They'll join up on the chart." : `Tap a few ${who.name} loves, or search for others.`}</p>
          {carry.length > 0 && <button type="button" className="carry" onClick={() => change(0, (p) => ({ ...p, picks: carry.slice(0, LIMIT) }))}>Use my {words.other} favourites</button>}
          <ul className="stars">{chips.map((s) => <li key={s.id}><button type="button" onClick={() => { toggle(s.id); setSelected(null); }}><Star />{s.title}</button></li>)}</ul></section>}
        {picks.length > 0 && <section style={{ ["--who" as string]: colours[active] }}><h2>{mine ? words.yours : `${who.name}'s ${words.theirs}`}</h2><p>Mostly {list.format(mostly)}{who.seen.length > 0 && `. ${who.seen.length.toLocaleString("en-GB")} more ${page === "anime" ? "seen" : "read"}`}</p>
          <ul className="stars">{picks.map((id) => <li key={id}><button type="button" className="own" onClick={() => go(id)}><Star />{byId.get(id)!.title}</button></li>)}</ul>
          {picks.length < 3 && <><p className="more">Add a couple more and the suggestions get better.</p><ul className="stars">{chips.map((s) => <li key={s.id}><button type="button" onClick={() => { toggle(s.id); setSelected(null); }}><Star />{s.title}</button></li>)}</ul></>}</section>}
        <section><RouteFinder page={page} shows={map.shows} byId={byId} ends={ends} stops={stops} known={who} open={routing} onOpen={(open) => { setRouting(open); if (open && ends.from === null && picks[0]) setEnds({ ...ends, from: picks[0] }); }} onEnds={(e) => { setEnds(e); if (e.from === null && e.to === null) galaxy.current?.home(); }} onGo={go} />
          {picks.length > 0 && <TasteCard page={page} map={map} picks={picks} look={words.look} facts={card} open={carding} onOpen={setCarding} />}</section>
        {scoringFailed && anyone && <p role="alert" className="note">Suggestions didn't load. Refresh to try again.</p>}
        {anyone && !scoringFailed && <section className="next"><h2>{words.next}</h2>{group && <p>For {list.format(names)}. Nobody has {page === "anime" ? "seen" : "read"} these.</p>}
          {turned.length > 0 && <p className="turned">Keeping away from {list.format([...turned.slice(-2).reverse().map((id) => byId.get(id)!.title), ...(turned.length > 2 ? [`${turned.length - 2} more`] : [])])}. <button type="button" className="inline" onClick={() => change(active, (p) => ({ ...p, not: [] }))}>Forget {turned.length > 1 ? "those" : "that"}</button></p>}
          <Tune page={page} filter={filter} surprise={surprise} covers={real} onFilter={setFilter} onSurprise={setSurprise} onCovers={(on) => { flag("taste-map-covers", true, on); setReal(on); }} />
          {recs.length === 0 && narrowed && <p className="none">Nothing fits those choices. <button type="button" className="inline" onClick={() => setFilter(EVERYTHING)}>Clear them</button></p>}
          <ol>{recs.map((r) => { const s = byId.get(r.id)!; return <li key={r.id}>
            <Cover show={s} page={page} hidden={map.hidden} real={cover(r.id)} />
            <button type="button" className="title" onClick={() => go(r.id)}>{s.title}</button>
            {s.text && <p className="about">{s.text}</p>}
            <p className="why">{why(r)}</p>
            <div className="said"><button type="button" className="quiet" aria-label={`${words.pastSeen}: ${s.title}`} onClick={() => see(r.id)}>{words.pastSeen}</button><button type="button" className="quiet" aria-label={`${mine ? words.notMine : `Not for ${who.name}`}: ${s.title}`} onClick={() => refuse(r.id)}>{mine ? words.notMine : `Not for ${who.name}`}</button></div></li>; })}</ol></section>}
        <Company page={page} words={words} party={party} together={together} colours={colours} shows={byId} onGo={go} openShare={openShare}
          onAdd={(p, pickNow) => { setParty((all) => [...all, p].slice(0, MOST_FRIENDS + 1)); if (pickNow) { const i = party.length; setTimeout(() => pickFor(i)); } }}
          onRemove={(i) => { setParty((all) => all.filter((_, k) => k !== i)); setActive(0); }} />
        <section><BringList page={page} words={words} shows={map.shows} loadIds={loadIds} onList={bring} />
          {party[0]!.seen.length > 0 && <p className="hint">{party[0]!.seen.length.toLocaleString("en-GB")} marked as {page === "anime" ? "seen" : "read"}. <button type="button" className="inline" onClick={() => change(0, (p) => you(p.picks, [], p.not))}>Clear them</button></p>}</section>
        {party[0]!.picks.length > 0 && !SOLO && <section><button type="button" className="share" onClick={() => void makeLink()}>Create share link</button><p role="status" className="link">{/^http/.test(share) ? <a href={share}>{share}</a> : share}</p></section>}
        {map.credit && <p className="credit">{map.shows.length.toLocaleString("en-GB")} {page === "anime" ? "anime" : "manga, manhwa and manhua. Most themes and all anime details come"} from <a href={map.credit.url}>{map.credit.name}</a>, {map.credit.licence}, begun by manami-project. {page === "anime" ? "One entry per series. Search finds sequels and films too." : "Creators, start years and descriptions were written for this page from general knowledge, so expect the odd mistake."} {real ? <>Covers come from <a href="https://anilist.co" target="_blank" rel="noreferrer">AniList</a> and belong to their publishers. Where one is missing, it's drawn from the title's themes.</> : "Covers are drawn from each title's themes."}{fans && <> "Fans also liked" comes from the ratings of {fans.people.toLocaleString("en-GB")} {fans.who ?? "MyAnimeList users"}, up to {fans.until}{fans.from && <>, in the <a href={fans.from.url} target="_blank" rel="noreferrer">{fans.from.name}</a> (<a href={fans.from.licenceUrl} target="_blank" rel="noreferrer">{fans.from.licence}</a>)</>}.</>}</p>}
      </main>
    </div>);
}
export type { Together };
