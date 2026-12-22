import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import express, { type ErrorRequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { ShareSnapshot } from "./share";

const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;
const sha256 = (s: string) => createHash("sha256").update(s).digest();

export function openDb(path: string) {
  const db = new DatabaseSync(path);
  db.exec(`
    CREATE TABLE IF NOT EXISTS shares (
      id TEXT PRIMARY KEY, delete_key_hash BLOB NOT NULL, snapshot TEXT NOT NULL,
      created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS shares_expiry ON shares (expires_at);`);
  return db;
}

export function createApp({ db, now = Date.now, sharesPerHour = 10, trustProxy = 0, webRoot }: {
  db: DatabaseSync; now?: () => number; sharesPerHour?: number; trustProxy?: number; webRoot?: string;
}) {
  const app = express();
  app.set("trust proxy", trustProxy);          // number of proxies in front, or limits hit the wrong IP
  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"], connectSrc: ["'self'", "https://graphql.anilist.co"],             // list import and real covers
        imgSrc: ["'self'", "blob:", "data:", "https://s4.anilist.co"], workerSrc: ["'self'", "blob:"],
        objectSrc: ["'none'"], baseUri: ["'none'"], formAction: ["'self'"], frameAncestors: ["'none'"],
      },
    },
    referrerPolicy: { policy: "no-referrer" },
  }));

  const api = express.Router();
  api.use((_req, res, next) => { res.set({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex" }); next(); });

  const createLimit = rateLimit({
    windowMs: 60 * 60 * 1000, limit: sharesPerHour, standardHeaders: "draft-8", legacyHeaders: false,
    message: { error: "Too many shares. Try again later." },
  });

  api.post("/", createLimit, express.json({ limit: "100kb", strict: true }), (req, res) => {
    const parsed = ShareSnapshot.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "That map isn't valid." }); return; }
    const id = randomBytes(16).toString("base64url");
    const deleteKey = randomBytes(32).toString("base64url");
    const created = now(), expires = created + THIRTY_DAYS;
    db.prepare("INSERT INTO shares VALUES (?, ?, ?, ?, ?)").run(id, sha256(deleteKey), JSON.stringify(parsed.data), created, expires);
    res.status(201).json({ id, deleteKey, expiresAt: new Date(expires).toISOString() });
  });

  api.get("/:id", (req, res) => {
    const row = db.prepare("SELECT snapshot FROM shares WHERE id = ? AND expires_at > ?").get(req.params.id, now());
    if (!row) { res.status(404).json({ error: "This map has expired or was deleted." }); return; }
    res.type("json").send(row.snapshot as string);
  });

  api.delete("/:id", (req, res) => {
    const row = db.prepare("SELECT delete_key_hash FROM shares WHERE id = ? AND expires_at > ?").get(req.params.id, now());
    const given = sha256(req.get("x-delete-key") ?? "");
    const stored = row ? Buffer.from(row.delete_key_hash as Uint8Array) : Buffer.alloc(32);
    if (!timingSafeEqual(given, stored) || !row) { res.status(404).json({ error: "This map has expired or was deleted." }); return; }
    db.prepare("DELETE FROM shares WHERE id = ?").run(req.params.id);
    res.status(204).end();
  });

  app.use("/api/shares", api);
  if (webRoot) {
    app.use(express.static(webRoot));
    app.get("/m/:id", (_req, res) => { res.set("X-Robots-Tag", "noindex").sendFile("index.html", { root: webRoot }); });
  }
  app.use((_req, res) => { res.status(404).json({ error: "Not found" }); });
  const onError: ErrorRequestHandler = (err, _req, res, next) => {
    if (res.headersSent) { next(err); return; }
    const status = typeof err?.status === "number" && err.status >= 400 && err.status < 500 ? err.status : 500;
    if (status === 500) console.error("Unexpected error:", err?.name);   // never the body or keys
    res.status(status).json({ error: status === 413 ? "That map is too large." : status === 500 ? "Something went wrong." : "Bad request." });
  };
  app.use(onError);
  return app;
}

export const deleteExpired = (db: DatabaseSync, now = Date.now()) =>
  db.prepare("DELETE FROM shares WHERE expires_at <= ?").run(now).changes;
