import { useCallback, useEffect, useState } from "react";

/** The other half of "one shared list": talks to the Spoiler Shield extension, when it's installed and this page runs at an address it knows. */
export type Tracked = { id: number; title: string; season: number; episode: number; progress: number; out: number | null; done: boolean; chapter: number };
const isTracked = (v: unknown): v is Tracked => { const s = v as Tracked | null; return typeof s === "object" && s !== null && Number.isSafeInteger(s.id) && typeof s.title === "string" && Number.isSafeInteger(s.episode) && Number.isSafeInteger(s.season) && typeof s.done === "boolean"; };

export function useShield(on: boolean) {
  const [shows, setShows] = useState<Tracked[] | null>(null);      // null until the extension answers
  const [failed, setFailed] = useState<number | null>(null);
  const say = useCallback((message: object) => window.postMessage({ to: "spoiler-shield", ...message }, location.origin), []);
  useEffect(() => {
    if (!on) return;
    const hear = (e: MessageEvent) => {
      if (e.source !== window || e.origin !== location.origin || e.data?.from !== "spoiler-shield") return;
      if (e.data.type === "list" && Array.isArray(e.data.shows)) setShows(e.data.shows.filter(isTracked).slice(0, 500));
      if (e.data.type === "tracked") setFailed(e.data.ok === true ? null : Number(e.data.id));
    };
    window.addEventListener("message", hear);
    say({ type: "list" });
    return () => window.removeEventListener("message", hear);
  }, [on, say]);
  return { shows, failed, watched: (id: number, by: 1 | -1) => say({ type: "watched", id, by }), track: (id: number) => { setFailed(null); say({ type: "track", id }); } };
}
