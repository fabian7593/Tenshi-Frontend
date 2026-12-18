import type { ConversationRow } from "./chat-rules";

/** The conversations used today (in the time of the person) and the ones of before, each list as it came. */
export function byDay(
  rows: readonly ConversationRow[],
  now: Date,
): { today: ConversationRow[]; earlier: ConversationRow[] } {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const today: ConversationRow[] = [];
  const earlier: ConversationRow[] = [];
  for (const row of rows) {
    const time = Date.parse(row.updatedAt);
    (Number.isNaN(time) || time < start.getTime() ? earlier : today).push(row);
  }
  return { today, earlier };
}
