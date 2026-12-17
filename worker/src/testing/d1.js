// A small stand-in for Cloudflare D1 over Node's built-in SQLite, for tests.
// Applies the real migrations, so tests run against the real schema.
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const MIGRATIONS = new URL('../../migrations/', import.meta.url);

export function createD1() {
  const db = new DatabaseSync(':memory:');
  for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) {
    db.exec(readFileSync(new URL(file, MIGRATIONS), 'utf8'));
  }
  const plain = (row) => (row ? { ...row } : null);
  const statement = (sql, params = []) => ({
    sql,
    bind: (...args) => statement(sql, args),
    first: async () => plain(db.prepare(sql).get(...params)),
    all: async () => ({ results: db.prepare(sql).all(...params).map(plain) }),
    run: async () => {
      const r = db.prepare(sql).run(...params);
      return { meta: { changes: Number(r.changes) } };
    },
  });
  return {
    raw: db,
    prepare: (sql) => statement(sql),
    // Like D1, a batch gives each statement's rows back (empty for writes).
    batch: async (stmts) => Promise.all(stmts.map((s) => (/^\s*select/i.test(s.sql) ? s.all() : s.run().then((r) => ({ results: [], ...r }))))),
  };
}
