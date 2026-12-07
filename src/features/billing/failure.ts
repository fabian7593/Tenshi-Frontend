import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { quotaNoticeOf, type QuotaNotice } from "./quota";

/**
 * What an action of billing hands to the screen when the backend refused: the codes to write the error with, and, when
 * the refusal was a quota of the plan (`402` or `429`), the notice that the one component `LimitReached` draws.
 */
export interface Failure {
  view: ErrorView;
  quota?: QuotaNotice;
}

export function failureOf(error: Parameters<typeof errorViewOf>[0]): Failure {
  const quota = quotaNoticeOf(error);
  return quota === null ? { view: errorViewOf(error) } : { view: errorViewOf(error), quota };
}
