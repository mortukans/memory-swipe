import type { MediaItem } from '../media/types';

/**
 * Duplicate & similar-photo detection — the pure part (no native imports, unit-tested).
 *
 * 1. Candidates: comparing every photo with every other is far too slow on-device, and
 *    near-identical shots are almost always taken close together. So we only compare
 *    photos inside "moments" (consecutive shots ≤ MOMENT_GAP_MS apart), plus exact
 *    copies anywhere in the library (same capture time and pixel size, e.g. a photo
 *    saved twice or re-imported).
 * 2. Fingerprint: a 64-bit difference hash (dHash) of a 9×8 grayscale thumbnail.
 *    Robust to scaling and compression, cheap to compare (Hamming distance).
 * 3. Groups: photos within a candidate set whose fingerprints are close are joined
 *    (union-find). A group is "duplicate" when every member is near-identical.
 */

export const MOMENT_GAP_MS = 60_000;
export const MAX_MOMENT = 40;
/** Hamming distance (of 64 bits) at or below which two shots count as similar. */
export const SIMILAR_MAX_DISTANCE = 10;
/** …and at or below which they count as duplicates. */
export const DUPLICATE_MAX_DISTANCE = 3;

export interface SimilarGroup {
  id: string;
  kind: 'duplicate' | 'similar';
  /** Newest first. */
  items: MediaItem[];
  /** The suggested one to keep. */
  bestId: string;
}

/** Candidate sets of photo ids worth fingerprinting and comparing. */
export function candidateSets(items: readonly MediaItem[]): MediaItem[][] {
  const photos = items.filter((i) => i.kind === 'photo' && i.creationTime != null);
  const sorted = photos.slice().sort((a, b) => (a.creationTime ?? 0) - (b.creationTime ?? 0));
  const sets: MediaItem[][] = [];

  // Moments: runs of shots taken close together.
  let run: MediaItem[] = [];
  const flush = () => {
    for (let i = 0; i < run.length; i += MAX_MOMENT) {
      const chunk = run.slice(i, i + MAX_MOMENT);
      if (chunk.length >= 2) sets.push(chunk);
    }
    run = [];
  };
  for (const it of sorted) {
    const prev = run[run.length - 1];
    if (prev && (it.creationTime ?? 0) - (prev.creationTime ?? 0) > MOMENT_GAP_MS) flush();
    run.push(it);
  }
  flush();

  // Exact copies anywhere: same capture second and pixel size.
  const inMoment = new Set(sets.flat().map((i) => i.id));
  const byKey = new Map<string, MediaItem[]>();
  for (const it of photos) {
    const k = `${Math.floor((it.creationTime ?? 0) / 1000)}:${it.width}x${it.height}`;
    byKey.set(k, [...(byKey.get(k) ?? []), it]);
  }
  for (const group of byKey.values()) {
    if (group.length >= 2 && group.some((i) => !inMoment.has(i.id))) sets.push(group);
  }
  return sets;
}

/** dHash from RGBA pixels of a 9×8 image (row-major). Returns 16 hex chars. */
export function dHashFromRGBA(rgba: Uint8Array | Uint8ClampedArray, width = 9, height = 8): string {
  if (width !== 9 || height !== 8) throw new Error('dHash expects a 9x8 image');
  const gray = new Array<number>(72);
  for (let p = 0; p < 72; p++) {
    const r = rgba[p * 4];
    const g = rgba[p * 4 + 1];
    const b = rgba[p * 4 + 2];
    gray[p] = 0.299 * r + 0.587 * g + 0.114 * b;
  }
  let hex = '';
  for (let row = 0; row < 8; row++) {
    let byte = 0;
    for (let col = 0; col < 8; col++) {
      const left = gray[row * 9 + col];
      const right = gray[row * 9 + col + 1];
      byte = (byte << 1) | (left > right ? 1 : 0);
    }
    hex += byte.toString(16).padStart(2, '0');
  }
  return hex;
}

const POP = Array.from({ length: 256 }, (_, n) => {
  let c = 0;
  for (let v = n; v; v >>= 1) c += v & 1;
  return c;
});

export function hamming(a: string, b: string): number {
  let d = 0;
  for (let i = 0; i < 16; i += 2) d += POP[parseInt(a.slice(i, i + 2), 16) ^ parseInt(b.slice(i, i + 2), 16)];
  return d;
}

/** The one to keep: a Favorite, else the most pixels, else the newest. */
export function pickBest(items: readonly MediaItem[]): MediaItem {
  return items.slice().sort((a, b) => {
    if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
    const pa = a.width * a.height;
    const pb = b.width * b.height;
    if (pa !== pb) return pb - pa;
    return (b.creationTime ?? 0) - (a.creationTime ?? 0);
  })[0];
}

/** Sort groups for display: duplicates first, then the biggest groups, then newest. */
export function sortGroups(groups: readonly SimilarGroup[]): SimilarGroup[] {
  return groups.slice().sort(
    (a, b) =>
      (a.kind === b.kind ? 0 : a.kind === 'duplicate' ? -1 : 1) ||
      b.items.length - a.items.length ||
      (b.items[0].creationTime ?? 0) - (a.items[0].creationTime ?? 0),
  );
}

/**
 * Join close fingerprints inside ONE candidate set into groups. `used` is shared
 * across sets so a photo is never placed in two groups; it is mutated in place.
 * Returns only the groups found in this set (unsorted).
 */
export function groupsForSet(set: readonly MediaItem[], hashes: ReadonlyMap<string, string>, used: Set<string>): SimilarGroup[] {
  const out: SimilarGroup[] = [];
  const members = set.filter((i) => hashes.has(i.id) && !used.has(i.id));
  if (members.length < 2) return out;
  const parent = members.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < members.length; i++) {
    for (let j = i + 1; j < members.length; j++) {
      if (hamming(hashes.get(members[i].id)!, hashes.get(members[j].id)!) <= SIMILAR_MAX_DISTANCE) parent[find(i)] = find(j);
    }
  }
  const buckets = new Map<number, MediaItem[]>();
  members.forEach((m, i) => buckets.set(find(i), [...(buckets.get(find(i)) ?? []), m]));
  for (const g of buckets.values()) {
    if (g.length < 2) continue;
    let maxD = 0;
    for (let i = 0; i < g.length; i++)
      for (let j = i + 1; j < g.length; j++) maxD = Math.max(maxD, hamming(hashes.get(g[i].id)!, hashes.get(g[j].id)!));
    const items = g.slice().sort((a, b) => (b.creationTime ?? 0) - (a.creationTime ?? 0));
    for (const it of items) used.add(it.id);
    out.push({ id: items.map((i) => i.id).join('|'), kind: maxD <= DUPLICATE_MAX_DISTANCE ? 'duplicate' : 'similar', items, bestId: pickBest(items).id });
  }
  return out;
}

/**
 * What stays by default: the suggested best shot plus every Favorite, because favourites
 * are protected unless the user opted in to including them.
 */
export function defaultKeepIds(group: SimilarGroup, includeFavorites: boolean): string[] {
  return group.items.filter((i) => i.id === group.bestId || (i.isFavorite && !includeFavorites)).map((i) => i.id);
}

/**
 * What stays, given the photos the user tapped in this list (id -> stays?). Their taps win over
 * the suggestion, also after the group changed because one of its photos vanished. At least
 * one photo always stays.
 */
export function keepIdsFor(group: SimilarGroup, includeFavorites: boolean, choices: Readonly<Record<string, boolean>>): string[] {
  const suggested = new Set(defaultKeepIds(group, includeFavorites));
  const keep = group.items.filter((i) => choices[i.id] ?? suggested.has(i.id)).map((i) => i.id);
  return keep.length > 0 ? keep : [group.bestId];
}

/**
 * Bring groups up to date with the library without rescanning: `current` holds the photos
 * that still exist and are not set aside. Groups left with one photo disappear, so the
 * list can never suggest removing the only copy left. Untouched groups keep identity.
 */
export function pruneGroups(groups: readonly SimilarGroup[], current: ReadonlyMap<string, MediaItem>): SimilarGroup[] {
  const out: SimilarGroup[] = [];
  for (const g of groups) {
    const items = g.items.map((i) => current.get(i.id)).filter((i): i is MediaItem => !!i);
    if (items.length < 2) continue;
    const same = items.length === g.items.length && items.every((it, n) => it.isFavorite === g.items[n].isFavorite);
    out.push(same ? g : { ...g, id: items.map((i) => i.id).join('|'), items, bestId: pickBest(items).id });
  }
  return out;
}

/** Join close fingerprints inside each candidate set into groups. */
export function buildGroups(sets: readonly MediaItem[][], hashes: ReadonlyMap<string, string>): SimilarGroup[] {
  const out: SimilarGroup[] = [];
  const used = new Set<string>();
  for (const set of sets) out.push(...groupsForSet(set, hashes, used));
  return sortGroups(out);
}
