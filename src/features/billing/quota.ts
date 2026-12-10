/**
 * A call that a plan quota refused (specs/100-phase-2-saas.md, section 4.8). The backend answers `402` when a better
 * plan exists ("change plan") and `429` when there is none ("wait for it to start again"). The component that says it
 * (`LimitReached`) is the same for the usage page and for any screen whose call came back with one of them.
 */

export type QuotaNotice =
  /** The limit of the plan was reached and another plan has more: offer "Change plan". */
  | { kind: "upgrade"; metric: string | null }
  /** The plan is paid per person and every seat is taken: offer more seats, not another plan. */
  | { kind: "seats" }
  /** The limit was reached and no better plan exists: wait for the count to start again. */
  | { kind: "wait"; metric: string | null };

/**
 * The part of a failed call this reads (an `ApiError` of the client has all of it). It is described here, not imported,
 * because only the DAL may import the client of the backend.
 */
export interface QuotaFailure {
  kind: string;
  status?: number | null;
  body?: unknown;
}

/** `402` answers that are not about a quota of the plan: credits have their own sheet (phase 2d). */
const NOT_A_QUOTA = new Set(["insufficient_credits"]);

const dataOf = (body: unknown): Record<string, unknown> => {
  if (typeof body !== "object" || body === null) return {};
  const data = (body as { data?: unknown }).data;
  return typeof data === "object" && data !== null ? (data as Record<string, unknown>) : {};
};

const metricOf = (data: Record<string, unknown>): string | null =>
  typeof data.metric === "string" && /^[A-Za-z][A-Za-z0-9_.]{0,99}$/.test(data.metric)
    ? data.metric
    : null;

/**
 * The quota notice of a failed call, or `null` when the failure is something else. A `429` is a quota only when the
 * backend names the metric or says `quota_exceeded`: any other `429` is the plain rate limit ("try in a moment").
 */
export function quotaNoticeOf(error: QuotaFailure): QuotaNotice | null {
  if (error.kind !== "http") return null;
  const data = dataOf(error.body);
  const reason = typeof data.reason === "string" ? data.reason : null;
  if (reason !== null && NOT_A_QUOTA.has(reason)) return null;
  if (error.status === 402 && reason === "seats_limit" && data.per_seat === true)
    return { kind: "seats" };
  if (error.status === 402) return { kind: "upgrade", metric: metricOf(data) };
  if (error.status === 429 && (reason === "quota_exceeded" || metricOf(data) !== null))
    return { kind: "wait", metric: metricOf(data) };
  return null;
}
