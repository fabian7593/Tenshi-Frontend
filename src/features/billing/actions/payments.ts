"use server";

import { revalidatePath } from "next/cache";
import { errorViewOf } from "@/lib/api-error";
import { requireContext } from "@/features/auth/server";
import { canManageBilling } from "../access";
import { cancelMyPayment, getPayment } from "../dal/payments";
import { isFailed, isPaid } from "../payment-rules";
import type { CancelEnd, CancelPaymentState } from "../state";

/**
 * The actions on one payment of mine. Each one asks the session for the right to manage the billing first (hiding a
 * button is comfort; this is the closed door) and lets the backend judge again: only a payment that is still waiting can
 * be canceled, and the backend asks its provider first, so it may find out that it was already charged.
 */

const isId = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value > 0;

const endOf = (status: string): CancelEnd =>
  isPaid(status) ? "charged" : isFailed(status) ? "canceled" : "unknown";

/** `POST /me/payments/{id}/cancel`: the payment (a transfer nobody made, a page left open) stops waiting. */
export async function cancelPaymentAction(id: number): Promise<CancelPaymentState> {
  const { session, context } = await requireContext();
  if (!canManageBilling(context)) return { view: { kind: "forbidden" } };
  if (!isId(id)) return { view: { kind: "notFound" } };
  let result = await cancelMyPayment(session, id);
  // A 409: it was decided meanwhile, or it is being verified. How it ended is read from the payment itself
  if (!result.ok && result.error.kind === "http" && result.error.status === 409)
    result = await getPayment(session, id);
  if (!result.ok) return { view: errorViewOf(result.error) };
  revalidatePath("/billing", "layout");
  return { end: endOf(result.value.status) };
}
