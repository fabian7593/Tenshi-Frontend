"use server";

import { revalidatePath } from "next/cache";
import { errorViewOf } from "@/lib/api-error";
import { requireContext } from "@/features/auth/server";
import { canManageBilling } from "../access";
import { cancelMyPayment } from "../dal/payments";
import type { CancelPaymentState } from "../state";

/**
 * The actions on one payment of mine. Each one asks the session for the right to manage the billing first (hiding a
 * button is comfort; this is the closed door) and lets the backend judge again: only a payment that is still waiting can
 * be canceled, and one being verified with the provider cannot (409).
 */

const isId = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value > 0;

/** `POST /me/payments/{id}/cancel`: the payment (a transfer nobody made, a page left open) stops waiting. */
export async function cancelPaymentAction(id: number): Promise<CancelPaymentState> {
  const { session, context } = await requireContext();
  if (!canManageBilling(context)) return { view: { kind: "forbidden" } };
  if (!isId(id)) return { view: { kind: "notFound" } };
  const result = await cancelMyPayment(session, id);
  if (!result.ok) {
    const view = errorViewOf(result.error);
    // A 409 with no reason: it was decided meanwhile (or it is being verified); the screen reads it again
    return view.kind === "refused" &&
      view.reason === undefined &&
      result.error.kind === "http" &&
      result.error.status === 409
      ? { closed: true }
      : { view };
  }
  revalidatePath("/billing", "layout");
  return { ok: true };
}
