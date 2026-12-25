import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MediaAccess, MediaItem } from '../media/types';
import { createMemoryStorage } from '../storage/memory';
import type { Storage } from '../storage/types';

/**
 * Safety proof for a photo-deleting app: drives the real stores (session, queue, library,
 * similar) against a fake Photos library and asserts what is handed to the system delete.
 * The rule: nothing the user did not choose is ever in that list.
 */
const h = vi.hoisted(() => ({
  photos: new Map<string, MediaItem>(),
  access: 'all' as MediaAccess,
  /** Every list handed to the iOS delete call. */
  asked: [] as string[][],
  answer: 'confirm' as 'confirm' | 'cancel' | 'silent',
  beforeExisting: null as null | (() => unknown),
  duringDialog: null as null | (() => Promise<void> | void),
  onChange: null as null | (() => void),
  storage: null as unknown as Storage,
}));

vi.mock('./instances', () => ({
  get storage() {
    return h.storage;
  },
  ensureStorageReady: async () => undefined,
  media: {
    isMock: false,
    getAccess: async () => h.access,
    requestAccess: async () => h.access,
    presentLimitedPicker: async () => undefined,
    query: async () => (h.access === 'none' ? [] : [...h.photos.values()]),
    queryAlbum: async () => [...h.photos.values()],
    listAlbums: async () => [],
    resolvePreview: async (i: MediaItem) => ({ id: i.id, kind: i.kind, uri: i.id, width: 1, height: 1, durationSec: null, needsDownload: false }),
    existing: async (ids: string[]) => {
      const fn = h.beforeExisting;
      h.beforeExisting = null;
      await fn?.();
      return new Set(ids.filter((id) => h.access !== 'none' && h.photos.has(id)));
    },
    deleteAssets: async (ids: string[]) => {
      h.asked.push(ids);
      await h.duringDialog?.();
      if (h.answer === 'cancel') throw new Error('PHPhotosErrorDomain 3072');
      if (h.answer === 'confirm') for (const id of ids) h.photos.delete(id);
    },
    setFavorite: async () => undefined,
    subscribe: (cb: () => void) => ((h.onChange = cb), () => undefined),
  },
}));
vi.mock('../storage', async () => ({ ...(await import('../storage/types')), createMemoryStorage }));
vi.mock('../similar/fingerprint', () => ({ fingerprint: async () => 'ffffffffffffffff' }));

const { useQueue } = await import('./queue');
const { useSession } = await import('./session');
const { useLibrary } = await import('./library');
const { useSimilar } = await import('./similar');
const { useSettings } = await import('./settings');
const { keepIdsFor } = await import('../similar/core');
const { DEFAULT_SETTINGS } = await import('../storage/types');

const T0 = new Date(2026, 5, 1, 12).getTime();
const photo = (id: string, n: number, extra: Partial<MediaItem> = {}): MediaItem => ({
  id, kind: 'photo', creationTime: T0 + n * 1000, modificationTime: 1, durationSec: null, width: 100, height: 100, isFavorite: false, ...extra,
});
const setPhotos = (...p: MediaItem[]) => (h.photos = new Map(p.map((x) => [x.id, x])));
const decision = async (id: string) => (await h.storage.getReviews()).find((r) => r.id === id)?.decision;
const swipeAll = { kind: 'photos', key: '' } as const;

beforeEach(async () => {
  Object.assign(h, { access: 'all', asked: [], answer: 'confirm', beforeExisting: null, duringDialog: null, storage: createMemoryStorage() });
  setPhotos(photo('a', 1), photo('b', 2), photo('c', 3));
  useSession.getState().reset();
  useQueue.setState({ ids: [], deleting: false, lastResult: null });
  useSimilar.setState({ status: 'idle', groups: [], choices: {}, done: 0, total: 0 });
  useSettings.setState({ settings: { ...DEFAULT_SETTINGS } });
  useLibrary.setState({ access: 'all', items: [], reviewedIds: new Set(), loadedAt: null, loading: false, error: null });
  await useLibrary.getState().refresh(true);
});

/** What a fresh launch sees: only durable storage survives. */
const relaunch = async () => {
  useSession.getState().reset();
  useQueue.setState({ ids: [] });
  useLibrary.setState({ items: [], reviewedIds: new Set(), loadedAt: null });
  await useLibrary.getState().refresh(true);
};

describe('swiping', () => {
  it('keep, skip and undo never reach the delete call; only the left swipe does', async () => {
    const s = () => useSession.getState();
    await s().start(swipeAll);
    await s().remove(); // a
    await s().undo();
    await s().keep(); // a
    s().skip(); // b
    await s().remove(); // c
    await useQueue.getState().load();
    await useQueue.getState().confirmDelete();
    expect(h.asked).toEqual([['c']]);
    expect([...h.photos.keys()]).toEqual(['a', 'b']);
  });

  it('nothing is deleted by swiping alone', async () => {
    await useSession.getState().start(swipeAll);
    for (let i = 0; i < 3; i++) await useSession.getState().remove();
    expect(h.asked).toEqual([]);
    expect(h.photos.size).toBe(3);
  });

  it('killed mid-session: the queue holds exactly the committed left swipes and nothing is deleted on launch', async () => {
    await useSession.getState().start(swipeAll);
    await useSession.getState().remove(); // a
    await useSession.getState().keep(); // b
    await relaunch();
    await useQueue.getState().load();
    expect(useQueue.getState().ids).toEqual(['a']);
    expect(h.asked).toEqual([]);
  });

  it('killed right after an undo: the photo is not in the queue', async () => {
    await useSession.getState().start(swipeAll);
    await useSession.getState().remove();
    await useSession.getState().undo();
    await relaunch();
    await useQueue.getState().load();
    expect(useQueue.getState().ids).toEqual([]);
  });

  it('a decision that could not be saved does not advance and is not queued', async () => {
    await useSession.getState().start(swipeAll);
    h.storage.putReview = async () => {
      throw new Error('disk full');
    };
    await expect(useSession.getState().remove()).rejects.toThrow('disk full');
    expect(useSession.getState().state?.index).toBe(0);
    expect(await decision('a')).toBeUndefined();
  });

  it('a swipe is never applied to a card that took the place of the one swiped', async () => {
    const s = () => useSession.getState();
    await s().start(swipeAll);
    await s().keep('a');
    const undo = s().undo(); // still being saved while the finger flicks b away
    await expect(s().remove('b')).rejects.toThrow('card_changed');
    await undo;
    await expect(s().remove('b')).rejects.toThrow('card_changed'); // a is back on top
    expect([await decision('a'), await decision('b')]).toEqual([undefined, undefined]);
    await s().remove('a');
    expect(await decision('a')).toBe('remove');
  });

  it('favourites are not offered unless the user opted in', async () => {
    setPhotos(photo('a', 1), photo('fav', 2, { isFavorite: true }));
    await useLibrary.getState().refresh(true);
    await useSession.getState().start(swipeAll);
    expect(useSession.getState().state?.order).toEqual(['a']);
  });
});

describe('review and delete', () => {
  const queue = async (...ids: string[]) => {
    await h.storage.putReviews(ids.map((id) => ({ id, decision: 'remove' as const, decidedAt: 1, modMarker: null })));
    await useQueue.getState().load();
  };

  it('an undo made after Review was opened is respected even when the list is stale', async () => {
    await queue('a', 'b');
    await h.storage.deleteReviews(['a']); // undone in the swipe session, list not reloaded
    await useQueue.getState().confirmDelete();
    expect(h.asked).toEqual([['b']]);
    expect(h.photos.has('a')).toBe(true);
  });

  it('a photo restored while the delete is being prepared is not deleted', async () => {
    await queue('a', 'b');
    h.beforeExisting = () => useQueue.getState().pull('a');
    await useQueue.getState().confirmDelete();
    expect(h.asked).toEqual([['b']]);
    expect(useQueue.getState().ids).toEqual([]);
    expect(await decision('a')).toBe('keep');
  });

  it('"Keep all" while the delete is being prepared cancels it completely', async () => {
    await queue('a', 'b');
    h.beforeExisting = () => useQueue.getState().clearAll();
    await useQueue.getState().confirmDelete();
    expect(h.asked).toEqual([]);
    expect(h.photos.size).toBe(3);
  });

  it('a photo restored during the very last look at the queue is not deleted', async () => {
    await queue('a', 'b');
    const read = h.storage.getReviews.bind(h.storage);
    h.storage.getReviews = async () => {
      h.storage.getReviews = read;
      const answer = await read(); // already read, not yet delivered
      await useQueue.getState().pull('a');
      return answer;
    };
    await useQueue.getState().confirmDelete();
    expect(h.asked).toEqual([['b']]);
    expect(await decision('a')).toBe('keep');
  });

  it('a photo restored right after cancelling the iOS dialog is restored', async () => {
    await queue('a', 'b');
    h.answer = 'cancel';
    h.duringDialog = () => {
      h.beforeExisting = () => useQueue.getState().pull('a'); // the app is still checking what is left
    };
    await useQueue.getState().confirmDelete();
    expect(await decision('a')).toBe('keep');
    expect(useQueue.getState().ids).toEqual(['b']);
  });

  it('deletes only what was on screen when Delete was pressed', async () => {
    await queue('a');
    const shown = useQueue.getState().ids;
    await queue('b'); // arrives later
    await useQueue.getState().confirmDelete(shown);
    expect(h.asked).toEqual([['a']]);
    expect(useQueue.getState().ids).toEqual(['b']);
  });

  it('a second confirm while one is running does nothing', async () => {
    await queue('a', 'b');
    await Promise.all([useQueue.getState().confirmDelete(), useQueue.getState().confirmDelete()]);
    expect(h.asked).toEqual([['a', 'b']]);
  });

  it('cancelling the iOS dialog keeps photos and queue', async () => {
    await queue('a', 'b');
    h.answer = 'cancel';
    const r = await useQueue.getState().confirmDelete();
    expect(r).toMatchObject({ deleted: 0, remaining: 2, cancelled: true });
    expect(useQueue.getState().ids).toEqual(['a', 'b']);
    expect(h.photos.size).toBe(3);
  });

  it('never claims success when iOS deleted nothing', async () => {
    await queue('a');
    h.answer = 'silent';
    expect(await useQueue.getState().confirmDelete()).toMatchObject({ deleted: 0, remaining: 1, failed: true });
  });

  it('photos deleted elsewhere are taken off the list and not counted as ours', async () => {
    await queue('a', 'b');
    h.photos.delete('a');
    expect(await useQueue.getState().confirmDelete()).toMatchObject({ deleted: 1, unavailable: 1, remaining: 0 });
    expect(h.asked).toEqual([['b']]);
  });

  it('killed after iOS deleted but before the app noted it: next time nothing else is touched', async () => {
    await queue('a');
    h.photos.delete('a');
    await relaunch();
    await useQueue.getState().load();
    await useQueue.getState().confirmDelete();
    expect(h.asked).toEqual([]);
    expect([...h.photos.keys()]).toEqual(['b', 'c']);
  });

  it('limited access: deselected photos are never handed to the delete', async () => {
    await queue('a', 'b');
    h.access = 'limited';
    h.photos.delete('a'); // no longer selected, so invisible to the app
    await useQueue.getState().confirmDelete();
    expect(h.asked).toEqual([['b']]);
  });

  it('without photo access nothing is deleted and the queue survives', async () => {
    await queue('a', 'b');
    h.access = 'none';
    expect(await useQueue.getState().confirmDelete()).toMatchObject({ deleted: 0, failed: true });
    expect(h.asked).toEqual([]);
    expect(await decision('a')).toBe('remove');
  });

  it('if the saved decisions cannot be read, nothing is deleted', async () => {
    await queue('a');
    h.storage.getReviews = async () => {
      throw new Error('db');
    };
    expect((await useQueue.getState().confirmDelete()).failed).toBe(true);
    expect(h.asked).toEqual([]);
  });
});

describe('duplicate groups', () => {
  const groups = () => useSimilar.getState().groups;

  it('resolving sets aside only the photos not kept, and deletes nothing by itself', async () => {
    await useSimilar.getState().scan();
    expect(groups()).toHaveLength(1);
    await useSimilar.getState().resolve(groups()[0].id, ['a', 'c']);
    expect([await decision('a'), await decision('b'), await decision('c')]).toEqual(['keep', 'remove', 'keep']);
    expect(h.asked).toEqual([]);
  });

  it('never sets the last copy aside when the photo to keep is already gone', async () => {
    setPhotos(photo('a', 1), photo('b', 2));
    await useLibrary.getState().refresh(true);
    await useSimilar.getState().scan();
    const g = groups()[0];
    h.photos.delete('a'); // deleted in Photos; the list still shows it as the one that stays
    expect(await useSimilar.getState().resolve(g.id, ['a'])).toBeNull();
    expect(await decision('b')).toBeUndefined();
    expect(groups()).toEqual([]);
  });

  it('a photo tapped to stay still stays after another photo of the group vanished', async () => {
    await useSimilar.getState().scan();
    const shown = () => keepIdsFor(groups()[0], false, useSimilar.getState().choices);
    expect(shown()).toEqual(['c']);
    useSimilar.getState().choose('a', true);
    h.photos.delete('b');
    await useLibrary.getState().refresh(true);
    await useSimilar.getState().prune();
    expect(shown().sort()).toEqual(['a', 'c']);
  });

  it('skipping a group, or deciding on one of its photos, while it is being set aside wins', async () => {
    await useSimilar.getState().scan();
    h.beforeExisting = () => useSimilar.getState().dismiss(groups()[0].id);
    expect(await useSimilar.getState().resolve(groups()[0].id, ['a'])).toBeNull();
    expect(await h.storage.getReviews()).toEqual([]);
    await useSimilar.getState().scan();
    h.beforeExisting = () => h.storage.putReview({ id: 'b', decision: 'keep', decidedAt: 1, modMarker: null });
    expect(await useSimilar.getState().resolve(groups()[0].id, ['a'])).toBeNull();
    expect([await decision('b'), await decision('c')]).toEqual(['keep', undefined]);
  });

  it('counts only photos that were really set aside', async () => {
    await useSimilar.getState().scan();
    h.photos.delete('b');
    expect(await useSimilar.getState().resolve(groups()[0].id, ['a'])).toBe(1);
    expect(await decision('b')).toBeUndefined();
  });

  it('coming back to the list drops photos that were deleted or set aside meanwhile', async () => {
    await useSimilar.getState().scan();
    h.photos.delete('c');
    await useLibrary.getState().refresh(true);
    await useSimilar.getState().prune();
    expect(groups().map((g) => g.items.map((i) => i.id).sort())).toEqual([['a', 'b']]);
    expect(groups()[0].bestId).not.toBe('c');
    await h.storage.putReview({ id: 'a', decision: 'remove', decidedAt: 1, modMarker: null });
    await useSimilar.getState().prune();
    expect(groups()).toEqual([]);
  });
});
