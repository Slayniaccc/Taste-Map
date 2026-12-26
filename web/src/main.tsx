import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app";
import type { Page } from "./code";
import { connect } from "./cover";
import { flag, loadParty, saveParty, you, type Party } from "./keep";
import { readMap, type BaseMap } from "./map";
import type { Person } from "./suggest";
import "./style.css";
import { LIMIT, PAGES, SOLO } from "./words";

type Shared = { kind?: Page; nickname: string; entries: { id: number; score: number }[] };
type Opening = { page: Page; parties: Record<Page, Party>; note: string; keep: boolean };
const wanted = (): Page => (location.hash === "#manga" ? "manga" : "anime");

/** Favourites carry a score of 100. Older links have none, and hold only favourites. */
async function openShare(id: string): Promise<{ page: Page; person: Person } | null> {
  const res = await fetch(`/api/shares/${id}`).catch(() => null);
  if (!res?.ok) return null;
  const s = (await res.json().catch(() => null)) as Shared | null;
  if (!s || !Array.isArray(s.entries)) return null;
  const best = s.entries.filter((e) => e.score === 100), picks = (best.length ? best : s.entries).map((e) => e.id).slice(0, LIMIT);
  return { page: s.kind === "manga" ? "manga" : "anime", person: { name: s.nickname, picks, seen: best.length ? s.entries.filter((e) => e.score !== 100).map((e) => e.id) : [] } };
}

/** What to open with: saved favourites, or the map behind a /m/<id> link. A missing or expired link still gives a working, empty map. */
async function opening(): Promise<Opening> {
  const mine = () => ({ anime: loadParty("anime"), manga: loadParty("manga") }), id = SOLO ? undefined : /^\/m\/([\w-]{22})$/.exec(location.pathname)?.[1];
  if (!id) return { page: wanted(), parties: mine(), note: "", keep: true };
  const empty = { anime: [you()], manga: [you()] }, shared = await openShare(id);
  if (!shared) return { page: wanted(), parties: empty, note: "This map has expired or was deleted. Make your own below.", keep: false };
  return { page: shared.page, parties: { ...empty, [shared.page]: [you(shared.person.picks, shared.person.seen)] }, note: `${shared.person.name}'s map`, keep: false };   // looking at someone's map never replaces your own
}

/** Each chart is fetched the first time it's opened, then kept. */
const charts = new Map<Page, Promise<BaseMap>>();
function chart(page: Page): Promise<BaseMap> {
  let c = charts.get(page);
  if (!c) {
    c = fetch(`${import.meta.env.BASE_URL}${PAGES[page].file}`).then(async (res) => { if (!res.ok) throw new Error(`Map request failed: ${res.status}`); return readMap(await res.json()); });
    c.catch(() => charts.delete(page));
    charts.set(page, c);
  }
  return c;
}

/** Holds both pages: which one is open, and who has picked what on each. */
function Pages({ first }: { first: Opening }) {
  const [at, setAt] = useState<{ page: Page; focus: number | null }>({ page: first.page, focus: null });
  const [loaded, setLoaded] = useState<Partial<Record<Page, BaseMap>>>({});
  const [failed, setFailed] = useState(false);
  const parties = useRef(first.parties), { page, focus } = at, map = loaded[page];
  const open = useCallback((next: Page, id?: number) => { setAt((was) => (was.page === next ? was : { page: next, focus: id ?? null })); if (wanted() !== next) location.hash = next; }, []);
  const keep = useCallback((p: Party) => { parties.current = { ...parties.current, [page]: p }; if (first.keep) saveParty(page, p); }, [page, first.keep]);
  useEffect(() => { const turn = () => open(wanted()); addEventListener("hashchange", turn); return () => removeEventListener("hashchange", turn); }, [open]);
  useLayoutEffect(() => { document.documentElement.dataset.page = page; document.title = PAGES[page].title; setFailed(false); chart(page).then((m) => setLoaded((l) => ({ ...l, [page]: m })), () => setFailed(true)); }, [page]);
  if (!map) return failed ? <p className="wait" role="alert">The chart didn't load. Refresh to try again.</p> : <p className="wait">Loading the {page} chart…</p>;
  const known = new Set(map.shows.map((s) => s.id)), here = (ids: number[]) => ids.filter((x) => known.has(x));
  return <App key={page} page={page} map={map} focus={focus} note={page === first.page ? first.note : ""} start={parties.current[page].map((p) => ({ ...p, picks: here(p.picks), seen: here(p.seen), not: here(p.not ?? []) }))} elsewhere={parties.current[PAGES[page].other][0]!.picks} onParty={keep} onOpen={open} openShare={openShare} />;
}

const root = createRoot(document.getElementById("root")!);
document.documentElement.dataset.page = wanted();
if (flag("taste-map-covers", true)) connect();
opening().then((first) => root.render(<Pages first={first} />), () => root.render(<p className="wait" role="alert">The chart didn't load. Refresh to try again.</p>));
