import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { overOfError, type PlanOver } from "./plan-fit-rules";
import { quotaNoticeOf, type QuotaNotice } from "./quota";

/**
 * What an action of billing hands to the screen when the backend refused: the codes to write the error with, and, when
 * the refusal was a quota of the plan (`402` or `429`), the notice that the one component `LimitReached` draws. A move to
 * a plan that does not fit (`409 plan_over_limit`) also brings what is over, for the notice `OverNotice`.
 */
export interface Failure {
  view: ErrorView;
  quota?: QuotaNotice;
  over?: PlanOver[];
}

export function failureOf(error: Parameters<typeof errorViewOf>[0]): Failure {
  const view = errorViewOf(error);
  const quota = quotaNoticeOf(error);
  const over = overOfError(error);
  return {
    view,
    ...(quota === null ? {} : { quota }),
    ...(over === null ? {} : { over }),
  };
}
