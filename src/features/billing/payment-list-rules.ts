import type { TableSpec } from "@/lib/table";
import {
  isFailed,
  isPaid,
  isRefunded,
  safeRedirectUrl,
  type NextActionView,
  type PaymentView,
} from "./payment-rules";

/**
 * The rules of "My payments" (`/billing/payments`): the list, the detail of one payment, and what may be done with it.
 * Pure: the list, the detail and the actions check the same functions, and the backend judges again every time.
 */

/** What the backend can sort and filter my payments by (`GET /me/payments`). */
export const PAYMENTS_TABLE: TableSpec = {
  sorts: ["created_date", "amount", "status"],
  filters: ["status"],
  defaultSort: { sort: "created_date", order: "desc" },
  defaultSize: 25,
};

/** A payment of the list. */
export interface PaymentRow extends PaymentView {
  flow: string | null;
  /** Minor units already given back. */
  amountRefunded: number;
  createdAt: string | null;
  planCode: string | null;
}

/** A receipt uploaded for a payment made by hand, and what an admin decided about it. */
export interface ProofView {
  id: number;
  fileName: string;
  contentType: string;
  size: number;
  status: string;
  reviewNote: string | null;
  createdAt: string | null;
}

/** One payment with its history: what to do next and the receipts uploaded. */
export interface PaymentDetailView extends PaymentRow {
  nextAction: NextActionView;
  proofs: readonly ProofView[];
}

/** The states a payment shows, in the order of a filter. */
export const LIST_STATUSES = [
  "pending",
  "requires_action",
  "processing",
  "succeeded",
  "failed",
  "canceled",
  "expired",
  "partially_refunded",
  "refunded",
  "unknown",
] as const;

/** The tone of the badge of a state: only `succeeded` is a success. */
export function toneOf(status: string): "success" | "warning" | "danger" | "neutral" | "accent" {
  if (isPaid(status)) return "success";
  if (isFailed(status)) return status === "failed" ? "danger" : "neutral";
  if (isRefunded(status)) return "accent";
  if (status === "unknown") return "warning";
  return "warning";
}

/**
 * A transfer that an admin rejected fails with `rejected: <reason>` (or just `rejected` when no reason was written). The
 * reason is what the admin wrote for the customer to read; every other failure reason is a code of the provider.
 */
export function rejectionOf(
  failureReason: string | null,
): { rejected: false } | { rejected: true; note: string | null } {
  if (failureReason === null || !/^rejected(:|$)/.test(failureReason)) return { rejected: false };
  const note = failureReason.slice("rejected".length).replace(/^:\s*/, "").trim();
  return { rejected: true, note: note === "" ? null : note };
}

/** A payment the customer may still cancel: it has not been decided, and an unknown one is being verified (409). */
export const isOpen = (status: string): boolean =>
  status === "pending" || status === "requires_action";

/** What the detail offers for a payment. */
export interface PaymentActions {
  /** Continue on the page of the provider (an address the browser may be sent to). */
  continueUrl: string | null;
  /** Show the transfer instructions and the receipt upload. */
  manual: boolean;
  cancel: boolean;
}

export function actionsOf(payment: PaymentDetailView, canManage: boolean): PaymentActions {
  if (!canManage || !isOpen(payment.status))
    return { continueUrl: null, manual: false, cancel: false };
  const next = payment.nextAction;
  return {
    continueUrl: next.type === "redirect" ? safeRedirectUrl(next.url) : null,
    manual: next.type === "manual_instructions" && next.manual !== null,
    cancel: true,
  };
}

/** The receipt of a payment: its number, the total, the date and what was given back. */
export interface ReceiptRow {
  id: number;
  number: string;
  paymentId: number;
  currency: string;
  total: number;
  issuedAt: string;
  refundedTotal: number;
}

/** One receipt in full: a snapshot, the backend writes every line. */
export interface ReceiptView extends ReceiptRow {
  language: string;
  seller: Party;
  buyer: Party;
  lines: readonly { description: string; quantity: number; amount: number }[];
  discount: number;
  creditApplied: number;
  paymentReference: string;
  provider: string;
  method: { brand: string | null; last4: string | null; wallet: boolean } | null;
  refunds: readonly { amount: number; date: string }[];
}

export interface Party {
  name: string | null;
  taxId: string | null;
  address: readonly string[];
  email: string | null;
}

/** "Visa 4242", the brand alone for a wallet (never "•••• null"), or `null` when the provider told nothing. */
export function methodLabel(
  method: { brand: string | null; last4: string | null; wallet: boolean } | null,
): { brand: string; last4: string | null } | null {
  if (method === null || method.brand === null || method.brand === "") return null;
  return { brand: method.brand, last4: method.wallet ? null : method.last4 };
}
