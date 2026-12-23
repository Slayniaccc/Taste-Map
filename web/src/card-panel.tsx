import { useEffect, useRef, useState } from "react";
import { drawCard, type CardFacts } from "./card";
import type { Page } from "./code";
import { joinUp, type Look } from "./galaxy";
import type { BaseMap } from "./map";

/** Shows the picture and offers to save or send it. It's drawn again whenever the favourites or the name change. */
export function TasteCard({ page, map, picks, look, facts, open, onOpen }: { page: Page; map: BaseMap; picks: number[]; look: Look; facts: (name: string) => CardFacts; open: boolean; onOpen: (open: boolean) => void }) {
  const [name, setName] = useState(""), [picture, setPicture] = useState<{ url: string; file: File } | null>(null), canvas = useRef<HTMLCanvasElement | null>(null);
  const words = facts(name.trim()), key = JSON.stringify([picks, words]);
  useEffect(() => {
    if (!open || picks.length === 0) return;
    let gone = false; const wait = setTimeout(async () => {
      const style = getComputedStyle(document.documentElement), read = (v: string) => style.getPropertyValue(v).trim(), c = (canvas.current ??= document.createElement("canvas"));
      await drawCard(c, map.shows, map.clusters, picks, joinUp, look, words, { paper: read("--sheet"), ink: read("--navy"), soft: read("--soft") });
      const blob = await new Promise<Blob | null>((done) => c.toBlob(done, "image/png"));
      // On screen it's a data address, so pressing and holding the picture can save it too.
      if (!gone && blob) setPicture({ url: c.toDataURL("image/png"), file: new File([blob], `taste-map-${page}.png`, { type: "image/png" }) });
    }, 150);
    return () => { gone = true; clearTimeout(wait); };
  }, [open, key, map, look, page]);
  const send = picture && navigator.canShare?.({ files: [picture.file] });
  const keep = () => { if (!picture) return; const a = document.createElement("a"); a.href = URL.createObjectURL(picture.file); a.download = picture.file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10_000); };
  return (
    <details className="panel" id="card" open={open} onToggle={(e) => onOpen(e.currentTarget.open)}><summary>Make a taste card</summary><div>
      <p className="hint">A picture of your favourites to save or send. It's made on this device.</p>
      <div><label htmlFor="cardname">Your name (optional)</label><input id="cardname" maxLength={24} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} /></div>
      {picture ? <img className="tastecard" src={picture.url} width={1080} height={1350} alt={[words.title, words.mostly, words.more].filter(Boolean).join(". ")} /> : <p role="status">Drawing your card…</p>}
      {picture && <div className="acts"><button type="button" className="share" onClick={keep}>Save the picture</button>{send && <button type="button" className="share" onClick={() => void navigator.share({ files: [picture.file] }).catch(() => {})}>Send it</button>}</div>}
    </div></details>);
}
