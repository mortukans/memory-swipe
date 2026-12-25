import { describe, expect, it } from 'vitest';
import type { MediaItem } from '../media/types';
import { buildGroups, candidateSets, defaultKeepIds, dHashFromRGBA, groupsForSet, hamming, pickBest, pruneGroups, sortGroups } from './core';

const photo = (id: string, t: number, extra: Partial<MediaItem> = {}): MediaItem => ({
  id,
  kind: 'photo',
  creationTime: t,
  modificationTime: null,
  durationSec: null,
  width: 1000,
  height: 1000,
  isFavorite: false,
  ...extra,
});

function gradient(seed: number): Uint8Array {
  const px = new Uint8Array(9 * 8 * 4);
  for (let p = 0; p < 72; p++) {
    const v = (p * 37 + seed * 101) % 256;
    px.set([v, v, v, 255], p * 4);
  }
  return px;
}

describe('candidateSets', () => {
  it('groups shots taken within a minute and ignores lone photos', () => {
    const sets = candidateSets([photo('a', 0), photo('b', 20_000), photo('c', 50_000), photo('d', 10 * 60_000)]);
    expect(sets.map((s) => s.map((i) => i.id))).toEqual([['a', 'b', 'c']]);
  });
  it('finds exact copies far apart in time', () => {
    const t = 1_700_000_000_000;
    const sets = candidateSets([photo('x', t), photo('y', t + 3 * 86_400_000), photo('z', t, { id: 'z' })]);
    expect(sets.some((s) => s.map((i) => i.id).sort().join() === 'x,z')).toBe(true);
  });
  it('skips videos', () => {
    expect(candidateSets([photo('a', 0, { kind: 'video' }), photo('b', 1000, { kind: 'video' })])).toEqual([]);
  });
});

describe('dHash + hamming', () => {
  it('identical pixels hash the same', () => {
    expect(hamming(dHashFromRGBA(gradient(1)), dHashFromRGBA(gradient(1)))).toBe(0);
  });
  it('different images are far apart', () => {
    expect(hamming(dHashFromRGBA(gradient(1)), dHashFromRGBA(gradient(7)))).toBeGreaterThan(10);
  });
});

describe('buildGroups', () => {
  it('joins near-identical shots and labels duplicates', () => {
    const items = [photo('a', 0), photo('b', 1000), photo('c', 2000)];
    const hashes = new Map([
      ['a', 'ffff0000ffff0000'],
      ['b', 'ffff0000ffff0001'],
      ['c', '00000000000000ff'],
    ]);
    const groups = buildGroups([items], hashes);
    expect(groups).toHaveLength(1);
    expect(groups[0].kind).toBe('duplicate');
    expect(groups[0].items.map((i) => i.id).sort()).toEqual(['a', 'b']);
  });
  it('labels looser matches as similar', () => {
    const hashes = new Map([
      ['a', 'ffff0000ffff0000'],
      ['b', 'ffff0000ffff00ff'],
    ]);
    expect(buildGroups([[photo('a', 0), photo('b', 1)]], hashes)[0].kind).toBe('similar');
  });
});

describe('groupsForSet (incremental)', () => {
  it('accumulated set-by-set equals buildGroups', () => {
    const set1 = [photo('a', 0), photo('b', 1000), photo('c', 2000)];
    const set2 = [photo('d', 100_000), photo('e', 101_000)];
    const hashes = new Map([
      ['a', 'ffff0000ffff0000'],
      ['b', 'ffff0000ffff0001'],
      ['c', '00000000000000ff'],
      ['d', 'aaaaaaaaaaaaaaaa'],
      ['e', 'aaaaaaaaaaaaaaab'],
    ]);
    const used = new Set<string>();
    const incremental = sortGroups([...groupsForSet(set1, hashes, used), ...groupsForSet(set2, hashes, used)]);
    expect(incremental).toEqual(buildGroups([set1, set2], hashes));
  });

  it('shares `used` so a photo is never placed in two groups', () => {
    const hashes = new Map([
      ['a', 'ffff0000ffff0000'],
      ['b', 'ffff0000ffff0001'],
    ]);
    const used = new Set<string>();
    const first = groupsForSet([photo('a', 0), photo('b', 1)], hashes, used);
    expect(first).toHaveLength(1);
    // 'a' and 'b' are already used, so an overlapping later set yields nothing.
    expect(groupsForSet([photo('a', 0), photo('b', 1)], hashes, used)).toHaveLength(0);
  });
});

describe('pickBest', () => {
  it('prefers a favourite, then resolution', () => {
    expect(pickBest([photo('a', 0, { width: 4000 }), photo('b', 0, { isFavorite: true })]).id).toBe('b');
    expect(pickBest([photo('a', 0, { width: 4000 }), photo('b', 0)]).id).toBe('a');
  });
});

describe('what a group keeps by default', () => {
  const p = (id: string, isFavorite = false): MediaItem => ({ id, kind: 'photo', creationTime: 1, modificationTime: 1, durationSec: null, width: 10, height: 10, isFavorite });
  const g = { id: 'a|b|c', kind: 'similar' as const, items: [p('a', true), p('b', true), p('c')], bestId: 'a' };
  it('protects every favourite, not just the best shot', () => {
    expect(defaultKeepIds(g, false)).toEqual(['a', 'b']);
  });
  it('respects the "Include favourites" opt-in', () => {
    expect(defaultKeepIds(g, true)).toEqual(['a']);
  });
  it('pruning leaves an unchanged group untouched and picks up a new favourite', () => {
    const cur = new Map(g.items.map((i) => [i.id, i]));
    expect(pruneGroups([g], cur)[0]).toBe(g);
    cur.set('c', p('c', true));
    expect(defaultKeepIds(pruneGroups([g], cur)[0], false)).toEqual(['a', 'b', 'c']);
  });
});
