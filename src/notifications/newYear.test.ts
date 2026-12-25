import { describe, expect, it, vi } from 'vitest';
import { groupByMonth, onThisDay } from '../collections';
import type { MediaItem } from '../media/types';
import { shouldAskForRating } from '../review/ratingRule';
import { msUntilTomorrow, startOfDay } from '../ui/day';

const planned: { date: Date; body: string }[] = [];
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { DATE: 'date' },
  cancelAllScheduledNotificationsAsync: async () => void (planned.length = 0),
  scheduleNotificationAsync: async (n: { content: { body: string }; trigger: { date: Date } }) =>
    void planned.push({ date: n.trigger.date, body: n.content.body }),
}));
const { scheduleReminders } = await import('./reminders');

const at = (id: string, y: number, m: number, d: number, h = 12): MediaItem => ({
  id, kind: 'photo', creationTime: new Date(y, m - 1, d, h).getTime(), modificationTime: null, durationSec: null, width: 1, height: 1, isFavorite: false,
});

describe('New Year', () => {
  it('reminders planned in December carry on into January with the right day and count', async () => {
    const items = [at('dec31', 2025, 12, 31, 23), at('jan1a', 2026, 1, 1, 0), at('jan1b', 2024, 1, 1, 23), at('jan2', 2027, 1, 2)];
    await scheduleReminders(items, 9, { title: 't', body: (n) => String(n) }, new Date(2026, 11, 28, 20));
    expect(planned.map((p) => [p.date.getFullYear(), p.date.getMonth() + 1, p.date.getDate(), p.date.getHours(), p.body])).toEqual([
      [2026, 12, 31, 9, '1'],
      [2027, 1, 1, 9, '2'],
    ]);
  });

  it('on 1 January last New Year is a memory, but the hours-old photos of 31 December are not', () => {
    const items = [at('last', 2026, 1, 1), at('party', 2026, 12, 31, 23), at('now', 2027, 1, 1, 0)];
    expect(onThisDay(items, new Date(2027, 0, 1, 0, 5)).map((i) => i.id)).toEqual(['last']);
  });

  it('December and January are separate chapters, newest first', () => {
    expect(groupByMonth([at('a', 2026, 12, 31, 23), at('b', 2027, 1, 1, 0)]).map((b) => b.key)).toEqual(['2027-01', '2026-12']);
  });

  it('the day changes at local midnight, over the year end too', () => {
    const late = new Date(2026, 11, 31, 23, 59, 59);
    const next = new Date(late.getTime() + msUntilTomorrow(late));
    expect(startOfDay(next)).toBe(new Date(2027, 0, 1).getTime());
  });

  it('the rating prompt interval spans the year end', () => {
    const asked = new Date(2026, 9, 1).getTime();
    expect(shouldAskForRating(9, asked, 3, new Date(2027, 0, 2).getTime())).toBe(false);
    expect(shouldAskForRating(9, asked, 3, new Date(2027, 1, 15).getTime())).toBe(true);
  });
});
