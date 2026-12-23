import { useEffect, useMemo, useRef, useState } from "react";
import type { MapShow } from "./map";
import { timeline } from "./timeline";

/** Plays the chart from its first years to now, or stops at any year you drag to. Closing it, or taking it off the page, brings every show back. */
export function Years({ shows, onYear }: { shows: MapShow[]; onYear: (year: number | null, covered: number) => void }) {
  const line = useMemo(() => timeline(shows), [shows]), [year, setYear] = useState<number | null>(null), [playing, setPlaying] = useState(false), bar = useRef<HTMLDivElement>(null), used = useRef(false);
  useEffect(() => { onYear(year, bar.current?.offsetHeight ?? 0); }, [year, onYear]);
  useEffect(() => {
    if (!playing || year === null || !line) return;
    if (year >= line.last) { setPlaying(false); return; }
    const next = setTimeout(() => setYear(year + 1), 190);
    return () => clearTimeout(next);
  }, [playing, year, line]);
  if (!line) return null;
  if (year === null) return <button type="button" className="when" autoFocus={used.current} onClick={() => { used.current = true; setYear(line.first); setPlaying(true); }}>Play the years</button>;
  const count = `${line.by(year).toLocaleString("en-GB")} shows`;
  return (
    <div ref={bar} className="years" role="group" aria-label="The chart through the years">
      <button type="button" className="play" autoFocus aria-label={playing ? "Pause" : "Play"} onClick={() => { if (!playing && year >= line.last) setYear(line.first); setPlaying(!playing); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={playing ? "M6 4h4v16H6ZM14 4h4v16h-4Z" : "M7 3.5 20 12 7 20.5Z"} /></svg></button>
      <p aria-hidden="true"><b>{year}</b><small>{count}</small></p>
      <input type="range" min={line.first} max={line.last} value={year} aria-label="Year" aria-valuetext={`${year}, ${count}`} onChange={(e) => { setPlaying(false); setYear(Number(e.target.value)); }} />
      <button type="button" className="shut" onClick={() => { setPlaying(false); setYear(null); }}>Close</button>
    </div>);
}
