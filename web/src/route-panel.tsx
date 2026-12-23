import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import type { Page } from "./code";
import { find } from "./find";
import type { MapShow } from "./map";
import type { Stop } from "./route";
import { Star } from "./star";
import { list } from "./words";

export type Ends = { from: number | null; to: number | null };

/** A search box that holds one show. Typing looks for another, and leaving it puts the last one back. */
function PickShow({ label, shows, value, placeholder, onPick, wanted }: { label: string; shows: MapShow[]; value: MapShow | undefined; placeholder: string; onPick: (id: number) => void; wanted: boolean }) {
  const id = useId(), box = useRef<HTMLInputElement>(null), [text, setText] = useState<string | null>(null), q = useDeferredValue(text ?? ""), found = useMemo(() => find(shows, q, 5), [shows, q]);
  useEffect(() => { if (wanted) { box.current?.scrollIntoView({ block: "center" }); box.current?.focus({ preventScroll: true }); } }, [wanted]);
  return (
    <div className="find"><label htmlFor={id}>{label}</label>
      <input id={id} ref={box} type="search" autoComplete="off" placeholder={placeholder} value={text ?? value?.title ?? ""} onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onBlur={() => setText(null)} onKeyDown={(e) => { if (e.key === "Enter" && found[0]) { onPick(found[0].s.id); setText(null); } }} />
      {text && q && <ul className="hits" onMouseDown={(e) => e.preventDefault() /* keeps the box open until the tap lands */}>{found.map(({ s, via }) => <li key={s.id}><button type="button" onClick={() => { onPick(s.id); setText(null); }}>{s.title}{via && <small>includes {via}</small>}</button></li>)}{found.length === 0 && <li><p>No match. Try fewer letters.</p></li>}</ul>}
    </div>);
}

/** Two shows, and the stops that lead from one to the other. The same line is drawn on the chart. */
export function RouteFinder({ page, shows, byId, ends, stops, known, open, onOpen, onEnds, onGo }: { page: Page; shows: MapShow[]; byId: Map<number, MapShow>; ends: Ends; stops: Stop[] | null; known: { picks: number[]; seen: number[] }; open: boolean; onOpen: (open: boolean) => void; onEnds: (ends: Ends) => void; onGo: (id: number) => void }) {
  const from = ends.from === null ? undefined : byId.get(ends.from), to = ends.to === null ? undefined : byId.get(ends.to), both = from && to, thing = page === "anime" ? "show" : "manga", name = (id: number) => byId.get(id)!.title;
  const how = (s: Stop, i: number) => { const last = name(stops![i - 1]!.id), themes = list.format(s.themes.map((t) => t.toLowerCase())); return `${s.fans ? `Fans of ${last} also like this.` : `Close to ${last}.`}${themes ? ` In common: ${themes}.` : ""}`; };
  return (
    <details className="panel" id="route" open={open} onToggle={(e) => onOpen(e.currentTarget.open)}><summary>Find a route between two {page === "anime" ? "shows" : "manga"}</summary><div>
      <p className="hint">{page === "anime" ? "Each stop is something fans of the one before also like." : "Each stop is close to the one before."}</p>
      <PickShow label="From" shows={shows} value={from} placeholder={`A ${thing} you know`} wanted={open && !from} onPick={(id) => onEnds({ ...ends, from: id })} />
      <PickShow label="To" shows={shows} value={to} placeholder={`A ${thing} you're curious about`} wanted={open && !!from && !to} onPick={(id) => onEnds({ ...ends, to: id })} />
      {both && <div className="acts"><button type="button" className="inline" onClick={() => onEnds({ from: ends.to, to: ends.from })}>Swap them</button><button type="button" className="inline" onClick={() => onEnds({ from: null, to: null })}>Clear the route</button></div>}
      {both && from === to && <p role="status">That's the same {thing} twice.</p>}
      {both && from !== to && stops === null && <p role="status">There's no route between those two.</p>}
      {both && stops && stops.length > 1 && <ol className="stops" aria-label={`Route from ${from.title} to ${to.title}`}>{stops.map((s, i) => <li key={s.id}><Star /><button type="button" className="title" onClick={() => onGo(s.id)}>{name(s.id)}</button>{known.picks.includes(s.id) ? <small>Your favourite</small> : known.seen.includes(s.id) ? <small>{page === "anime" ? "Seen" : "Read"}</small> : null}{i > 0 && <p>{how(s, i)}</p>}</li>)}</ol>}
    </div></details>);
}
