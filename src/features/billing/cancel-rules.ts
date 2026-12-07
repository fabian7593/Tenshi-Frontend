/**
 * Why a customer cancels: the closed list of the backend (`POST /me/subscription/cancel`). The reason and the comment
 * are optional and go to the audit and the webhooks; nothing is kept in the subscription.
 */
export const CANCEL_REASONS = [
  "too_expensive",
  "missing_features",
  "not_using",
  "switching",
  "other",
] as const;
export type CancelReason = (typeof CANCEL_REASONS)[number];

/** The backend cuts a comment at this many characters. */
export const CANCEL_COMMENT_MAX = 500;

export const isCancelReason = (value: string): value is CancelReason =>
  (CANCEL_REASONS as readonly string[]).includes(value);
