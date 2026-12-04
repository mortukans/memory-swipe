import { describe, expect, it } from 'vitest';
import { shouldAskForRating } from './ratingRule';

describe('shouldAskForRating', () => {
  const now = 1_800_000_000_000;
  it('waits for the third completed session', () => {
    expect(shouldAskForRating(2, 0, 5, now)).toBe(false);
    expect(shouldAskForRating(3, 0, 5, now)).toBe(true);
  });
  it('needs at least one kept memory', () => {
    expect(shouldAskForRating(5, 0, 0, now)).toBe(false);
  });
  it('waits 120 days between prompts', () => {
    expect(shouldAskForRating(9, now - 30 * 86_400_000, 3, now)).toBe(false);
    expect(shouldAskForRating(9, now - 121 * 86_400_000, 3, now)).toBe(true);
  });
});
