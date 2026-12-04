import { Platform } from 'react-native';
import { useSettings } from '../state/settings';
import { shouldAskForRating } from './ratingRule';

export { shouldAskForRating };

/** Count a completed session and, when the moment is right, show Apple's native rating sheet. */
export async function onSessionCompleted(kept: number): Promise<void> {
  const { settings, update } = useSettings.getState();
  const completed = settings.completedSessions + 1;
  const ask = shouldAskForRating(completed, settings.lastRatingPromptAt, kept);
  await update({ completedSessions: completed, ...(ask ? { lastRatingPromptAt: Date.now() } : {}) });
  if (!ask || Platform.OS === 'web') return;
  try {
    const StoreReview = await import('expo-store-review');
    if (await StoreReview.hasAction()) {
      // Let the session-end screen settle first.
      setTimeout(() => void StoreReview.requestReview().catch(() => undefined), 1200);
    }
  } catch {
    /* not available */
  }
}
