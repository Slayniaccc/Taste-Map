import { SPEED, type Look } from "./galaxy";
import type { MapShow } from "./map";

/** A picture of someone's taste to save or send: their part of the chart, and a line or two about it. */
export type CardFacts = { title: string; mostly: string; more: string; credit: string };
type Point = { x: number; y: number };
export const WIDTH = 1080, HEIGHT = 1350;                      // 4 by 5, which phones and social apps show without cropping

/** What someone's favourites have in common. Rarer things say more, and a stray theme, one that only a single tag gave, counts for little. */
export function inCommon(mine: MapShow[], shows: MapShow[], hidden: string[], most = 3): string[] {
  const seenIn = new Map<string, number>(), sum = new Map<string, { weight: number; shows: number }>();
  for (const s of shows) for (const t of [...s.tags, ...s.genres]) seenIn.set(t, (seenIn.get(t) ?? 0) + 1);
  const count = (t: string, weight: number) => { const r = sum.get(t) ?? { weight: 0, shows: 0 }; r.weight += weight; r.shows++; sum.set(t, r); };
  for (const s of mine) { s.tags.forEach((t, i) => { if (!hidden.includes(t)) count(t, i < s.firm ? 1 : 0.3); }); for (const t of s.genres) count(t, 1); }
  const shared = [...sum].filter(([, r]) => r.shows > 1), from = shared.length ? shared : [...sum];
  return from.map(([t, r]): [string, number] => [t, r.weight * Math.sqrt(Math.log(1 + shows.length / seenIn.get(t)!))]).sort((a, b) => b[1] - a[1]).map(([t]) => t.toLowerCase())
    .reduce<string[]>((said, t) => (said.length < most && !said.some((o) => o.includes(t) || t.includes(o)) ? [...said, t] : said), []);      // "sports" and "team sports" say the same thing
}

/** The favourite that the fewest people in the ratings liked, and how few. Shows they never rated don't count. */
export function rarest(picks: number[], fans: { people: number; of: (id: number) => number | undefined }): { id: number; oneIn: number } | null {
  const counted = picks.flatMap((id) => { const n = fans.of(id); return n ? [{ id, n }] : []; }).sort((a, b) => a.n - b.n)[0];
  return counted && picks.length > 1 ? { id: counted.id, oneIn: Math.round(fans.people / counted.n) } : null;
}

/** Puts a group of points in the middle of a box, as large as fits. Close-up is limited, so two neighbours don't fill the sky on their own. */
export function frame(points: Point[], wide: number, high: number, margin = 0.2): (p: Point) => Point {
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y), mid = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2, span = (v: number[]) => Math.max(...v) - Math.min(...v);
  const cx = points.length ? mid(xs) : 0, cy = points.length ? mid(ys) : 0;
  const scale = Math.min(1300, Math.max(330, Math.min((wide * (1 - 2 * margin)) / Math.max(0.01, span(xs)), (high * (1 - 2 * margin)) / Math.max(0.01, span(ys)))));
  return (p) => ({ x: wide / 2 + (p.x - cx) * scale, y: high / 2 + (p.y - cy) * scale });
}

type Box = { x: number; y: number; w: number; h: number };       // the middle, and half the size
/** The first place beside a star where its name covers nothing and stays on the picture. */
export function spotFor(p: Point, w: number, h: number, taken: Box[], wide: number, high: number, gap = 26): Box | null {
  const around = [[gap + w, 0], [-gap - w, 0], [0, -gap - h], [0, gap + h], [gap + w, -h * 1.4], [gap + w, h * 1.4], [-gap - w, -h * 1.4], [-gap - w, h * 1.4]];
  for (const [dx, dy] of around) { const b = { x: p.x + dx!, y: p.y + dy!, w, h }; if (b.x - w > 24 && b.x + w < wide - 24 && b.y - h > 24 && b.y + h < high - 24 && !taken.some((t) => Math.abs(t.x - b.x) < t.w + b.w && Math.abs(t.y - b.y) < t.h + b.h)) return b; }
  return null;
}

/** Breaks text into lines that fit, and ends a line that would run past the last one with an ellipsis. */
export function wrap(text: string, width: number, most: number, measure: (t: string) => number): string[] {
  const lines: string[] = [""];
  for (const word of text.split(/\s+/)) {
    const line = lines.at(-1)!, longer = line ? `${line} ${word}` : word;
    if (!line || measure(longer) <= width) lines[lines.length - 1] = longer;
    else if (lines.length < most) lines.push(word);
    else { let cut = line; while (cut && measure(`${cut}…`) > width) cut = cut.slice(0, -1).trimEnd(); lines[lines.length - 1] = `${cut}…`; break; }
  }
  return lines;
}

const css = (c: number) => `#${c.toString(16).padStart(6, "0")}`;
const sparkle = (g: CanvasRenderingContext2D, { x, y }: Point, r: number) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 - Math.PI / 2, d = i % 2 ? r * 0.27 : r; g.lineTo(x + d * Math.cos(a), y + d * Math.sin(a)); } g.closePath(); };

/** Draws the card. Everything comes from the chart that's already loaded, so nothing leaves the browser. */
export async function drawCard(canvas: HTMLCanvasElement, shows: MapShow[], clusters: { id: number; label: string; x: number; y: number }[], picks: number[], joined: (points: (Point & { id: number })[]) => [Point, Point][], look: Look, facts: CardFacts, sheet: { paper: string; ink: string; soft: string }): Promise<void> {
  const body = '"M PLUS 1 Variable", system-ui, sans-serif', title = `"${look.font}", serif`;
  await Promise.all([document.fonts.load(`40px "${look.font}"`), document.fonts.load(`600 30px ${body}`)]).catch(() => {});
  canvas.width = WIDTH; canvas.height = HEIGHT;
  const g = canvas.getContext("2d")!, left = 64, room = WIDTH - 2 * left, measure = (t: string) => g.measureText(t).width;

  // The words come first, because the sky gets whatever room they leave.
  const lines: { text: string; font: string; fill: string; y: number }[] = [];
  let px = 80, y = 112;
  do g.font = `${px}px ${title}`; while (measure(facts.title) > room && (px -= 2) > 44);
  lines.push({ text: facts.title, font: g.font, fill: sheet.ink, y });
  y += 62;
  for (const [text, font, fill] of [[facts.mostly, `600 36px ${body}`, sheet.ink], [facts.more, `450 34px ${body}`, sheet.soft]] as const) { if (!text) continue; g.font = font; for (const line of wrap(text, room, 2, measure)) { lines.push({ text: line, font, fill, y }); y += 47; } y += 5; }
  g.font = `450 19px ${body}`; y += 18;
  for (const line of wrap(facts.credit, room, 2, measure)) { lines.push({ text: line, font: g.font, fill: sheet.soft, y }); y += 26; }
  const SKY = HEIGHT - y - 14;

  const byId = new Map(shows.map((s) => [s.id, s])), mine = picks.map((id) => byId.get(id)!), at = frame(mine, WIDTH, SKY), ink = css(look.ink), gold = css(look.people[0]!), sky = css(look.sky);
  g.fillStyle = sky; g.fillRect(0, 0, WIDTH, SKY);
  g.save(); g.beginPath(); g.rect(0, 0, WIDTH, SKY); g.clip();

  // The chart's own rings and spokes, so the card is a piece of the same sky.
  const o = at({ x: 0, y: 0 }), unit = at({ x: 1, y: 0 }).x - o.x;
  g.strokeStyle = ink; g.lineWidth = 1.5; g.globalAlpha = 0.18;
  for (const k of [0.4, 0.8, 1.2]) { g.beginPath(); g.arc(o.x, o.y, unit * k, 0, Math.PI * 2); g.stroke(); }
  g.globalAlpha = 0.11;
  for (let a = 0; a < 360; a += 30) { const c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180); g.beginPath(); g.moveTo(o.x + c * unit * 0.4, o.y + s * unit * 0.4); g.lineTo(o.x + c * unit * 1.2, o.y + s * unit * 1.2); g.stroke(); }
  if (look.edge === "speed") { g.globalAlpha = 0.88; g.fillStyle = ink; for (const [angle, from, wide] of SPEED) { const c = Math.cos(angle), s = Math.sin(angle), far = unit * 4, w = unit * wide * 1.6; g.beginPath(); g.moveTo(o.x + c * unit * from, o.y + s * unit * from); g.lineTo(o.x + c * far - s * w, o.y + s * far + c * w); g.lineTo(o.x + c * far + s * w, o.y + s * far - c * w); g.closePath(); g.fill(); } }
  const size = Math.min(2.4, Math.max(1, unit / 420));
  shows.forEach((s, i) => { const p = at(s); if (p.x < -20 || p.y < -20 || p.x > WIDTH + 20 || p.y > SKY + 20) return; g.fillStyle = css(look.tints[s.cluster % look.tints.length]!); g.globalAlpha = i < 110 ? 0.75 : 0.5; if (i < 110) sparkle(g, p, 9 * size); else { g.beginPath(); g.arc(p.x, p.y, (3.4 - 1.7 * (i / shows.length)) * size * look.dot * 0.8, 0, Math.PI * 2); } g.fill(); });

  const points = mine.map((s) => ({ id: s.id, ...at(s) })), taken: Box[] = points.map((p) => ({ x: p.x, y: p.y, w: 24, h: 24 }));
  g.globalAlpha = 1; g.strokeStyle = gold; g.lineWidth = 5; g.lineCap = "round";
  for (const [a, b] of joined(points)) { g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }
  for (const p of points) { sparkle(g, p, 34); g.fillStyle = gold; g.fill(); }

  const write = (text: string, x: number, y: number, fill: string) => { g.lineJoin = "round"; g.strokeStyle = sky; g.lineWidth = 9; g.strokeText(text, x, y); g.fillStyle = fill; g.fillText(text, x, y); };
  g.textAlign = "center"; g.textBaseline = "middle";
  g.font = `34px ${title}`;
  for (const p of [...points].sort((a, b) => a.y - b.y)) { const whole = byId.get(p.id)!.title, name = measure(whole) <= 330 ? whole : wrap(whole.split(/: | [-–] /)[0]!, 330, 1, measure)[0]!, spot = spotFor(p, measure(name) / 2 + 6, 20, taken, WIDTH, SKY); if (spot) { taken.push(spot); write(name, spot.x, spot.y, css(look.ring)); } }
  g.font = `28px ${title}`; g.globalAlpha = 0.75;
  for (const c of clusters) { const p = at(c), b = { ...p, w: measure(c.label) / 2 + 10, h: 20 }; if (b.x - b.w > 20 && b.x + b.w < WIDTH - 20 && b.y > 40 && b.y < SKY - 40 && !taken.some((t) => Math.abs(t.x - b.x) < t.w + b.w && Math.abs(t.y - b.y) < t.h + b.h)) { taken.push(b); write(c.label, p.x, p.y, ink); } }
  g.restore();

  g.fillStyle = sheet.paper; g.fillRect(0, SKY, WIDTH, HEIGHT - SKY);
  g.textAlign = "left"; g.textBaseline = "alphabetic";
  for (const l of lines) { g.font = l.font; g.fillStyle = l.fill; g.fillText(l.text, left, SKY + l.y); }
}
