import { DatabaseSync } from 'node:sqlite';

/**
 * Test stand-in for expo-sqlite backed by a REAL SQLite (node:sqlite). Every call hops
 * through the event loop like the native module does, and withTransactionAsync is the
 * same BEGIN / task / COMMIT-or-ROLLBACK as expo-sqlite's, including its documented
 * weakness: other calls on the connection can land inside an open transaction.
 */
export function createFakeExpoSqlite() {
  const files = new Map<string, DatabaseSync>();
  const hop = () => new Promise<void>((r) => setImmediate(r));
  const open = (name: string) => {
    let raw = files.get(name);
    if (!raw) files.set(name, (raw = new DatabaseSync(':memory:')));
    const db = raw;
    const api = {
      async execAsync(sql: string) {
        await hop();
        db.exec(sql);
      },
      async runAsync(sql: string, ...args: (string | number | null)[]) {
        await hop();
        db.prepare(sql).run(...args);
      },
      async getAllAsync(sql: string, ...args: (string | number | null)[]) {
        await hop();
        return db.prepare(sql).all(...args);
      },
      async getFirstAsync(sql: string, ...args: (string | number | null)[]) {
        await hop();
        return db.prepare(sql).get(...args) ?? null;
      },
      async withTransactionAsync(task: () => Promise<void>) {
        try {
          await api.execAsync('BEGIN');
          await task();
          await api.execAsync('COMMIT');
        } catch (e) {
          await api.execAsync('ROLLBACK');
          throw e;
        }
      },
    };
    return api;
  };
  return { openDatabaseAsync: async (name: string) => open(name) };
}
