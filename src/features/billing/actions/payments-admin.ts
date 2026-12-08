"use server";

import { revalidatePath } from "next/cache";
import type { ErrorView } from "@/lib/api-error";
import { can } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { approvePayment, refundPayment, rejectPayment, resolveRefund } from "../dal/payments-admin";
import { moneyRefusal } from "../money-errors";
import {
  ATTEMPT_KEY,
  NOTE_MAX,
  PAYMENT_PERMISSIONS,
  noteIssue,
  rejectReasonIssue,
} from "../payments-admin-rules";
import type { AdminPaymentState, RefundState } from "../platform-state";

/**
 * The actions of the platform on the payments of everyone: approve or reject a transfer, refund (all or part) and
 * close a refund the provider left open. Each one asks the session for `payment.update` first (hiding a button is
 * comfort; this is the closed door), checks what the browser sent and lets the backend judge again; the backend also
 * keeps every change in its audit. The web never works out a new state or a new amount refunded: the page reads them
 * again from the backend after the action. A failure comes back as codes, never as the `info` of the backend.
 */

const FORBIDDEN: ErrorView = { kind: "forbidden" };
const INVALID: ErrorView = { kind: "refused" };

const isId = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 2 ** 31;

/** The lists and the pages of the money are read again after a change (the customer's too: it shows the same payment). */
function changed(): void {
  revalidatePath("/platform/payments", "layout");
  revalidatePath("/billing/payments", "layout");
  revalidatePath("/platform/subscriptions", "layout");
}

async function allowed(): Promise<
  { ok: true; session: Awaited<ReturnType<typeof requireContext>>["session"] } | { ok: false }
> {
  const { session, context } = await requireContext();
  return can(context, PAYMENT_PERMISSIONS.update) ? { ok: true, session } : { ok: false };
}

/** The money of a transfer arrived: the payment succeeds and what it paid starts. The note stays with the review. */
export async function approvePaymentAction(id: number, note: string): Promise<AdminPaymentState> {
  const door = await allowed();
  if (!door.ok) return { view: FORBIDDEN };
  if (!isId(id) || typeof note !== "string" || noteIssue(note) !== null) return { view: INVALID };
  const result = await approvePayment(door.session, id, note.trim() === "" ? null : note.trim());
  if (!result.ok) return { view: moneyRefusal("approve", result.error) };
  changed();
  return { ok: true };
}

/** The money did not arrive: the payment fails, and the reason is what the customer reads in "My payments". */
export async function rejectPaymentAction(id: number, reason: string): Promise<AdminPaymentState> {
  const door = await allowed();
  if (!door.ok) return { view: FORBIDDEN };
  if (!isId(id) || typeof reason !== "string" || rejectReasonIssue(reason) !== null)
    return { view: INVALID };
  const result = await rejectPayment(door.session, id, reason.trim());
  if (!result.ok) return { view: moneyRefusal("reject", result.error) };
  changed();
  return { ok: true };
}

/**
 * Refunds a payment: `amount` in minor units, or `null` for all that is left. `key` is the `Idempotency-Key` of this
 * attempt: the same key with the same data never refunds twice. `status` says what the provider answered.
 */
export async function refundPaymentAction(
  id: number,
  amount: number | null,
  reason: string,
  key: string,
): Promise<RefundState> {
  const door = await allowed();
  if (!door.ok) return { view: FORBIDDEN };
  const amountOk = amount === null || (Number.isSafeInteger(amount) && amount > 0);
  if (!isId(id) || !amountOk || typeof reason !== "string" || reason.length > NOTE_MAX * 2)
    return { view: INVALID };
  if (typeof key !== "string" || !ATTEMPT_KEY.test(key)) return { view: INVALID };
  const result = await refundPayment(
    door.session,
    id,
    { amount, reason: reason.trim().slice(0, NOTE_MAX) },
    key,
  );
  if (!result.ok) return { view: moneyRefusal("refund", result.error) };
  changed();
  return { ok: true, status: result.value.refund.status };
}

/** The admin says what the provider did with a refund that stayed open (after looking at the provider's dashboard). */
export async function resolveRefundAction(
  id: number,
  refundId: number,
  status: "succeeded" | "failed",
  note: string,
): Promise<RefundState> {
  const door = await allowed();
  if (!door.ok) return { view: FORBIDDEN };
  if (
    !isId(id) ||
    !isId(refundId) ||
    !(["succeeded", "failed"] as readonly string[]).includes(status) ||
    typeof note !== "string" ||
    noteIssue(note) !== null
  )
    return { view: INVALID };
  const result = await resolveRefund(door.session, id, refundId, { status, note: note.trim() });
  if (!result.ok) return { view: moneyRefusal("resolve", result.error) };
  changed();
  return { ok: true, status: result.value.refund.status };
}
