import type { ApiError } from "../tenshi/types";

/**
 * What a refused call asks of the person: the one sheet of the app for a `402` or a quota `429` (specs/100-phase-2-saas.md,
 * sections 4 and 4.8). It is decided in ONE place, the client of the API, and never per screen: any call of any screen
 * that is refused this way leaves the same small note for the browser, which opens the sheet.
 *
 * - `credits`: the owner has not enough credits (`402 insufficient_credits`): the sheet offers "Buy credits". When the
 *   refusal names an action with a price, the note carries what it costs and what there is, so the sheet says "This action
 *   costs 5 credits and you have 2". In the space of a client whose agency pays the credits (`paid_by_agency`) the note names
 *   the agency: there is nothing to buy, the sheet says who to ask.
 * - `seats`: one more person does not fit in a plan paid per person (`402 seats_limit` with `per_seat`): the sheet sells one
 *   more seat, with its price.
 * - `upgrade`: a quota, a limit or a feature of the plan (any other `402`): the sheet offers "Change plan". When the refusal
 *   says the limit and how much is used (`limit`, `used`), the note carries them, so the sheet says "Your plan allows 3 client
 *   workspaces and you already use 3".
 * - `wait`: a quota that no plan raises (`429 quota_exceeded`): the sheet only says when the count starts again.
 * - `cap`: a monthly cap of the AI the owner set is used up (`402 credit_cap`, phase 3): of the whole company (`wallet`) or
 *   of the person; the sheet says which, how much was used and when it starts again. Buying credits does not raise it.
 *
 * Pure module (the server writes the note, the browser reads it).
 */
export type Need =
  | { kind: "credits"; cost: number | null; available: number | null; agency?: string }
  | { kind: "seats" }
  | { kind: "upgrade"; metric: string | null; limit?: number; used?: number }
  | { kind: "wait"; metric: string | null; resetsAt: string | null }
  | {
      kind: "cap";
      cap: "wallet" | "person";
      limit: number | null;
      used: number | null;
      resetsAt: string | null;
    };

/** The cookie that carries the note from the server to the browser. It holds no secret and lives for two minutes. */
export const NEED_COOKIE = "tenshi_need";
export const NEED_MAX_AGE_SECONDS = 120;

/**
 * The stable codes of `data.reason` this module reads (the backend sends one on every 402 and on every quota or rate-limit
 * 429; the text of the message is for humans and is never read).
 */
const REASON_NO_CREDITS = "insufficient_credits";
const REASON_QUOTA = "quota_exceeded";
const REASON_SEATS = "seats_limit";
const REASON_CAP = "credit_cap";

const METRIC = /^[A-Za-z][A-Za-z0-9_.]{0,99}$/;

const dataOf = (body: unknown): Record<string, unknown> => {
  if (typeof body !== "object" || body === null) return {};
  const data = (body as { data?: unknown }).data;
  return typeof data === "object" && data !== null ? (data as Record<string, unknown>) : {};
};

const metricOf = (data: Record<string, unknown>): string | null =>
  typeof data.metric === "string" && METRIC.test(data.metric) ? data.metric : null;

const isCost = (value: number): boolean => Number.isSafeInteger(value) && value > 0;

/** A count of credits of a cap (0 is a cap too: "no AI"). */
const countOf = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;

/** The limit of the plan and how much of it is used, only when the refusal says both. */
const limitOf = (data: Record<string, unknown>): { limit?: number; used?: number } => {
  const limit = countOf(data.limit);
  const used = countOf(data.used);
  return limit === null || used === null ? {} : { limit, used };
};

/** What the refused action costs: only when the refusal names one (`data.action`), because the text says "This action costs". */
const costOf = (data: Record<string, unknown>): number | null =>
  typeof data.action === "string" && typeof data.credits === "number" && isCost(data.credits)
    ? data.credits
    : null;

/** The credits there are (`data.available`), next to what the action costs. */
const availableOf = (data: Record<string, unknown>): number | null =>
  typeof data.available === "number" && Number.isSafeInteger(data.available) && data.available >= 0
    ? data.available
    : null;

/** The agency that pays the credits of this space, short enough for a cookie; nothing when the space pays its own. */
const withAgency = (name: unknown): { agency?: string } =>
  typeof name === "string" && name.trim() !== "" ? { agency: name.trim().slice(0, 150) } : {};

/** When the count starts again: `data.resets_at` of the backend, else the `Retry-After` header, else unknown. */
const resetsAtOf = (
  data: Record<string, unknown>,
  retryAfter: number | null,
  now: Date,
): string | null => {
  const time = typeof data.resets_at === "string" ? Date.parse(data.resets_at) : Number.NaN;
  if (!Number.isNaN(time)) return new Date(time).toISOString();
  return retryAfter === null ? null : new Date(now.getTime() + retryAfter * 1000).toISOString();
};

/**
 * The need of a failed call, or `null` when the failure is something else. It reads only the status and `data.reason`:
 *   402 `insufficient_credits` → credits; 402 `seats_limit` of a plan paid per person → seats; any other 402 (a quota a better
 *   plan raises, a feature or a limit of the plan) → upgrade;
 *   429 `quota_exceeded` → wait. A plain rate limit (429 `rate_limited`, `provider_rate_limited`) is not a need.
 */
export function needOf(error: ApiError, now: Date = new Date()): Need | null {
  if (error.kind !== "http") return null;
  const data = dataOf(error.body);
  const reason = typeof data.reason === "string" ? data.reason : null;
  if (error.status === 402) {
    if (reason === REASON_NO_CREDITS)
      return {
        kind: "credits",
        cost: costOf(data),
        available: availableOf(data),
        ...withAgency(data.paid_by_agency),
      };
    if (reason === REASON_CAP) {
      return {
        kind: "cap",
        cap: data.cap === "wallet" ? "wallet" : "person",
        limit: countOf(data.limit),
        used: countOf(data.used),
        resetsAt: resetsAtOf(data, null, now),
      };
    }
    if (reason === REASON_SEATS && data.per_seat === true) return { kind: "seats" };
    return { kind: "upgrade", metric: metricOf(data), ...limitOf(data) };
  }
  if (error.status === 429 && reason === REASON_QUOTA) {
    return {
      kind: "wait",
      metric: metricOf(data),
      resetsAt: resetsAtOf(data, error.retryAfter, now),
    };
  }
  return null;
}

/**
 * The note as text for the cookie: `credits~<cost>~<available>~<agency>`, `seats`, `upgrade~<metric>`, `wait~<metric>~<date>` or
 * `cap~<wallet|person>~<limit>~<used>~<date>` (empty parts are kept).
 */
export function encodeNeed(need: Need): string {
  if (need.kind === "cap")
    return `cap~${need.cap}~${String(need.limit ?? "")}~${String(need.used ?? "")}~${need.resetsAt ?? ""}`;
  if (need.kind === "credits")
    return `credits~${String(need.cost ?? "")}~${String(need.available ?? "")}${need.agency === undefined ? "" : `~${need.agency.replaceAll("~", "-")}`}`;
  if (need.kind === "seats") return "seats";
  if (need.kind === "upgrade")
    return `upgrade~${need.metric ?? ""}${need.limit === undefined || need.used === undefined ? "" : `~${String(need.limit)}~${String(need.used)}`}`;
  return `wait~${need.metric ?? ""}~${need.resetsAt ?? ""}`;
}

/** Reads the cookie back; anything that is not a note this module wrote is ignored (`null`). */
export function decodeNeed(value: string | null | undefined): Need | null {
  if (value === undefined || value === null || value === "") return null;
  const [kind, metric = "", resetsAt = "", ...rest] = value.split("~");
  const safeMetric = METRIC.test(metric) ? metric : null;
  if (kind === "cap") {
    const count = (text: string) => (/^\d{1,15}$/.test(text) ? Number(text) : null);
    const time = Date.parse(rest[1] ?? "");
    return {
      kind: "cap",
      cap: metric === "wallet" ? "wallet" : "person",
      limit: count(resetsAt),
      used: count(rest[0] ?? ""),
      resetsAt: Number.isNaN(time) ? null : new Date(time).toISOString(),
    };
  }
  if (kind === "credits") {
    const whole = (text: string) => (/^\d{1,15}$/.test(text) ? Number(text) : null);
    const cost = whole(metric);
    return {
      kind: "credits",
      cost: cost !== null && isCost(cost) ? cost : null,
      available: whole(resetsAt),
      ...withAgency(rest[0]),
    };
  }
  if (kind === "seats") return { kind: "seats" };
  if (kind === "upgrade") {
    const count = (text: string) => (/^\d{1,15}$/.test(text) ? Number(text) : null);
    const limit = count(resetsAt);
    const used = count(rest[0] ?? "");
    return {
      kind: "upgrade",
      metric: safeMetric,
      ...(limit === null || used === null ? {} : { limit, used }),
    };
  }
  if (kind === "wait") {
    const time = Date.parse(resetsAt);
    return {
      kind: "wait",
      metric: safeMetric,
      resetsAt: Number.isNaN(time) ? null : new Date(time).toISOString(),
    };
  }
  return null;
}

/** The note in a `document.cookie` text, or `null`. */
export function needFromCookies(cookieText: string): Need | null {
  const found = cookieText
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${NEED_COOKIE}=`));
  if (found === undefined) return null;
  try {
    return decodeNeed(decodeURIComponent(found.slice(NEED_COOKIE.length + 1)));
  } catch {
    return null;
  }
}
