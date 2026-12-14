/**
 * A page tells the balance chip of the top bar that its credits changed (an answer of the AI was charged), so the chip
 * reads them again at once instead of at the next minute or page. It lives in lib because the chip (feature credits) and
 * who spends (other features) must not import each other.
 */
export const CREDITS_CHANGED = "tenshi:credits-changed";

/** Say that the credits of this page changed; the chip reads them again. */
export function announceCreditsChanged(): void {
  window.dispatchEvent(new Event(CREDITS_CHANGED));
}
