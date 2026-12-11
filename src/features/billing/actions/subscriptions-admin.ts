"use server";

import { revalidatePath } from "next/cache";
import { getTimeZone } from "next-intl/server";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { endOfDayIn } from "@/lib/i18n/day";
import { can } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { isGiftLength, periodEndIssue, type GiftLength } from "../admin-rules";
import {
  changeSubscription,
  giveSubscription,
  searchCompanies,
  searchUsers,
  type SubscriptionChange,
} from "../dal/subscriptions-admin";
import { isSeats } from "../seat-rules";
import type { SubscriptionState, TargetsState } from "../state";

/**
 * The actions of the platform on the subscriptions of everyone: give a plan, change it, extend it, cancel it at the end
 * of the period and end it now. Each one asks for its permission first (hiding a button is comfort; this is the closed
 * door), checks what the browser sent, and lets the backend judge again; the backend also keeps every change in its
 * audit. A failure comes back as codes, never as the `info` of the backend.
 */

const FORBIDDEN: ErrorView = { kind: "forbidden" };
const INVALID: ErrorView = { kind: "refused" };

const PLAN_CODE = /^[a-z0-9][a-z0-9_-]{0,49}$/;
/** The end of a day that is still to come, in the zone of the dates on the screen; `null` when the day will not do. */
async function lastMomentOf(day: string): Promise<string | null> {
  const zone = await getTimeZone();
  return periodEndIssue(day, new Date(), zone) === null ? endOfDayIn(day, zone) : null;
}

/** An id of a company or a user, as the backend writes it: letters, digits, `_` and `-`. */
const TARGET_ID = /^[A-Za-z0-9_-]{1,64}$/;
const isId = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value > 0;

/** The lists of the platform and the page of a company are read again after a change. */
function changed(): void {
  revalidatePath("/platform/subscriptions", "layout");
  revalidatePath("/platform/organizations", "layout");
}

/**
 * Gives a plan with no payment: to a company in a multi-tenant app, to a user in a single-company one. `length` is one of
 * the three shapes of a gift; `lastDay` is read only for "until a date". `seats` is how many people fit with it (`null`:
 * what the plan says).
 */
export async function giveSubscriptionAction(
  kind: "company" | "user",
  targetId: string,
  planCode: string,
  length: GiftLength,
  lastDay: string,
  seats: number | null = null,
): Promise<SubscriptionState> {
  const { session, context } = await requireContext();
  if (!can(context, "subscription.create")) return { view: FORBIDDEN };
  const right = kind === (context.tenancy === "multi" ? "company" : "user");
  if (!right || !TARGET_ID.test(targetId) || !PLAN_CODE.test(planCode) || !isGiftLength(length))
    return { view: INVALID };
  if (!isSeats(seats)) return { view: INVALID };
  const end = length === "until" ? await lastMomentOf(lastDay) : null;
  if (length === "until" && end === null) return { view: INVALID };
  const result = await giveSubscription(
    session,
    { kind, id: targetId, label: "" },
    {
      planCode,
      forever: length === "forever",
      periodEnd: end,
      seats,
    },
  );
  if (!result.ok) return { view: errorViewOf(result.error) };
  changed();
  return { ok: true };
}

async function update(id: number, change: SubscriptionChange): Promise<SubscriptionState> {
  const { session, context } = await requireContext();
  if (!can(context, "subscription.update")) return { view: FORBIDDEN };
  if (!isId(id)) return { view: INVALID };
  const result = await changeSubscription(session, id, change);
  if (!result.ok) return { view: errorViewOf(result.error) };
  changed();
  return { ok: true };
}

/** Moves a gift to another plan, or changes how many people fit with it, with no payment. Only what changed is sent. */
export async function changeGiftAction(
  id: number,
  change: { planCode?: string; seats?: number | null },
): Promise<SubscriptionState> {
  const { planCode, seats } = change;
  if (planCode !== undefined && !PLAN_CODE.test(planCode)) return { view: INVALID };
  if (seats !== undefined && !isSeats(seats)) return { view: INVALID };
  return update(id, {
    ...(planCode === undefined ? {} : { planCode }),
    ...(seats === undefined ? {} : { seats }),
  });
}

/** Sets the last day of the period (a day in the future). */
export async function extendSubscriptionAction(
  id: number,
  periodDay: string,
): Promise<SubscriptionState> {
  const end = await lastMomentOf(periodDay);
  if (end === null) return { view: INVALID };
  return update(id, { periodEnd: end });
}

/** The subscription stays until the end of the period and is not renewed. */
export async function cancelSubscriptionAtEndAction(id: number): Promise<SubscriptionState> {
  return update(id, { cancelAtPeriodEnd: true });
}

/** Ends the subscription now (`status: canceled`): the access stops at once and nothing is refunded. */
export async function endSubscriptionNowAction(id: number): Promise<SubscriptionState> {
  return update(id, { status: "canceled" });
}

/** The companies (or, in a single-company app, the users) that a gift can go to, matching what was typed. */
export async function searchTargetsAction(text: string): Promise<TargetsState> {
  const { session, context } = await requireContext();
  if (!can(context, "subscription.create")) return { targets: [], view: FORBIDDEN };
  const q = text.trim().slice(0, 200);
  const result =
    context.tenancy === "multi" ? await searchCompanies(session, q) : await searchUsers(session, q);
  return result.ok ? { targets: result.value } : { targets: [], view: errorViewOf(result.error) };
}
