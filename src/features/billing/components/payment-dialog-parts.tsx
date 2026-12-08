import type { RefundView } from "../payments-admin-rules";

/** The payment a dialog is about: only what the dialogs need to say and to send. */
export interface PaymentTarget {
  id: number;
  reference: string;
  amount: number;
  currency: string;
  provider: string;
}

/** Which dialog is open on the detail of a payment. */
export type PaymentDialog =
  | { kind: "approve" | "reject" }
  | { kind: "refund"; left: number }
  | { kind: "resolve"; refund: RefundView };

/** The text of a failed attempt under a form, announced to a screen reader. */
export function Failure({ text }: { text: string | undefined }) {
  return text === undefined ? null : (
    <p role="alert" className="m-0 text-[13px] font-medium text-danger">
      {text}
    </p>
  );
}
