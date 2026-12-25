import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeExpoSqlite } from '../testing/fakeExpoSqlite';

let sqlite = createFakeExpoSqlite();
vi.mock('expo-sqlite', () => ({ openDatabaseAsync: (n: string) => sqlite.openDatabaseAsync(n) }));
const { createStorage } = await import('./createStorage');

const row = (id: string, decision: 'keep' | 'remove') => ({ id, decision, decidedAt: 1, modMarker: null });
const prints = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `f${i}`, hash: '0'.repeat(16), mod: 1 }));
const queued = async (s: ReturnType<typeof createStorage>) => (await s.getReviews()).filter((r) => r.decision === 'remove').map((r) => r.id);

describe('SQLite storage: decisions while the duplicates scan writes in the background', () => {
  beforeEach(() => {
    sqlite = createFakeExpoSqlite();
  });

  it('an undo is never rolled back by an overlapping write', async () => {
    const s = createStorage();
    await s.init();
    await s.putReview(row('undone', 'remove'));
    // The scan saves 50 fingerprints; meanwhile the user undoes and swipes the next photo.
    const all = await Promise.allSettled([s.putFingerprints(prints(50)), s.deleteReviews(['undone']), s.putReview(row('next', 'keep'))]);
    expect(all.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled', 'fulfilled']);
    expect(await queued(s)).toEqual([]);
  });

  it('a photo restored in Review stays restored', async () => {
    const s = createStorage();
    await s.init();
    await s.putReview(row('restored', 'remove'));
    const all = await Promise.allSettled([s.putFingerprints(prints(50)), s.putReview(row('restored', 'keep'))]);
    expect(all.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled']);
    expect(await queued(s)).toEqual([]);
  });

  it('a failed write does not block the ones after it', async () => {
    const s = createStorage();
    await s.init();
    const bad = s.putReview({ ...row('bad', 'keep'), id: null as unknown as string });
    const good = s.putReview(row('good', 'remove'));
    await expect(bad).rejects.toThrow();
    await good;
    expect(await queued(s)).toEqual(['good']);
  });

  it('decisions survive the app being killed and reopened', async () => {
    const s = createStorage();
    await s.putReviews([row('a', 'remove'), row('b', 'keep')]);
    const reopened = createStorage(); // new process, same database file
    expect(await queued(reopened)).toEqual(['a']);
    expect([...(await reopened.getReviewedIds())].sort()).toEqual(['a', 'b']);
  });
});
