import { create } from 'zustand';
import type { MediaItem } from '../media/types';
import { buildGroups, candidateSets, type SimilarGroup } from '../similar/core';
import { fingerprint } from '../similar/fingerprint';
import { ensureStorageReady, storage } from './instances';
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
  groups: SimilarGroup[];
  scan: () => Promise<void>;
  /** Keep `keepIds`, set the rest of the group aside for deletion, and drop the group from the list. */
  resolve: (groupId: string, keepIds: string[]) => Promise<number>;
  /** Hide a group for this scan (keep everything, decide nothing). */
  dismiss: (groupId: string) => void;
}

let scanSeq = 0;
const CONCURRENCY = 3;

export const useSimilar = create<SimilarState>((set, get) => ({
  status: 'idle',
  done: 0,
  total: 0,
  groups: [],

  scan: async () => {
    if (get().status === 'scanning') return;
    const seq = ++scanSeq;
    set({ status: 'scanning', done: 0, total: 0 });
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
    const todo: MediaItem[] = [];
    for (const it of need.values()) {
      const c = cache.get(it.id);
      if (c && c.mod === (it.modificationTime ?? null)) hashes.set(it.id, c.hash);
      else todo.push(it);
    }
    set({ total: need.size, done: hashes.size });

    let next = 0;
    let fresh: { id: string; hash: string; mod: number | null }[] = [];
    const flush = async () => {
      const rows = fresh;
      fresh = [];
      await storage.putFingerprints(rows).catch(() => undefined);
    };
    const worker = async () => {
      while (next < todo.length && seq === scanSeq) {
        const it = todo[next++];
        try {
          const h = await fingerprint(it);
          hashes.set(it.id, h);
          fresh.push({ id: it.id, hash: h, mod: it.modificationTime ?? null });
          if (fresh.length >= 50) await flush();
        } catch {
          /* unreadable (e.g. iCloud-only offline): simply not compared */
        }
        set({ done: get().done + 1 });
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    await flush();
    if (seq !== scanSeq) return;
    set({ status: 'done', groups: buildGroups(sets, hashes) });
  },

  resolve: async (groupId, keepIds) => {
    const g = get().groups.find((x) => x.id === groupId);
    if (!g) return 0;
    const keep = new Set(keepIds);
    const now = Date.now();
    const rows = g.items.map((it) => ({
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

  dismiss: (groupId) => set({ groups: get().groups.filter((x) => x.id !== groupId) }),
}));
