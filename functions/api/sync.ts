import { reply, whoIs, type Env } from "../../server/auth";

interface Change {
  t: string;
  id: string;
  data: unknown;
  updatedAt: number;
  deleted: 0 | 1;
}
const TABLES = new Set(["tasks", "habits", "goals", "roadmap", "entries", "kv"]);
const ROWS_PER_INSERT = 14; // D1 allows 100 bound values per query; 7 per row

/** POST { since, changes }: saves your changes (newest wins), returns everything changed since `since`. */
export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  const owner = await whoIs(request, env);
  if (!owner) return reply({ error: "Sign in first" }, 401);
  let body: { since?: number; changes?: Change[] };
  try {
    body = await request.json();
  } catch {
    return reply({ error: "Bad request" }, 400);
  }
  const since = Math.max(0, Number(body.since) || 0);
  const changes = (Array.isArray(body.changes) ? body.changes : []).filter(
    (c) => c && TABLES.has(c.t) && typeof c.id === "string" && c.id.length < 200 && Number.isFinite(c.updatedAt),
  );
  if (changes.length > 5000) return reply({ error: "Too many changes at once" }, 413);

  let rev = (await env.DB.prepare("SELECT rev FROM counters WHERE owner = ?").bind(owner).first<number>("rev")) ?? 0;
  const stmts = [];
  for (let i = 0; i < changes.length; i += ROWS_PER_INSERT) {
    const chunk = changes.slice(i, i + ROWS_PER_INSERT);
    const values: unknown[] = [];
    for (const c of chunk) values.push(owner, c.t, c.id, JSON.stringify(c.data ?? {}), Math.round(c.updatedAt), c.deleted ? 1 : 0, ++rev);
    stmts.push(
      env.DB.prepare(
        `INSERT INTO records (owner, t, id, data, updated_at, deleted, rev) VALUES ${chunk.map(() => "(?,?,?,?,?,?,?)").join(",")}
         ON CONFLICT(owner, t, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at, deleted = excluded.deleted, rev = excluded.rev
         WHERE excluded.updated_at > records.updated_at`,
      ).bind(...values),
    );
  }
  if (stmts.length) {
    stmts.push(env.DB.prepare("INSERT INTO counters (owner, rev) VALUES (?, ?) ON CONFLICT(owner) DO UPDATE SET rev = MAX(counters.rev, excluded.rev)").bind(owner, rev));
    await env.DB.batch(stmts);
  }
  const rows = await env.DB.prepare(
    "SELECT t, id, data, updated_at, deleted, rev FROM records WHERE owner = ? AND rev > ? ORDER BY rev LIMIT 10000",
  ).bind(owner, since).all<{ t: string; id: string; data: string; updated_at: number; deleted: number; rev: number }>();
  const out = rows.results.map((r) => ({ t: r.t, id: r.id, data: JSON.parse(r.data), updatedAt: r.updated_at, deleted: r.deleted ? 1 : 0 }));
  const top = rows.results.reduce((m, r) => Math.max(m, r.rev), rev);
  return reply({ rev: Math.max(top, since), email: owner, changes: out });
};
