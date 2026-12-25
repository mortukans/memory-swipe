import { create } from 'zustand';
import type { MediaItem } from '../media/types';
import { candidateSets, groupsForSet, pruneGroups, sortGroups, type SimilarGroup } from '../similar/core';
import { fingerprint } from '../similar/fingerprint';
import { ensureStorageReady, media, storage } from './instances';
import { useLibrary } from './library';

/**
 * Duplicate & similar-photo scan. Fingerprints are cached on the device (keyed by
 * the asset's modification time), so only new or edited photos are analysed on later
 * scans. Resolving a group never deletes anything: unwanted shots are SET ASIDE into
 * the normal Review queue, which still needs the user's confirmation and the iOS dialog.
 */
interface SimilarState {
  status: 'idle' | 'scanning' | 'done';
  done: number;
  total: number;
  /** Groups found so far — populated progressively while `status` is 'scanning'. */
  groups: SimilarGroup[];
  /** Photos the user tapped in the list: id -> stays? Kept here so they survive a changed group. */
  choices: Record<string, boolean>;
  choose: (id: string, stays: boolean) => void;
  scan: () => Promise<void>;
  /**
   * Keep `keepIds`, set the rest of the group aside for deletion, and drop the group from the list.
   * Returns how many were set aside, or null when nothing was: none of the photos to keep exists
   * any more (the outdated group is corrected), the group was skipped or changed meanwhile, or
   * the user decided on one of its photos elsewhere in the meantime.
   */
  resolve: (groupId: string, keepIds: string[]) => Promise<number | null>;
  /** Drop photos that were deleted or set aside since the scan. Cheap; no rescan. */
  prune: () => Promise<void>;
  /** Hide a group for this scan (keep everything, decide nothing). */
  dismiss: (groupId: string) => void;
}

let scanSeq = 0;
const CONCURRENCY = 4;

export const useSimilar = create<SimilarState>((set, get) => ({
  status: 'idle',
  done: 0,
  total: 0,
  groups: [],
  choices: {},

  choose: (id, stays) => set({ choices: { ...get().choices, [id]: stays } }),

  scan: async () => {
    if (get().status === 'scanning') return;
    const seq = ++scanSeq;
    // Fresh results each run, but keep the screen's list in place until the first
    // group of the new scan arrives so it doesn't flash empty.
    set({ status: 'scanning', done: 0, total: 0, groups: [], choices: {} });
    try {
      await useLibrary.getState().ensureLoaded();
      await ensureStorageReady();
      const reviews = await storage.getReviews();
      const setAside = new Set(reviews.filter((r) => r.decision === 'remove').map((r) => r.id));
      const items = useLibrary.getState().items.filter((i) => !setAside.has(i.id));
      const sets = candidateSets(items);
      const need = new Map<string, MediaItem>();
      for (const s of sets) for (const it of s) need.set(it.id, it);

      const cache = await storage.getFingerprints();
      const hashes = new Map<string, string>();
      // Every id we've already tried this scan (cached hit or fingerprint attempt),
      // so an id shared by two sets is counted and worked exactly once.
      const attempted = new Set<string>();
      for (const it of need.values()) {
        const c = cache.get(it.id);
        if (c && c.mod === (it.modificationTime ?? null)) {
          hashes.set(it.id, c.hash);
          attempted.add(it.id);
        }
      }
      if (seq !== scanSeq) return;
      set({ total: need.size, done: attempted.size });

      let fresh: { id: string; hash: string; mod: number | null }[] = [];
      const flush = async () => {
        const rows = fresh;
        fresh = [];
        if (rows.length) await storage.putFingerprints(rows).catch(() => undefined);
      };

      // Fingerprint the ids this set still needs, with a small worker pool.
      const fingerprintSet = async (pending: MediaItem[]) => {
        let next = 0;
        const worker = async () => {
          while (next < pending.length && seq === scanSeq) {
            const it = pending[next++];
            try {
              const h = await fingerprint(it);
              hashes.set(it.id, h);
              fresh.push({ id: it.id, hash: h, mod: it.modificationTime ?? null });
              if (fresh.length >= 50) await flush();
            } catch {
              /* unreadable (e.g. iCloud-only offline): simply not compared */
            }
            // Only the current scan may move its own counter (a stale worker from a
            // superseded scan must not touch the new one's progress).
            if (seq === scanSeq) set({ done: get().done + 1 });
          }
        };
        await Promise.all(Array.from({ length: CONCURRENCY }, worker));
      };

      // Process candidate sets one at a time, publishing each set's groups as soon
      // as it's analysed so look-alikes appear on screen while the scan continues.
      // Groups are appended in discovery order during the scan and sorted once at the
      // end, so the list never reorders under the user's finger mid-scan.
      const used = new Set<string>();
      for (const s of sets) {
        if (seq !== scanSeq) return;
        const pending = s.filter((it) => !attempted.has(it.id));
        for (const it of pending) attempted.add(it.id);
        if (pending.length) await fingerprintSet(pending);
        if (seq !== scanSeq) return;
        const found = groupsForSet(s, hashes, used);
        if (found.length) set({ groups: [...get().groups, ...found] });
      }
      await flush();
      if (seq !== scanSeq) return;
      set({ status: 'done', groups: sortGroups(get().groups) });
    } catch {
      // Setup failure (DB not ready, library/storage hiccup): don't leave the screen
      // stuck on the spinner — finish so the empty state and Rescan become available.
      if (seq === scanSeq) set({ status: 'done' });
    }
  },

  resolve: async (groupId, keepIds) => {
    const g = get().groups.find((x) => x.id === groupId);
    if (!g) return null;
    const mark = storage.decisionMark();
    const keep = new Set(keepIds);
    const alive = await media.existing(g.items.map((i) => i.id));
    if (!keepIds.some((id) => alive.has(id))) {
      const current = new Map(g.items.filter((i) => alive.has(i.id)).map((i) => [i.id, i] as const));
      set({ groups: get().groups.flatMap((x) => (x.id === groupId ? pruneGroups([x], current) : [x])) });
      return null;
    }
    if (!get().groups.some((x) => x.id === groupId)) return null;
    if (storage.decisionsChangedSince(mark, g.items.map((i) => i.id))) return null;
    const now = Date.now();
    // A photo that is gone is not queued: it was not on offer any more.
    const rows = g.items.filter((it) => alive.has(it.id)).map((it) => ({
      id: it.id,
      decision: keep.has(it.id) ? ('keep' as const) : ('remove' as const),
      decidedAt: now,
      modMarker: it.modificationTime ?? null,
    }));
    await storage.putReviews(rows);
    useLibrary.getState().addReviewed(rows.map((r) => r.id));
    set({ groups: get().groups.filter((x) => x.id !== groupId) });
    return rows.filter((r) => r.decision === 'remove').length;
  },

  prune: async () => {
    if (get().groups.length === 0) return;
    try {
      const aside = new Set((await storage.getReviews()).filter((r) => r.decision === 'remove').map((r) => r.id));
      const current = new Map(useLibrary.getState().items.filter((i) => !aside.has(i.id)).map((i) => [i.id, i] as const));
      const before = get().groups;
      // Hearted (or un-hearted) since it was tapped: the favourite rule decides again.
      const choices = { ...get().choices };
      for (const g of before) for (const i of g.items) if (current.has(i.id) && current.get(i.id)!.isFavorite !== i.isFavorite) delete choices[i.id];
      set({ groups: pruneGroups(before, current), choices });
    } catch {
      /* keep the list; resolve() checks the library again before setting anything aside */
    }
  },

  dismiss: (groupId) => set({ groups: get().groups.filter((x) => x.id !== groupId) }),
}));
