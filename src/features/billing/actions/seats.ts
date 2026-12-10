"use server";

import { revalidatePath } from "next/cache";
import type { ErrorView } from "@/lib/api-error";
import { requireContext } from "@/features/auth/server";
import { canManageBilling } from "../access";
import { quoteAction } from "../change-rules";
import { loadSeatOffer } from "../dal/seat-offer";
import { changeSeats, getSeatsQuote } from "../dal/subscription";
import { failureOf } from "../failure";
import { isSeats, type SeatOfferView } from "../seat-rules";
import type { ChangeState, QuoteState } from "../state";

/**
 * More or fewer seats of a plan paid per person. The number is always the TOTAL the company wants, never the difference.
 * Each action asks first for the right to manage the billing (hiding the button is comfort; this is the closed door) and
 * the backend judges again. More seats that cost something are paid in the checkout, never here.
 */

const FORBIDDEN: ErrorView = { kind: "forbidden" };
const INVALID: ErrorView = { kind: "refused" };
const PAYMENT_NEEDED: ErrorView = { kind: "refused", reason: "payment_needed" };
const OVER_LIMIT: ErrorView = { kind: "refused", reason: "plan_over_limit" };

const KEY = /^[A-Za-z0-9._-]{8,64}$/;

/** What one more seat costs, for the sheet that a refused call opens (`null`: the plan is not paid per person). */
export async function seatOfferAction(): Promise<SeatOfferView | null> {
  const { session, context } = await requireContext();
  return loadSeatOffer(session, context);
}

/** What having that many seats would do (`GET /me/subscription/seats/quote`): it writes nothing. */
export async function quoteSeatsAction(seats: number): Promise<QuoteState> {
  const { session, context } = await requireContext();
  if (!canManageBilling(context)) return { view: FORBIDDEN };
  if (!isSeats(seats)) return { view: INVALID };
  const result = await getSeatsQuote(session, seats);
  return result.ok ? { quote: result.value } : failureOf(result.error);
}

/**
 * Changes the seats when it charges nothing: fewer, a free trial, or an amount too small to charge. The quote is asked
 * for again, so a number that has to be paid is refused here and goes through the checkout.
 */
export async function changeSeatsAction(
  seats: number,
  idempotencyKey: string,
): Promise<ChangeState> {
  const { session, context } = await requireContext();
  if (!canManageBilling(context)) return { view: FORBIDDEN };
  if (!isSeats(seats) || !KEY.test(idempotencyKey)) return { view: INVALID };
  const quote = await getSeatsQuote(session, seats);
  if (!quote.ok) return failureOf(quote.error);
  if (quote.value.over.length > 0) return { view: OVER_LIMIT, over: [...quote.value.over] };
  if (quoteAction(quote.value) === "pay") return { view: PAYMENT_NEEDED };
  const result = await changeSeats(session, seats, idempotencyKey);
  if (!result.ok) return failureOf(result.error);
  revalidatePath("/billing", "layout");
  revalidatePath("/org", "layout");
  return {
    ok: true,
    scheduled: result.value.status === "scheduled",
    effectiveAt: result.value.effectiveAt,
  };
}
