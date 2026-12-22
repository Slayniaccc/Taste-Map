import type { Person } from "./suggest";

/** A friend's favourites as a short code to paste, so no server has to hold them. Looks like TM1.a.QWJkaQ.kgHk2wE.yAE */
export type Page = "anime" | "manga";
const MOST_PICKS = 10, MOST_SEEN = 3000;

const toText = (bytes: number[]) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const toBytes = (text: string) => [...atob(text.replace(/-/g, "+").replace(/_/g, "/"))].map((c) => c.charCodeAt(0));

function packNumbers(ids: number[]): string {
  const out: number[] = [];
  let last = 0;
  for (const id of ids) {
    let gap = id - last;
    last = id;
    while (gap > 127) { out.push((gap % 128) | 128); gap = Math.floor(gap / 128); }
    out.push(gap);
  }
  let text = "";
  for (let i = 0; i < out.length; i += 3000) text += toText(out.slice(i, i + 3000));     // 3000 is a multiple of 3, so the parts join up
  return text;
}
function unpackNumbers(text: string, most: number): number[] {
  const out: number[] = [];
  let gap = 0, scale = 1, last = 0;
  for (const byte of toBytes(text)) {
    gap += (byte & 127) * scale;
    scale *= 128;
    if (scale > 2 ** 42) throw new Error("bad number");
    if (byte < 128) { last += gap; out.push(last); gap = 0; scale = 1; if (out.length > most) throw new Error("too many"); }
  }
  return out;
}

export function toCode(page: Page, p: Person): string {
  const up = (ids: number[]) => [...new Set(ids)].sort((a, b) => a - b);
  return ["TM1", page[0], toText([...new TextEncoder().encode(p.name.slice(0, 24))]), packNumbers(up(p.picks.slice(0, MOST_PICKS))), packNumbers(up(p.seen.slice(0, MOST_SEEN)))].join(".");
}

/** Null for anything that isn't a whole, sensible code. Titles this copy doesn't know are dropped. */
export function fromCode(raw: string, known: { has(id: number): boolean }): { page: Page; person: Person } | null {
  const m = /^TM1\.([am])\.([\w-]*)\.([\w-]+)\.([\w-]*)$/.exec(raw.trim().replace(/\s+/g, ""));
  if (!m || raw.length > 20_000) return null;
  try {
    const name = new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(toBytes(m[2]!))).trim().slice(0, 24), read = (t: string, most: number) => unpackNumbers(t, most).filter((id) => known.has(id));
    return { page: m[1] === "a" ? "anime" : "manga", person: { name: name || "Friend", picks: read(m[3]!, MOST_PICKS), seen: read(m[4]!, MOST_SEEN) } };
  } catch { return null; }
}
