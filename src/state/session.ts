import { create } from 'zustand';
import {
  SESSION_SIZE,
  collectionId as collectionIdOf,
  hashSeed,
  longVideos,
  onThisDay,
  onlyKind,
  shortVideos,
  type CollectionRef,
} from '../collections';
import type { MediaItem, MediaPreview } from '../media/types';
import { buildSessionOrder } from '../review/build';
import { createReview, currentId, decide, skip as skipCard, undo as undoCard, type Decision, type ReviewState } from '../review/machine';
import { media, storage } from './instances';
import { useLibrary } from './library';
import { useSettings } from './settings';

/** Optional media filter layered on a scope (Library chips: photos / videos / short / long). */
export type MediaFilter = 'photo' | 'video' | 'short' | 'long';

/**
 * The active swipe session. Holds the pure ReviewState plus the currently
 * resolved preview. Every keep/remove is PERSISTED BEFORE the session advances
 * (so a crash can never lose a decision the user saw commit). Skips are
 * session-only and never persisted. Nothing here deletes anything — see
 * src/state/queue.ts.
 *
 * Race safety: `startSeq` makes an overlapping start() a no-op for the older
 * call; `previewSeq` is bumped on every preview change so a slow resolve can
 * never land on a card the user has already moved past.
 */
interface SessionState {
  collection: CollectionRef | null;
  filter: MediaFilter | null;
  /** How many eligible (unreviewed) items the scope had when this session started. */
  eligible: number;
  state: ReviewState | null;
  /** id -> item for everything in this session (kind, duration, dimensions). */
  items: Record<string, MediaItem>;
  preview: MediaPreview | null;
  previewLoading: boolean;
  previewError: boolean;
  starting: boolean;
  /** Increments on every start(); screens use it to ignore stale completion. */
  generation: number;

  start: (collection: CollectionRef, filter?: MediaFilter | null) => Promise<void>;
  loadCurrentPreview: () => Promise<void>;
  retryPreview: () => Promise<void>;
  /** An undo is being saved; the previous card is about to come back. */
  undoing: boolean;
  /**
   * Decide on the current card. `cardId` is the card the user acted on: if another one has
   * taken its place, nothing is decided and the call throws (the deck then snaps back).
   */
  keep: (cardId?: string) => Promise<void>;
  remove: (cardId?: string) => Promise<void>;
  skip: (cardId?: string) => void;
  /** False when there was nothing to undo or another action is still being saved. */
  undo: () => Promise<boolean>;
  /** Mirror a favourite change into this session's item snapshot. */
  patchItem: (id: string, patch: Partial<MediaItem>) => void;
  reset: () => void;
}

let previewSeq = 0;
let startSeq = 0;

/** Resolved previews cached for the current session. */
const previewCache = new Map<string, MediaPreview>();

/**
 * The session whose decision or undo is being saved right now (its startSeq), or -1. Until it
 * is saved the card on screen is about to change, so any other action is refused: otherwise a
 * swipe could be saved for a card the session no longer counts as decided.
 */
let savingFor = -1;

const fallbackItem = (id: string): MediaItem => ({
  id,
  kind: 'photo',
  creationTime: null,
  modificationTime: null,
  durationSec: null,
  width: 0,
  height: 0,
  isFavorite: false,
});

async function resolveAndCache(item: MediaItem): Promise<MediaPreview> {
  const hit = previewCache.get(item.id);
  if (hit) return hit;
  const preview = await media.resolvePreview(item);
  previewCache.set(item.id, preview);
  return preview;
}

/** Apply an optional media filter to a scoped list. */
export function applyFilter(items: MediaItem[], filter: MediaFilter | null | undefined, shortMax: number): MediaItem[] {
  switch (filter) {
    case 'photo':
      return onlyKind(items, 'photo');
    case 'video':
      return onlyKind(items, 'video');
    case 'short':
      return shortVideos(items, shortMax);
    case 'long':
      return longVideos(items, shortMax);
    default:
      return items;
  }
}

/** Scope the library index down to a collection's candidate items. */
async function candidatesFor(c: CollectionRef, filter: MediaFilter | null | undefined): Promise<MediaItem[]> {
  const { items } = useLibrary.getState();
  const shortMax = useSettings.getState().settings.shortVideoMaxSec;
  let base: MediaItem[];
  switch (c.kind) {
    case 'album':
      base = await media.queryAlbum(c.key);
      break;
    case 'photos':
      base = onlyKind(items, 'photo');
      break;
    case 'videos':
      base = onlyKind(items, 'video');
      break;
    case 'short-videos':
      base = shortVideos(items, shortMax);
      break;
    case 'long-videos':
      base = longVideos(items, shortMax);
      break;
    case 'month':
      base = items.filter((i) => monthMatches(i, c.key));
      break;
    case 'on-this-day':
      base = onThisDay(items);
      break;
    case 'similar-group': {
      // key is a pipe-joined id list (one duplicate/similar group). Keep its order.
      const byId = new Map(items.map((i) => [i.id, i] as const));
      base = c.key
        .split('|')
        .map((id) => byId.get(id))
        .filter((i): i is MediaItem => !!i);
      break;
    }
    case 'random':
    default:
      base = items;
  }
  return applyFilter(base, filter, shortMax);
}

/** Ids the user has set aside for deletion (still waiting in Review). */
async function queuedForRemoval(): Promise<Set<string>> {
  try {
    const rows = await storage.getReviews();
    return new Set(rows.filter((r) => r.decision === 'remove').map((r) => r.id));
  } catch {
    return new Set();
  }
}

function monthMatches(item: MediaItem, key: string): boolean {
  if (item.creationTime == null) return key === 'unknown';
  const d = new Date(item.creationTime);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` === key;
}

export const useSession = create<SessionState>((set, get) => ({
  collection: null,
  filter: null,
  eligible: 0,
  state: null,
  items: {},
  preview: null,
  previewLoading: false,
  previewError: false,
  starting: false,
  undoing: false,
  generation: 0,

  start: async (collection, filter = null) => {
    const gen = ++startSeq;
    ++previewSeq; // any in-flight preview from a previous session is now stale
    previewCache.clear();
    set({ starting: true, undoing: false, generation: gen, collection, filter, state: null, items: {}, eligible: 0, preview: null, previewError: false, previewLoading: false });
    // Opening from a notification can happen before anything indexed the library:
    // without this, the session saw an empty library and claimed "nothing left".
    await useLibrary.getState().ensureLoaded();
    if (gen !== startSeq) return;
    const { settings } = useSettings.getState();
    const onThisDayScope = collection.kind === 'on-this-day';
    const groupScope = collection.kind === 'similar-group';
    // Both "On this day" and a duplicate group are shown whole (not a cleanup batch):
    // every member appears, even ones kept before; only items already waiting for
    // deletion are left out. A group also keeps its favourites so none go missing.
    const uncapped = onThisDayScope || groupScope;
    const reviewedIds = uncapped ? await queuedForRemoval() : useLibrary.getState().reviewedIds;
    const candidates = await candidatesFor(collection, filter);
    if (gen !== startSeq) return; // a newer session started meanwhile
    const eligibleOrder = buildSessionOrder(candidates, {
      includeFavorites: settings.includeFavorites || groupScope,
      reviewedIds,
      shuffle: collection.kind === 'random',
      seed: hashSeed(collectionIdOf(collection) + (filter ?? '')),
    });
    // A session is a batch of up to SESSION_SIZE; the denominator is always real.
    // "On this day" and a duplicate group are never cut: every member is shown.
    const order = uncapped ? eligibleOrder : eligibleOrder.slice(0, SESSION_SIZE);
    const byId = new Map(candidates.map((i) => [i.id, i] as const));
    const itemsById: Record<string, MediaItem> = {};
    for (const id of order) {
      const it = byId.get(id);
      if (it) itemsById[id] = it;
    }
    set({ state: createReview(order), items: itemsById, eligible: eligibleOrder.length, starting: false });
    await get().loadCurrentPreview();
  },

  loadCurrentPreview: async () => {
    const seq = ++previewSeq; // every entry invalidates older resolves
    const st = get().state;
    const id = st ? currentId(st) : undefined;
    if (!st || !id) {
      set({ preview: null, previewLoading: false, previewError: false });
      return;
    }
    const item = get().items[id] ?? fallbackItem(id);
    const cached = previewCache.get(id);
    if (cached) {
      set({ preview: cached, previewLoading: false, previewError: false });
      return;
    }
    set({ previewLoading: true, previewError: false, preview: null });
    try {
      const preview = await resolveAndCache(item);
      if (seq === previewSeq) set({ preview, previewLoading: false });
    } catch {
      if (seq === previewSeq) set({ previewError: true, previewLoading: false, preview: null });
    }
  },

  retryPreview: async () => {
    const st = get().state;
    const id = st ? currentId(st) : undefined;
    if (id) previewCache.delete(id);
    await get().loadCurrentPreview();
  },

  keep: (cardId) => applyDecision(get, set, 'keep', cardId),
  remove: (cardId) => applyDecision(get, set, 'remove', cardId),

  skip: (cardId) => {
    const st = get().state;
    refuseIfOvertaken(st, cardId);
    if (!st) return;
    set({ state: skipCard(st) });
    void get().loadCurrentPreview();
  },

  undo: async () => {
    const st = get().state;
    if (!st || savingFor === startSeq) return false;
    const last = st.history[st.history.length - 1];
    if (!last) return false;
    // Persist first (same rule as decisions): the undone decision must never survive a crash.
    if (last.type !== 'skip') {
      const gen = (savingFor = startSeq);
      set({ undoing: true });
      try {
        await storage.deleteReviews([last.id]);
      } finally {
        if (savingFor === gen) savingFor = -1;
        if (gen === startSeq) set({ undoing: false });
      }
      useLibrary.getState().removeReviewed([last.id]);
    }
    if (get().state !== st) return true; // session changed under us
    set({ state: undoCard(st) });
    await get().loadCurrentPreview();
    return true;
  },

  patchItem: (id, patch) => {
    const it = get().items[id];
    if (it) set({ items: { ...get().items, [id]: { ...it, ...patch } } });
  },

  reset: () => {
    ++startSeq;
    ++previewSeq;
    previewCache.clear();
    set({ collection: null, filter: null, eligible: 0, state: null, items: {}, preview: null, previewError: false, previewLoading: false, starting: false, undoing: false });
  },
}));

/** Throws unless `cardId` (when given) is still the current card and nothing is being saved. */
function refuseIfOvertaken(st: ReviewState | null, cardId: string | undefined): void {
  if (savingFor === startSeq || (cardId !== undefined && cardId !== (st ? currentId(st) : undefined))) throw new Error('card_changed');
}

async function applyDecision(
  get: () => SessionState,
  set: (patch: Partial<SessionState>) => void,
  decision: Decision,
  cardId: string | undefined,
): Promise<void> {
  const st = get().state;
  refuseIfOvertaken(st, cardId);
  const id = st ? currentId(st) : undefined;
  if (!st || !id) return;
  const item = get().items[id];
  const gen = (savingFor = startSeq);
  // Persist first; advance only once the decision is durable.
  try {
    await storage.putReview({ id, decision, decidedAt: Date.now(), modMarker: item?.modificationTime ?? null });
  } finally {
    if (savingFor === gen) savingFor = -1;
  }
  useLibrary.getState().addReviewed([id]);
  if (gen !== startSeq || get().state !== st) return; // session changed under us
  set({ state: decide(st, decision) });
  await get().loadCurrentPreview();
}
