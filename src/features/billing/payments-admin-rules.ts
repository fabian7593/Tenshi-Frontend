import { endOfDayIn, startOfDayIn } from "@/lib/i18n/day";
import type { TableSpec } from "@/lib/table";
import { fromMinorUnits, toMinorUnits } from "./money";
import type { PaymentRow, ProofView } from "./payment-list-rules";

/**
 * The rules of the payments of the platform (`/platform/payments`). Pure: the list, the detail, the dialogs and the
 * actions check the same functions, and the backend judges again every time. The money is always the backend's: the
 * web never works out a new amount refunded or a new state, it reads them again after each action.
 */

/** What the backend can sort and filter every payment by (`GET /payments`). */
export const ADMIN_PAYMENTS_TABLE: TableSpec = {
  sorts: ["created_date", "amount", "status", "provider", "succeeded_at"],
  filters: [
    "status",
    "provider",
    "flow",
    "payer",
    "user_id",
    "created_date_from",
    "created_date_to",
  ],
  defaultSort: { sort: "created_date", order: "desc" },
  defaultSize: 25,
};

/** The permissions of the module PAYMENT: reading, and changing (approve, reject, refund, resolve). */
export const PAYMENT_PERMISSIONS = {
  read: "payment.get_all",
  readOne: "payment.get_by_id",
  update: "payment.update",
} as const;

/** The longest note or reason the backend keeps (it cuts what comes after). */
export const NOTE_MAX = 250;

/** Whole-day text of a date field. */

/** The flows a payment may have, in the order of a filter. */
export const FILTER_FLOWS = ["direct", "redirect", "embedded", "manual"] as const;

/** The providers of the backend, for a filter: the ones that are on come first from the catalog, these are the rest. */
export const KNOWN_PROVIDERS = ["stripe", "paypal", "tilopay", "manual", "fake"] as const;

/** A refund as the backend keeps it. */
export interface RefundView {
  id: number;
  paymentId: number;
  amount: number;
  currency: string;
  status: string;
  reason: string | null;
  createdBy: string | null;
  failureReason: string | null;
  createdAt: string | null;
}

/** A webhook the provider sent for the payment. */
export interface EventView {
  id: number;
  provider: string;
  type: string;
  status: string;
  error: string | null;
  receivedAt: string | null;
}

/** A receipt uploaded for a manual payment, with who reviewed it. */
export interface AdminProofView extends ProofView {
  reviewedBy: string | null;
}

/** A payment of the list: it also says who paid (the account and, with companies, the company) and the subscription it paid. */
export interface AdminPaymentRow extends PaymentRow {
  userId: string | null;
  /** The name of the plan in the language of who reads; `null`: not a payment of a plan. */
  planName: string | null;
  /** `null`: without companies, or the company does not exist any more. */
  company: { id: string; name: string } | null;
  /** `null`: the account does not exist any more. */
  payer: { name: string; email: string } | null;
  subscriptionId: number | null;
}

/** One payment with its history: refunds, receipts uploaded and webhooks. */
export interface AdminPaymentDetailView extends AdminPaymentRow {
  refunds: readonly RefundView[];
  proofs: readonly AdminProofView[];
  events: readonly EventView[];
}

/** The refund states the backend can leave open: the provider did not say, or cannot be asked. */
export const refundIsOpen = (status: string): boolean =>
  status === "pending" || status === "unknown";

/** The tone of the badge of a refund. */
export function refundTone(status: string): "success" | "warning" | "danger" | "neutral" {
  if (status === "succeeded") return "success";
  if (status === "failed") return "danger";
  return refundIsOpen(status) ? "warning" : "neutral";
}

/**
 * What may still be refunded, in minor units: what was paid, less what was refunded, less what is asked of the provider
 * and not answered yet (the backend counts a pending or unknown refund as spent, so asking for it again is refused).
 */
export function refundableOf(
  payment: Pick<AdminPaymentRow, "amount" | "amountRefunded">,
  refunds: readonly Pick<RefundView, "amount" | "status">[] = [],
): number {
  const open = refunds
    .filter((refund) => refundIsOpen(refund.status))
    .reduce((sum, refund) => sum + refund.amount, 0);
  return Math.max(0, payment.amount - payment.amountRefunded - open);
}

const REFUNDABLE = ["succeeded", "partially_refunded"];

/** What the person may do with one payment, from its state and the permissions. */
export interface AdminActions {
  approve: boolean;
  reject: boolean;
  refund: boolean;
}

export function adminActions(
  payment: Pick<AdminPaymentDetailView, "status" | "flow" | "amount" | "amountRefunded"> & {
    refunds?: readonly Pick<RefundView, "amount" | "status">[];
  },
  options: { canUpdate: boolean; manualOn: boolean },
): AdminActions {
  const review =
    options.canUpdate &&
    options.manualOn &&
    payment.flow === "manual" &&
    payment.status === "pending";
  return {
    approve: review,
    reject: review,
    refund:
      options.canUpdate &&
      REFUNDABLE.includes(payment.status) &&
      refundableOf(payment, payment.refunds ?? []) > 0,
  };
}

export type RefundIssue = "required" | "invalid" | "tooMuch";

/** Checks the amount typed for a partial refund against what is left. `null` when it is fine. */
export function refundAmountIssue(
  text: string,
  left: number,
  decimal: "." | ",",
  digits: number,
): RefundIssue | null {
  if (text.trim() === "") return "required";
  const minor = toMinorUnits(text, decimal, digits);
  if (minor === null || minor <= 0) return "invalid";
  return minor > left ? "tooMuch" : null;
}

/** The amount of a refund in minor units: the whole rest, or the typed one (`null` when it is not valid). */
export function refundAmountOf(
  mode: "full" | "partial",
  text: string,
  left: number,
  decimal: "." | ",",
  digits: number,
): number | null {
  if (mode === "full") return left > 0 ? left : null;
  return refundAmountIssue(text, left, decimal, digits) === null
    ? toMinorUnits(text, decimal, digits)
    : null;
}

/** The text a person is asked to type before money moves: the amount, as the field of that currency writes it. */
export const refundConfirmText = (minor: number, decimal: "." | ",", digits: number): string =>
  fromMinorUnits(minor, digits, decimal);

/** Whether what was typed is the amount of the refund (in either decimal separator, with or without zeros). */
export function refundConfirmed(
  typed: string,
  minor: number,
  decimal: "." | ",",
  digits: number,
): boolean {
  return toMinorUnits(typed, decimal, digits) === minor;
}

export type ReasonIssue = "required" | "tooLong";

/** The reason of a rejection is what the customer reads: it is required and short. */
export function rejectReasonIssue(reason: string): ReasonIssue | null {
  const text = reason.trim();
  if (text === "") return "required";
  return text.length > NOTE_MAX ? "tooLong" : null;
}

/** An optional note (an approval, a refund reason, the note of a resolution): only its length is checked. */
export const noteIssue = (note: string): "tooLong" | null =>
  note.trim().length > NOTE_MAX ? "tooLong" : null;

/** A key for an attempt that moves money (a UUID): the same one is sent again only for the same request. */
export const ATTEMPT_KEY = /^[A-Za-z0-9._-]{8,64}$/;

/**
 * The query of the backend for the list: the days of the date filters become instants, in the zone the dates of the list
 * are written in (a wrong day is dropped).
 */
export function adminPaymentsQuery(
  query: Record<string, string | number>,
  zone: string,
): Record<string, string | number> {
  const result: Record<string, string | number> = {};
  for (const [name, value] of Object.entries(query)) {
    if (name === "created_date_from" || name === "created_date_to") {
      const day = String(value);
      const bound =
        name === "created_date_from"
          ? startOfDayIn(day, zone)
          : // The whole last second counts
            endOfDayIn(day, zone)?.replace(".000Z", ".999Z");
      if (typeof bound === "string") result[name] = bound;
    } else result[name] = value;
  }
  return result;
}
