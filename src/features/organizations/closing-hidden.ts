/**
 * The closing notice can be hidden by the person, for that company and that closing date, until the closing day. In
 * the last days before the closing it cannot be hidden any more: it always shows.
 */

/** In the last 7 days before the closing the notice has no close button and always shows. */
export const CLOSING_ALWAYS_SHOWN_DAYS = 7;

const DAY_MS = 86_400_000;

/** The closing date as the cookie keeps it: a changed date (undone, then scheduled again) is another stamp. */
export const closingStamp = (closesAt: string): string => String(Date.parse(closesAt));

/** True while the closing is more than 7 days away: only then the person may hide the notice. */
export function canHideClosing(closesAt: string, now: number = Date.now()): boolean {
  const at = Date.parse(closesAt);
  return Number.isFinite(at) && at - now > CLOSING_ALWAYS_SHOWN_DAYS * DAY_MS;
}

/** True when the notice stays hidden: the person hid this very closing date and it is not in its last 7 days. */
export function isClosingHidden(
  closesAt: string,
  hiddenStamp: string | null,
  now: number = Date.now(),
): boolean {
  return (
    hiddenStamp !== null && hiddenStamp === closingStamp(closesAt) && canHideClosing(closesAt, now)
  );
}
