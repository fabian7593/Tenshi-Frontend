"use server";

import { revalidatePath } from "next/cache";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { clearPlanIntent } from "@/lib/session/write";
import { forgetPlanIntent, loadBilling, requireContext } from "@/features/auth/server";
import { canManageBilling } from "../access";
import { quoteAction } from "../change-rules";
import { failureOf } from "../failure";
import {
  cancelSubscription,
  changePlan,
  getChangeQuote,
  getMySubscription,
  resumeSubscription,
  startTrial,
  undoChange,
} from "../dal/subscription";
import { CANCEL_COMMENT_MAX, isCancelReason } from "../cancel-rules";
import { moneyRefusal } from "../money-errors";
import { isSeats } from "../seat-rules";
import type { ChangeState, QuoteState, SubscriptionState, TrialState } from "../state";
import { paysByHand } from "../subscription-rules";

/**
 * The actions of "My subscription". Each one asks the session for the right to manage the billing first (hiding a
 * button is comfort; this is the closed door), checks what the browser sent, and lets the backend judge again. A
 * failure comes back as codes, never as the `info` of the backend. A change that has to be paid is not made here: the
 * payment belongs to phase 2b.3, so the action refuses it instead of charging.
 */

const FORBIDDEN: ErrorView = { kind: "forbidden" };
const INVALID: ErrorView = { kind: "refused" };
/** The step needs a payment, which this screen does not make yet (TODO(2b.3)). */
const PAYMENT_NEEDED: ErrorView = { kind: "refused", reason: "payment_needed" };
const OVER_LIMIT: ErrorView = { kind: "refused", reason: "plan_over_limit" };

const PLAN_CODE = /^[a-z0-9][a-z0-9_-]{0,49}$/;
const KEY = /^[A-Za-z0-9._-]{8,64}$/;
const isId = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value > 0;

/** The page of the subscription and of the plans are read again after a change. */
function changed(): void {
  revalidatePath("/billing", "layout");
}

async function allowed() {
  const { session, context } = await requireContext();
  return { session, ok: canManageBilling(context) };
}

/** Starts the free trial of a price with no payment method (`POST /me/subscription`), once per attempt key. */
export async function startTrialAction(
  planCode: string,
  priceId: number,
  idempotencyKey: string,
  seats: number | null = null,
): Promise<TrialState> {
  const { session, ok } = await allowed();
  if (!ok) return { view: FORBIDDEN };
  if (!PLAN_CODE.test(planCode) || !isId(priceId) || !KEY.test(idempotencyKey) || !isSeats(seats))
    return { view: INVALID };
  const result = await startTrial(session, { planCode, priceId, seats }, idempotencyKey);
  if (!result.ok) return failureOf(result.error);
  // No subscription yet: a payment method has to be saved first (the card at the start), which is phase 2b.3
  if (result.value === null) return { view: PAYMENT_NEEDED };
  // The plan the person chose before is used up: it is forgotten on the server (and the cookie of this browser)
  await forgetPlanIntent(session);
  await clearPlanIntent();
  changed();
  return { ok: true, endsAt: result.value.trialEndsAt ?? result.value.currentPeriodEnd };
}

/**
 * What a change would do (`GET /me/subscription/change/quote`): it writes nothing. `seats`: how many people the new price
 * is for, only when it is per person.
 */
export async function quoteChangeAction(
  priceId: number,
  seats: number | null = null,
): Promise<QuoteState> {
  const { session, ok } = await allowed();
  if (!ok) return { view: FORBIDDEN };
  if (!isId(priceId) || !isSeats(seats)) return { view: INVALID };
  const result = await getChangeQuote(session, priceId, seats);
  return result.ok ? { quote: result.value } : failureOf(result.error);
}

/**
 * Makes the change of plan the quote described, only when it charges nothing (going down, or any change during a
 * trial). The action asks for the quote again and refuses one that charges: that payment is phase 2b.3.
 */
export async function changePlanAction(
  priceId: number,
  idempotencyKey: string,
  seats: number | null = null,
): Promise<ChangeState> {
  const { session, ok } = await allowed();
  if (!ok) return { view: FORBIDDEN };
  if (!isId(priceId) || !KEY.test(idempotencyKey) || !isSeats(seats)) return { view: INVALID };
  const quote = await getChangeQuote(session, priceId, seats);
  if (!quote.ok) return failureOf(quote.error);
  // The plan does not fit what the company has: the backend would refuse it, so the screen says what to adjust
  if (quote.value.over.length > 0) return { view: OVER_LIMIT, over: [...quote.value.over] };
  if (quoteAction(quote.value) === "pay") return { view: PAYMENT_NEEDED };
  const result = await changePlan(session, { priceId, seats }, idempotencyKey);
  if (!result.ok) return failureOf(result.error);
  changed();
  return {
    ok: true,
    scheduled: result.value.status === "scheduled",
    effectiveAt: result.value.effectiveAt,
  };
}

/** Takes back the downgrade that waits for the end of the period (`POST /me/subscription/change/cancel`). */
export async function undoChangeAction(): Promise<SubscriptionState> {
  const { session, ok } = await allowed();
  if (!ok) return { view: FORBIDDEN };
  const result = await undoChange(session);
  if (!result.ok) return { view: errorViewOf(result.error) };
  changed();
  return { ok: true };
}

/** Cancels at the end of the period, with a reason and a comment that are both optional. */
export async function cancelSubscriptionAction(
  reason: string,
  comment: string,
): Promise<SubscriptionState> {
  const { session, ok } = await allowed();
  if (!ok) return { view: FORBIDDEN };
  const note = comment.trim();
  const offered = (await loadBilling()).cancelReasons;
  if ((reason !== "" && !isCancelReason(reason, offered)) || note.length > CANCEL_COMMENT_MAX)
    return { view: INVALID };
  const result = await cancelSubscription(session, {
    reason: reason === "" ? null : reason,
    comment: note === "" ? null : note,
  });
  if (!result.ok) return { view: errorViewOf(result.error) };
  changed();
  return { ok: true };
}

/** Takes back the cancel while the period has not ended (`POST /me/subscription/resume`); nothing is charged. */
export async function resumeSubscriptionAction(): Promise<SubscriptionState> {
  const { session, ok } = await allowed();
  if (!ok) return { view: FORBIDDEN };
  const result = await resumeSubscription(session);
  if (!result.ok) return { view: moneyRefusal("resume", result.error) };
  changed();
  // A provider that had already ended it does not charge any more: who pays the next period is read again
  const mine = await getMySubscription(session);
  const now = mine.ok ? mine.value.subscription : null;
  return { ok: true, byHand: now !== null && paysByHand(now) };
}

/**
 * The screen that chooses the plan used the plan of the price page: the cookie of this browser is not needed any more.
 * The plan the SERVER keeps stays (it follows the person to any device) until they subscribe or start the trial.
 */
export async function consumePlanIntentAction(): Promise<void> {
  await requireContext();
  await clearPlanIntent();
}
