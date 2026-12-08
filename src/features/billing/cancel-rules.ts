/**
 * Why a customer cancels. The list is the backend's (`billing.cancel_reasons` of `GET /app/capabilities`): the web keeps
 * no list of its own, it only has a text for each code it knows and falls back to "Other" for a new one. The reason and
 * the comment are optional; the backend keeps both in the subscription so the business panel can count them.
 */
export type CancelReason = string;

/** The reasons that have their own text in the messages (`cancel.reasons.<code>`); any other code reads as "other". */
export const KNOWN_CANCEL_REASONS = [
  "too_expensive",
  "missing_features",
  "not_using",
  "switching",
  "other",
] as const;

/** The key of the text of a reason: its own when the web knows it, else the one of "other". */
export const cancelReasonKey = (code: string): string =>
  (KNOWN_CANCEL_REASONS as readonly string[]).includes(code) ? code : "other";

/** The backend cuts a comment at this many characters. */
export const CANCEL_COMMENT_MAX = 500;

/** Whether `value` is one of the reasons the backend offers (`offered` comes from its capabilities). */
export const isCancelReason = (value: string, offered: readonly string[]): boolean =>
  offered.includes(value);
