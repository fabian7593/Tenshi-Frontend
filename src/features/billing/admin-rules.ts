import type { TableSpec } from "@/lib/table";
import { isSeats } from "./seat-rules";
import type { SubscriptionView } from "./subscription-rules";

/**
 * The rules of the subscriptions of the platform (`/platform/subscriptions`). Pure: the table, the menu of a row and
 * the actions check the same functions, and the backend judges again every time.
 */

/** What the backend can filter the subscriptions by (`GET /subscriptions`; it has no sort). */
export const SUBSCRIPTIONS_TABLE: TableSpec = {
  sorts: [],
  filters: ["status", "plan_code"],
  defaultSize: 25,
};

/** A subscription of the list: the subscription itself and who pays it (a company, or a user in a single-company app). */
export interface SubscriptionRow extends SubscriptionView {
  planName: string;
  organizationId: string | null;
  organizationName: string | null;
  /** The owner of the company, or the user itself in a single-company app. */
  ownerName: string | null;
  ownerEmail: string | null;
  userId: string | null;
}

/** Who a gift goes to: a company (multi-tenant) or a user (single). */
export interface Target {
  kind: "company" | "user";
  id: string;
  label: string;
}

/** How long a gift lasts: with no end (it renews by itself, free), until a day, or one period of the plan. */
export const GIFT_LENGTHS = ["forever", "until", "period"] as const;
export type GiftLength = (typeof GIFT_LENGTHS)[number];
export const isGiftLength = (value: unknown): value is GiftLength =>
  (GIFT_LENGTHS as readonly unknown[]).includes(value);

/**
 * How many people a gift lets in, as the person typed it: `null` when the field is empty (the limit of the plan applies),
 * `"invalid"` when it is not a whole number that can be given.
 */
export function giftSeatsOf(text: string): number | null | "invalid" {
  const typed = text.trim();
  if (typed === "") return null;
  const seats = Number(typed);
  return /^\d+$/.test(typed) && isSeats(seats) ? seats : "invalid";
}

/** When a subscription ends or its period does: the real end of a gift (`null`: it has none), else its period. */
export const lastDayOf = (
  row: Pick<SubscriptionView, "complimentary" | "endsAt" | "currentPeriodEnd">,
): string | null => (row.complimentary ? row.endsAt : row.currentPeriodEnd);

/** What the platform may do with one subscription, from its state and the permissions of the person. */
export interface RowActions {
  changePlan: boolean;
  extend: boolean;
  cancelAtEnd: boolean;
  endNow: boolean;
}

const isOver = (row: Pick<SubscriptionView, "status">): boolean =>
  row.status === "canceled" || row.status === "expired";

/**
 * A gift with no end has no day to move, and one that already ends has nothing to cancel at its end. The platform changes
 * only the plan of a gift: the one of a paid subscription moves money, so the customer changes it (backend 2.1r answers
 * `409 paid_subscription`).
 */
export function rowActions(
  row: Pick<
    SubscriptionView,
    "status" | "cancelAtPeriodEnd" | "complimentary" | "endsAt" | "currentPeriodEnd"
  >,
  has: (permission: string) => boolean,
): RowActions {
  const update = has("subscription.update") && !isOver(row);
  const endsByItself = row.cancelAtPeriodEnd || (row.complimentary && row.endsAt !== null);
  return {
    changePlan: update && row.complimentary,
    extend: update && lastDayOf(row) !== null,
    cancelAtEnd: update && !endsByItself,
    endNow: update,
  };
}

/** A whole-day text from a date field (`YYYY-MM-DD`) as the end of that day in UTC, or `null` when it is not a date. */
export function endOfDay(day: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const date = new Date(`${day}T23:59:59.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== day
    ? null
    : date.toISOString();
}

/** The end of period must be a real day, after `now`. `null` when it is fine, else the code of the problem. */
export function periodEndIssue(day: string, now: Date): "invalid" | "past" | null {
  const iso = endOfDay(day);
  if (iso === null) return "invalid";
  // The day must come after today (UTC): the end of today is still ahead, but it is not "a day in the future"
  return day <= now.toISOString().slice(0, 10) ? "past" : null;
}

/** The date field value (`YYYY-MM-DD`) of an ISO date. */
export const dayOf = (iso: string): string => iso.slice(0, 10);

/** The text a person types to end a subscription now (the name of who pays it). */
export const confirmTextOf = (
  row: Pick<SubscriptionRow, "organizationName" | "ownerEmail" | "planName">,
): string => row.organizationName ?? row.ownerEmail ?? row.planName;
