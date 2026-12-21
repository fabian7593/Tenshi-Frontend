import type { SessionContext, SupportMode } from "@/lib/session";
import type { TableSpec } from "@/lib/table";

/**
 * The rules of the platform console of the companies (spec 110, section 16): which actions a company offers for its
 * status and the permissions of the person, what a support visit blocks and how the banner tells the time. Pure: the
 * screens only draw what these functions say. Hiding and disabling are comfort; the backend checks every call again.
 */

/** The status of a company in the list of the platform (`GET /organization/get_all?status=`). */
export const COMPANY_STATUSES = ["active", "suspended", "closed"] as const;
export type CompanyStatus = (typeof COMPANY_STATUSES)[number];

/** What the backend can sort and filter the companies by. */
export const COMPANIES_TABLE: TableSpec = {
  sorts: ["name", "status", "created_date"],
  filters: ["status", "kind"],
  defaultSort: { sort: "name", order: "asc" },
};

/** The kinds of company the console filters by (backend 2.1p, `?kind=`). */
export const COMPANY_KINDS = ["standard", "agency", "client"] as const;

/** The members of one company in the console: searched and filtered by state by the backend, oldest first. */
export const CONSOLE_MEMBERS_TABLE: TableSpec = {
  sorts: [],
  filters: ["status"],
};

/** The reason of a suspension: 3 to 500 characters once trimmed (the same bounds as the backend). */
export const REASON_MIN = 3;
export const REASON_MAX = 500;

export const isCompanyStatus = (value: string): value is CompanyStatus =>
  (COMPANY_STATUSES as readonly string[]).includes(value);

/** What the detail page of a company offers to this person: each button shows only when it is `true`. */
export interface CompanyActions {
  rename: boolean;
  suspend: boolean;
  reactivate: boolean;
  /** The closing section: the preview, the typed confirmation and the undo of a scheduled closing. */
  close: boolean;
  support: boolean;
}

/**
 * The actions of one company. A closed company has none (the backend answers 409 `organization_closed`). Suspending
 * and reactivating are two sides of the same permission, shown by the status. Entering as support needs the project to
 * allow it (`supportAccess` is not `off`) and the permission.
 */
export function companyActions(input: {
  status: CompanyStatus;
  has: (permission: string) => boolean;
  supportAccess: "off" | "read" | "write";
}): CompanyActions {
  const { status, has } = input;
  const open = status !== "closed";
  return {
    rename: open && has("organization.update"),
    suspend: status === "active" && has("organization.suspend"),
    reactivate: status === "suspended" && has("organization.suspend"),
    close: open && has("organization.close"),
    support: open && input.supportAccess !== "off" && has("organization.support_access"),
  };
}

/** Why an action is blocked during a support visit: it only looks, or it may not do this one thing. */
export type SupportBlock = "read_only" | "not_allowed";

/** What a visit in `write` mode may never do (the backend answers 403 `support_not_allowed`). */
const NEVER_BY_SUPPORT: ReadonlySet<string> = new Set([
  "organization.transfer",
  "organization.close",
]);

/**
 * Whether the visit blocks the action that needs `permission`: `read` blocks every change, `write` blocks handing the
 * company over and closing it. `null`: nothing blocks it (no visit, or the visit may do it).
 */
export function blockedBySupport(
  mode: SupportMode | null,
  permission: string,
): SupportBlock | null {
  if (mode === null) return null;
  if (mode === "read") return "read_only";
  return NEVER_BY_SUPPORT.has(permission) ? "not_allowed" : null;
}

/** Whether the visit is over at `now` (the exact time counts as over). */
export const isVisitOver = (until: string, now: number): boolean => Date.parse(until) <= now;

/** The clock time a visit ends at, in the language of the person ("3:40 PM" or "15:40"). */
export function visitEndTime(until: string, locale: string, timeZone?: string): string {
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    ...(timeZone === undefined ? {} : { timeZone }),
  }).format(new Date(until));
}

/** How long a visit lasted, in whole minutes (at least 1): up to its end, or to the time it was meant to end. */
export function visitMinutes(startedAt: string, endedAt: string | null, endsAt: string): number {
  const start = Date.parse(startedAt);
  const planned = Date.parse(endsAt);
  const end = Math.min(endedAt === null ? planned : Date.parse(endedAt), planned);
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.max(1, Math.round((end - start) / 60_000));
}

/** The time now, in epoch milliseconds: one place to ask for it, so the screens receive it as a plain number. */
export const clockNow = (): number => Date.now();

/** Whole days from `now` to an ISO date (a day started counts as one); `null` without a date. */
export function daysUntil(iso: string | null, now: number = Date.now()): number | null {
  if (iso === null) return null;
  return Math.max(0, Math.ceil((Date.parse(iso) - now) / 86_400_000));
}

/**
 * Who may leave the company: a member of it. Not the owner (they hand it over or close it), nor who works in it without
 * being a member: the people of its agency and a support visit of the platform, who have their own way back.
 */
export const mayLeave = (
  context: Pick<SessionContext, "role" | "agencyAccess" | "support">,
): boolean =>
  context.role.systemKey !== "owner" && context.agencyAccess === null && context.support === null;

/** The id of a company that goes into a path of the backend: the plain characters of an id, nothing else. */
export const COMPANY_ID = /^[A-Za-z0-9_-]{1,64}$/;
