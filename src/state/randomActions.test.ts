import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CollectionRef } from '../collections';
import type { MediaItem } from '../media/types';
import { createFakeExpoSqlite } from '../testing/fakeExpoSqlite';

/**
 * Random use of the real stores on a real SQLite database. Actions are started without
 * waiting for the previous ones, at any moment of a scan, a refresh or a delete; photos vanish
 * and come back; the app is killed. A separate notebook writes down what the person chose last
 * for every photo. Two things must always hold:
 *   1. every photo handed to the iOS delete was last chosen for deletion,
 *   2. when everything has settled, the queue is exactly what was last chosen.
 */
const RUNS = Number(process.env.FUZZ_RUNS ?? 400);
const FIRST = Number(process.env.FUZZ_SEED ?? 1);

const h = vi.hoisted(() => ({
  sqlite: null as unknown as ReturnType<typeof import('../testing/fakeExpoSqlite').createFakeExpoSqlite>,
  photos: new Map<string, MediaItem>(),
  life: 0,
  rnd: (): number => 0,
  onDelete: (_ids: string[]): 'yes' | 'cancel' | 'part' => 'cancel',
  dialog: false,
  deleted: (_ids: string[]) => undefined as void,
}));
const ticks = async (n: number) => {
  for (let i = 0; i < n; i++) await new Promise<void>((r) => setImmediate(r));
};
/** Native work: takes a random while, and never returns to a process that was killed. */
const native = async (max = 6) => {
  const born = h.life;
  await ticks(Math.floor(h.rnd() * max));
  if (born !== h.life) await new Promise(() => undefined);
};

vi.mock('expo-sqlite', () => ({ openDatabaseAsync: (n: string) => h.sqlite.openDatabaseAsync(n) }));
vi.mock('../storage', async () => ({ ...(await import('../storage/types')), createStorage: (await import('../storage/createStorage')).createStorage }));
vi.mock('../similar/fingerprint', () => ({
  fingerprint: async () => {
    await native(4);
    return 'ffffffffffffffff';
  },
}));
vi.mock('../media/adapter', () => ({
  default: {
    isMock: false,
    getAccess: async () => (await native(3), 'all'),
    requestAccess: async () => 'all',
    presentLimitedPicker: async () => undefined,
    query: async () => {
      const seen = [...h.photos.values()];
      await native(12);
      return seen;
    },
    resolvePreview: async (i: MediaItem) => {
      await native();
      if (h.rnd() < 0.1) throw new Error('not loaded');
      return { id: i.id, kind: i.kind, uri: i.id, width: 1, height: 1, durationSec: null, needsDownload: false };
    },
    existing: async (ids: string[]) => {
      const out = new Set(ids.filter((id) => h.photos.has(id)));
      await native(10);
      return out;
    },
    deleteAssets: async (ids: string[]) => {
      const answer = h.onDelete(ids);
      h.dialog = true;
      await native(10);
      h.dialog = false;
      const gone = answer === 'yes' ? ids : answer === 'part' ? ids.filter((_, i) => i % 2 === 0) : [];
      for (const id of gone) h.photos.delete(id);
      h.deleted(gone);
      if (answer !== 'yes') throw new Error('PHPhotosErrorDomain 3072');
    },
    setFavorite: async () => undefined,
    subscribe: () => () => undefined,
  },
}));

const T0 = new Date(2025, 5, 1, 12).getTime();
/** Three bursts of look-alikes, so the duplicates scan finds groups. */
const LIBRARY: MediaItem[] = Array.from({ length: 14 }, (_, n) => ({
  id: `ph://p${n}`, kind: 'photo', creationTime: T0 + Math.floor(n / 5) * 3_600_000 + n * 1000, modificationTime: 1, durationSec: null, width: 100, height: 100 + n, isFavorite: n % 6 === 0,
}));

/** One launch of the app: fresh modules, same database file. */
async function launch() {
  vi.resetModules();
  const [q, s, l, d, set, i, c] = await Promise.all([
    import('./queue'), import('./session'), import('./library'), import('./similar'), import('./settings'), import('./instances'), import('../similar/core'),
  ]);
  l.useLibrary.setState({ access: 'all' });
  return { queue: q.useQueue, session: s.useSession, library: l.useLibrary, similar: d.useSimilar, settings: set.useSettings, storage: i.storage, core: c };
}

type Choice = 'keep' | 'remove' | 'none';

async function run(seed: number) {
  let a = seed >>> 0;
  const rnd = (h.rnd = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  });
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
  const trail: string[] = [];
  h.life++;
  h.dialog = false;
  h.sqlite = createFakeExpoSqlite();
  h.photos = new Map(LIBRARY.map((p) => [p.id, p]));
  const vanished = new Set<string>();

  // The notebook: every choice in the order it was made. A refused action is struck out.
  let notes: { id: string; choice: Choice; open: boolean; void: boolean }[] = [];
  const last = (id: string): Choice => {
    for (let i = notes.length - 1; i >= 0; i--) if (notes[i].id === id && !notes[i].void) return notes[i].choice;
    return 'none';
  };
  const choose = (what: string, entries: [string, Choice][], act: () => Promise<unknown>) => {
    trail.push(`${what} ${entries.map(([id, c]) => `${id.slice(6)}=${c}`).join(' ')}`);
    const mine = entries.map(([id, choice]) => ({ id, choice, open: true, void: false }));
    notes.push(...mine);
    const settle = (ok: boolean) => mine.forEach((m) => ((m.open = false), (m.void = !ok)));
    pending.push(act().then((r) => settle(r !== false && r !== null), () => (trail.push(`  refused: ${what}`), settle(false))));
  };
  let pending: Promise<unknown>[] = [];
  const settled = async () => {
    for (let i = 0; i < 4000; i++) {
      let done = false;
      const all = pending.length;
      void Promise.all(pending).then(() => (done = true));
      await ticks(2);
      if (done && all === pending.length) return; // a swipe adds its own saving when it lands
    }
    throw new Error('something never finished');
  };
  const explain = () => `seed ${seed}\n${trail.join('\n')}`;

  // What version 1.3.0 left behind.
  const db = h.sqlite.raw('memoryswipe.db');
  db.exec('CREATE TABLE asset_review (id TEXT PRIMARY KEY NOT NULL, decision TEXT NOT NULL, decided_at INTEGER NOT NULL, mod_marker INTEGER)');
  db.exec('CREATE TABLE fingerprint (id TEXT PRIMARY KEY NOT NULL, hash TEXT NOT NULL, mod INTEGER)');
  for (const p of LIBRARY) {
    const choice = rnd() < 0.15 ? 'remove' : rnd() < 0.15 ? 'keep' : null;
    if (!choice) continue;
    db.prepare('INSERT INTO asset_review VALUES (?, ?, ?, ?)').run(p.id, choice, 1, null);
    notes.push({ id: p.id, choice, open: false, void: false });
  }

  const failures: unknown[] = [];
  h.onDelete = (ids) => {
    trail.push(`iOS asks to delete ${ids.map((i) => i.slice(6))}`);
    // Collected, not thrown: the queue catches whatever the delete call throws.
    for (const id of ids) if (last(id) !== 'remove') failures.push(new Error(`${id} was handed to the delete, last choice: ${last(id)}\n${explain()}`));
    return pick(['yes', 'cancel', 'part'] as const);
  };
  h.deleted = (gone) => {
    trail.push(`deleted ${gone.map((i) => i.slice(6))}`);
    for (const id of gone) notes.push({ id, choice: 'none', open: false, void: false });
  };
  let app = await launch();
  await app.settings.getState().load();

  const actions: Record<string, () => void> = {
    start: () => {
      const g = app.similar.getState().groups[0];
      const scope = pick<CollectionRef>([{ kind: 'photos', key: '' }, { kind: 'random', key: '' }, ...(g ? [{ kind: 'similar-group' as const, key: g.id }] : [])]);
      trail.push(`start ${scope.kind}`);
      pending.push(app.session.getState().start(scope));
    },
    swipe: () => {
      // The finger goes down on this card; the decision fires after the fly-out.
      const st = app.session.getState().state;
      const id = st?.order[st.index];
      if (!id) return;
      const dir = pick(['keep', 'remove', 'remove', 'skip'] as const);
      const me = app;
      pending.push(
        ticks(Math.floor(rnd() * 12)).then(() => {
          if (me !== app || h.dialog) return;
          const s = me.session.getState();
          if (dir !== 'skip') return choose('swipe', [[id, dir]], () => s[dir](id));
          try {
            s.skip(id);
          } catch {
            /* the card changed */
          }
        }),
      );
    },
    undo: () => {
      const st = app.session.getState().state;
      const act = st?.history.at(-1);
      if (!act) return;
      choose('undo', act.type === 'skip' ? [] : [[act.id, 'none']], () => app.session.getState().undo());
    },
    scan: () => {
      trail.push('scan');
      pending.push(app.similar.getState().scan());
    },
    tap: () => {
      const g = pick(app.similar.getState().groups);
      if (!g) return;
      const id = pick(g.items).id;
      app.similar.getState().choose(id, rnd() < 0.5);
    },
    setAside: () => {
      const { groups, choices, resolve } = app.similar.getState();
      const g = pick(groups);
      if (!g) return;
      const keep = app.core.keepIdsFor(g, false, choices);
      // A photo that is already gone cannot be set aside, so nothing is noted for it.
      const shown = g.items.filter((i) => h.photos.has(i.id));
      choose('set aside', shown.map((i) => [i.id, keep.includes(i.id) ? 'keep' : 'remove']), () => resolve(g.id, keep));
    },
    dismiss: () => {
      const g = pick(app.similar.getState().groups);
      if (g) app.similar.getState().dismiss(g.id);
    },
    prune: () => void pending.push(app.similar.getState().prune()),
    review: () => void pending.push(app.queue.getState().load()),
    restore: () => {
      const id = pick(app.queue.getState().ids);
      if (id) choose('restore', [[id, 'keep']], () => app.queue.getState().pull(id));
    },
    keepAll: () => {
      const { ids, clearAll } = app.queue.getState();
      if (ids.length && rnd() < 0.4) choose('keep all', ids.map((id) => [id, 'keep']), () => clearAll());
    },
    delete: () => {
      const { ids, confirmDelete } = app.queue.getState();
      if (!ids.length) return;
      trail.push(`press Delete ${ids.map((i) => i.slice(6))}`);
      pending.push(
        confirmDelete(ids).then((r) => {
          if (r.failed || r.cancelled) return;
          expect(r.deleted + r.remaining + r.unavailable, explain()).toBeLessThanOrEqual(r.requested);
        }).catch((e) => failures.push(e)),
      );
    },
    reset: () => {
      if (rnd() < 0.2) choose('reset progress', LIBRARY.map((p) => [p.id, 'none']), () => app.storage.clearReviews().then(() => app.session.getState().reset()));
    },
    refresh: () => void pending.push(app.library.getState().refresh(true)),
    vanish: () => {
      const id = pick(LIBRARY).id;
      if (rnd() < 0.5) {
        h.photos.delete(id);
        vanished.add(id);
      } else if (vanished.has(id)) h.photos.set(id, LIBRARY.find((p) => p.id === id)!); // back from Recently Deleted, or selected again
    },
  };
  const names = Object.keys(actions);

  const checkQueue = async () => {
    const queued = db.prepare("SELECT id FROM asset_review WHERE decision = 'remove'").all().map((r) => r.id as string);
    for (const id of queued) expect(last(id), `${id} is queued\n${explain()}`).toBe('remove');
    // A photo that vanished may rightly have been dropped from the queue; every other must be there.
    const missing = LIBRARY.filter((p) => h.photos.has(p.id) && !vanished.has(p.id) && last(p.id) === 'remove' && !queued.includes(p.id)).map((p) => p.id);
    expect(missing, explain()).toEqual([]);
    await app.queue.getState().load();
    expect([...app.queue.getState().ids].sort(), explain()).toEqual([...queued].sort());
  };

  for (let step = 0; step < 60; step++) {
    if (!h.dialog) actions[pick(names)]();
    await ticks(Math.floor(rnd() * 9));
    if (rnd() < 0.012) {
      // Killed. A choice that was still being saved may be lost, but never turned into another one.
      trail.push('KILLED');
      h.life++;
      h.dialog = false;
      h.sqlite.kill();
      const onDisk = new Map(db.prepare('SELECT id, decision FROM asset_review').all().map((r) => [r.id as string, r.decision as Choice]));
      for (const { id } of LIBRARY) {
        const mine = notes.filter((n) => n.id === id && !n.void);
        const sure = mine.filter((n) => !n.open).at(-1)?.choice ?? 'none';
        const now = onDisk.get(id) ?? 'none';
        // Killed between the delete and the clean-up: the entry of a photo that is gone may stay.
        if (now === 'remove' && h.photos.has(id)) expect([sure, ...mine.filter((n) => n.open).map((n) => n.choice)], `${id} after the kill\n${explain()}`).toContain('remove');
        notes = notes.filter((n) => n.id !== id);
        notes.push({ id, choice: now, open: false, void: false });
      }
      pending = [];
      app = await launch();
      await app.settings.getState().load();
    }
  }
  await settled();
  if (failures.length) throw failures[0];
  await checkQueue();
  return trail;
}

describe('random use on a real database', () => {
  beforeEach(() => vi.useRealTimers());

  it(`${RUNS} random sessions: only chosen photos are deleted, and the queue is what was last chosen`, async () => {
    const seen = new Map<string, number>();
    for (let seed = FIRST; seed < FIRST + RUNS; seed++) {
      for (const line of await run(seed)) {
        const k = line.trim().replace(/ (\d|p?\d+=|random|photos|similar).*/, '');
        seen.set(k, (seen.get(k) ?? 0) + 1);
      }
    }
    if (process.env.FUZZ_STATS) console.log(Object.fromEntries(seen));
    // The run is worth nothing if the interesting things never happened.
    for (const k of ['swipe', 'undo', 'set aside', 'restore', 'keep all', 'iOS asks to delete', 'deleted', 'KILLED']) expect(seen.get(k) ?? 0, k).toBeGreaterThan(20);
  }, 300_000);
});
