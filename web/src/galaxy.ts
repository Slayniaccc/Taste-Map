import "pixi.js/unsafe-eval";                       // lets PixiJS run without 'unsafe-eval' in the security policy
import { Application, Container, Graphics, Sprite, Text, Texture } from "pixi.js";
import type { BaseMap } from "./map";

export type Look = { sky: number; ink: number; people: number[]; hint: number; ring: number; tints: number[]; font: string; labelSize: number; resting: number; dimmed: number; dot: number; edge: "ticks" | "speed" };
/** Anime: a printed star chart. Indigo sky, pale ink, one tint per region. Gold is always you. */
export const NIGHT: Look = { sky: 0x1c2f86, ink: 0xdfe7ff, people: [0xffc83d, 0xff8d7a, 0x6fe3c1, 0xd9a6ff, 0x7cc4ff, 0xffffff], hint: 0xffffff, ring: 0xffffff, font: "Zen Antique", labelSize: 21, resting: 0.92, dimmed: 0.42, dot: 1, edge: "ticks",
  tints: [0xffb59e, 0xc9b8ff, 0xa8e6c1, 0xff9fb0, 0x9fd4ff, 0xf6e3a1, 0xffb3dd, 0x9fe8e0, 0xffd2a6, 0xbfe89a, 0xd3d8ff, 0xf0b0ff, 0xf4f6ff, 0x9df0c8] };
/** Manga: a page from a weekly. Black ink on tinted newsprint, speed lines, and red for you. */
export const NEWSPRINT: Look = { sky: 0xb9e0cc, ink: 0x11211a, people: [0xd8202f, 0x1450c8, 0x9a4a00, 0x7a1fa2, 0x00695c, 0x11211a], hint: 0x11211a, ring: 0x11211a, font: "Reggae One", labelSize: 20, resting: 0.86, dimmed: 0.34, dot: 1.5, edge: "speed",
  tints: [0x1d5a43, 0x2b3f86, 0x7a2d6b, 0x8a4212, 0x11616e, 0x33333a, 0x5a4a12, 0x4c2f8c, 0x7c2536, 0x24592a, 0x1f4a78, 0x5b3a2a] };
const CELL = 0.05;
/** Joins points with the shortest set of lines, the way constellations are drawn. */
function joinUp<T extends { x: number; y: number }>(points: T[]): [T, T][] {
  const lines: [T, T][] = [], inside = points.slice(0, 1), outside = points.slice(1);
  while (outside.length) {
    let best: { d: number; from: T; i: number } | null = null;
    for (const from of inside) for (const [i, to] of outside.entries()) { const d = Math.hypot(from.x - to.x, from.y - to.y); if (!best || d < best.d) best = { d, from, i }; }
    const to = outside.splice(best!.i, 1)[0]!;
    lines.push([best!.from, to]); inside.push(to);
  }
  return lines;
}
/** Angle, where the line starts and how wide it gets. Fixed numbers, so the page looks the same each time. */
const SPEED = Array.from({ length: 150 }, (_, i): [number, number, number] => { const n = (k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); }; return [((i + n(1) * 0.8) / 150) * Math.PI * 2, 1.24 + n(2) * 0.26, 0.005 + n(3) * 0.022]; });
const cellOf = (x: number, y: number) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;

/** One person's favourites, joined up in their own colour. */
export type Group = { ids: number[]; color: number };
export type Galaxy = { light(groups: Group[], recommended: Set<number>): void; focus(id: number): void; home(): void; select(id: number | null): void; destroy(): void; at(id: number): { x: number; y: number } };

export async function createGalaxy(host: HTMLElement, map: BaseMap, onSelect: (id: number) => void, look: Look = NIGHT): Promise<Galaxy> {
  const { sky: SKY, ink: INK, tints: COLOURS } = look;
  await document.fonts.load(`22px "${look.font}"`).catch(() => {});       // canvas text needs the font ready first
  const app = new Application();
  await app.init({ resizeTo: host, background: SKY, antialias: true, resolution: Math.min(devicePixelRatio, 2), autoDensity: true, autoStart: false });
  host.append(app.canvas);
  app.canvas.setAttribute("aria-hidden", "true");   // the list view carries the same information

  const paint = (g: Graphics) => app.renderer.generateTexture({ target: g, resolution: 3 });
  const round: Texture = paint(new Graphics().circle(0, 0, 8).fill(0xffffff));
  const sparkle: Texture = paint(new Graphics().star(0, 0, 4, 16, 4.2).fill(0xffffff));
  const world = new Container({ sortableChildren: true });
  const plate = new Graphics(), lines = new Graphics(), mine = new Graphics(), labels = new Container();
  app.stage.addChild(plate, lines, mine, world, labels);

  const byId = new Map(map.shows.map((s) => [s.id, s]));
  const grid = new Map<string, number[]>();
  // The file is in order of popularity, so earlier shows are brighter stars.
  const stars = new Map(map.shows.map((s, i) => {
    const bright = i < 110, star = new Sprite({ texture: bright ? sparkle : round, anchor: 0.5, tint: COLOURS[s.cluster % COLOURS.length]! });
    world.addChild(star);
    const key = cellOf(s.x, s.y);
    grid.set(key, [...(grid.get(key) ?? []), s.id]);
    return [s.id, { star, bright, size: bright ? 0.42 - i * 0.0016 : 0.27 - 0.14 * (i / map.shows.length) }];
  }));
  const regions = map.clusters.map((c) => {
    const members = map.shows.filter((s) => s.cluster === c.id);
    const middle = members.filter((s) => Math.hypot(s.x - c.x, s.y - c.y) < 0.3);
    const t = new Text({ text: c.label, anchor: { x: 0.5, y: 1 }, resolution: Math.max(2, devicePixelRatio), style: { fill: INK, fontSize: look.labelSize, fontFamily: `"${look.font}", serif`, stroke: { color: SKY, width: 5 } } });
    labels.addChild(t);
    return { ...c, t, top: middle.map((s) => s.y).sort((a, b) => a - b)[Math.floor(middle.length * 0.12)] ?? c.y, figure: joinUp(middle.slice(0, 7)) };
  });

  let zoom = 1, cx = 0, cy = 0, selected: number | null = null, queued = false, frame = 0;
  let groups: Group[] = [], lit = new Map<number, number>(), hinted = new Set<number>();
  const unit = () => Math.min(app.screen.width, app.screen.height) * 0.42 * zoom;
  const toScreen = (x: number, y: number) => ({ x: app.screen.width / 2 + (x - cx) * unit(), y: app.screen.height / 2 + (y - cy) * unit() });

  function drawPlate() {
    const o = toScreen(0, 0), r = unit();
    plate.clear();
    for (const k of [0.4, 0.8, 1.2]) plate.circle(o.x, o.y, r * k).stroke({ width: 1, color: INK, alpha: 0.16 });
    for (let a = 0; a < 360; a += 30) { const c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180); plate.moveTo(o.x + c * r * 0.4, o.y + s * r * 0.4).lineTo(o.x + c * r * 1.2, o.y + s * r * 1.2).stroke({ width: 1, color: INK, alpha: 0.1 }); }
    if (look.edge === "speed") {                     // the focus lines manga draws round a big moment
      for (const [angle, from, wide] of SPEED) {
        const near = r * from, far = Math.max(r * 2.4, near + 1), c = Math.cos(angle), s = Math.sin(angle), w = r * wide;
        plate.poly([o.x + c * near, o.y + s * near, o.x + c * far - s * w, o.y + s * far + c * w, o.x + c * far + s * w, o.y + s * far - c * w]).fill({ color: INK, alpha: 0.88 });
      }
      return;
    }
    for (let a = 0; a < 360; a += 3) { const c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180), l = a % 15 ? 0.012 : 0.03; plate.moveTo(o.x + c * r * 1.2, o.y + s * r * 1.2).lineTo(o.x + c * r * (1.2 + l), o.y + s * r * (1.2 + l)).stroke({ width: 1, color: INK, alpha: 0.4 }); }
  }

  function draw() {
    queued = false;
    const chosen = lit.size > 0, small = Math.min(1, Math.max(0.62, Math.min(app.screen.width, app.screen.height) / 620));
    const grow = Math.min(2.4, 0.75 + zoom * 0.25) * small;
    host.dataset.moved = String(Math.abs(zoom - 1) > 0.02 || Math.hypot(cx, cy) > 0.02);
    drawPlate();
    lines.clear();
    for (const r of regions) for (const [a, b] of r.figure) { const p = toScreen(a.x, a.y), q = toScreen(b.x, b.y); lines.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke({ width: 1, color: INK, alpha: chosen ? 0.2 : 0.42 }); }
    for (const [id, { star, bright, size }] of stars) {
      const s = byId.get(id)!, p = toScreen(s.x, s.y), own = lit.has(id), hint = hinted.has(id);
      star.position.set(p.x, p.y);
      star.visible = p.x > -20 && p.y > -20 && p.x < app.screen.width + 20 && p.y < app.screen.height + 20;
      star.texture = bright || own || hint ? sparkle : round;
      star.tint = own ? lit.get(id)! : hint ? look.hint : COLOURS[s.cluster % COLOURS.length]!;
      star.alpha = own || hint ? 1 : chosen ? look.dimmed : look.resting;
      star.scale.set((own ? 0.95 : hint ? 0.38 + Math.min(0.24, (zoom - 1) * 0.12) : bright ? size : size * look.dot) * grow);
      star.zIndex = own ? 2 : hint ? 1 : 0;
    }
    mine.clear();
    const own = [...lit.keys()].map((id) => { const s = byId.get(id)!; return toScreen(s.x, s.y); });
    for (const { ids, color } of groups) for (const [a, b] of joinUp(ids.map((id) => { const s = byId.get(id)!; return toScreen(s.x, s.y); }))) mine.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 2, color });
    for (const { ids, color } of groups) for (const id of ids) if (lit.get(id) !== color) { const s = byId.get(id)!, p = toScreen(s.x, s.y); mine.circle(p.x, p.y, 8 * grow).stroke({ width: 2.5, color }); }   // shared with someone drawn first
    if (selected !== null) { const s = byId.get(selected)!, p = toScreen(s.x, s.y), r = 9 + 5 * grow; mine.circle(p.x, p.y, r).stroke({ width: 2, color: look.ring }); }

    const placed: { x: number; y: number; w: number; h: number }[] = own.map((p) => ({ ...p, w: 14, h: 14 }));   // never cover a favourite
    for (const n of regions) {                        // skip a name that would cover another or run off the edge
      n.t.scale.set(small < 1 ? 0.76 : 1);
      const p = toScreen(n.x, n.top), box = { x: p.x, y: p.y - 24, w: n.t.width / 2 + 6, h: n.t.height / 2 + 2 };
      n.t.position.set(p.x, p.y - 12);
      n.t.visible = zoom < 4 && box.x - box.w > 0 && box.x + box.w < app.screen.width && box.y - box.h > 0 && !placed.some((o) => Math.abs(o.x - box.x) < o.w + box.w && Math.abs(o.y - box.y) < o.h + box.h);
      if (n.t.visible) placed.push(box);
    }
    app.render();
  }
  const redraw = () => { if (!queued) { queued = true; frame = requestAnimationFrame(draw); } };   // draws only when something changed

  function nearest(sx: number, sy: number): number | null {
    const x = (sx - app.screen.width / 2) / unit() + cx, y = (sy - app.screen.height / 2) / unit() + cy, reach = 14 / unit();
    let best: number | null = null, distance = reach;
    const r = Math.ceil(reach / CELL), gx = Math.floor(x / CELL), gy = Math.floor(y / CELL);
    for (let i = gx - r; i <= gx + r; i++) for (let j = gy - r; j <= gy + r; j++) for (const id of grid.get(`${i},${j}`) ?? []) {
      const s = byId.get(id)!, d = Math.hypot(s.x - x, s.y - y);
      if (d < distance) { distance = d; best = id; }
    }
    return best;
  }
  function zoomAt(sx: number, sy: number, factor: number) {
    const next = Math.min(20, Math.max(0.6, zoom * factor)), dx = (sx - app.screen.width / 2) / unit(), dy = (sy - app.screen.height / 2) / unit(), ratio = zoom / next;
    cx += dx * (1 - ratio); cy += dy * (1 - ratio); zoom = next; redraw();
  }

  const c = app.canvas, pointers = new Map<number, { x: number; y: number }>();
  let moved = 0;
  c.style.touchAction = "none";
  c.addEventListener("wheel", (e) => { e.preventDefault(); zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
  c.addEventListener("pointerdown", (e) => { c.setPointerCapture(e.pointerId); pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY }); if (pointers.size === 1) moved = 0; });
  c.addEventListener("pointermove", (e) => {
    const was = pointers.get(e.pointerId);
    if (!was) { c.style.cursor = nearest(e.offsetX, e.offsetY) === null ? "grab" : "pointer"; return; }
    const now = { x: e.offsetX, y: e.offsetY }, other = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
    if (other) { const before = Math.hypot(was.x - other.x, was.y - other.y), after = Math.hypot(now.x - other.x, now.y - other.y); if (before > 0) zoomAt((now.x + other.x) / 2, (now.y + other.y) / 2, after / before); moved = 99; }
    else { cx -= (now.x - was.x) / unit(); cy -= (now.y - was.y) / unit(); moved += Math.hypot(now.x - was.x, now.y - was.y); redraw(); }
    pointers.set(e.pointerId, now);
  });
  const up = (e: PointerEvent) => { pointers.delete(e.pointerId); if (e.type === "pointerup" && moved < 5) { const id = nearest(e.offsetX, e.offsetY); if (id !== null) onSelect(id); } };
  c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up);
  app.renderer.on("resize", redraw);
  redraw();
  return {
    light(next, recommended) { groups = next; lit = new Map(next.flatMap((g) => g.ids.map((id): [number, number] => [id, g.color])).reverse()); hinted = recommended; redraw(); },
    select(id) { selected = id; redraw(); },
    focus(id) { const s = byId.get(id); if (s) { cx = s.x; cy = s.y; zoom = Math.max(zoom, 4); selected = id; redraw(); } },
    home() { cx = 0; cy = 0; zoom = 1; redraw(); },
    at(id) { const s = byId.get(id)!; return toScreen(s.x, s.y); },
    destroy() { cancelAnimationFrame(frame); queued = true; /* so nothing asks to draw again */ app.destroy(true, { children: true, texture: true }); },
  };
}
