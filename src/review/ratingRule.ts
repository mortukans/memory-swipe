/** Ask on the 3rd completed session, then at most every 120 days. iOS itself also caps it at 3 per year. */
const FIRST_AT = 3;
const MIN_GAP_MS = 120 * 24 * 3600 * 1000;

/** Pure: should a finished session lead to the rating prompt? */
export function shouldAskForRating(completed: number, lastAt: number, kept: number, now = Date.now()): boolean {
  if (completed < FIRST_AT) return false;
  if (kept < 1) return false; // only after a session that felt good
  return lastAt === 0 || now - lastAt >= MIN_GAP_MS;
}
