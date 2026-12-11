import { errorViewOf, type ErrorView } from "@/lib/api-error";

type ApiError = Parameters<typeof errorViewOf>[0];

/** What the platform asked of the routes that move money or change a coupon; each refusal has a meaning of its own. */
export type MoneyOperation =
  | "approve"
  | "reject"
  | "refund"
  | "resolve"
  | "createCoupon"
  | "editCoupon"
  | "archiveCoupon"
  | "deleteCoupon"
  | "resume";

/**
 * The payment and coupon routes answer a refusal with a status (`400`, `409`, `422`, `502`) and a message for
 * developers, but no stable code. The web knows which operation it asked for, so it names the reason itself and writes
 * its own text: `refund_too_much` (more than what is left), `payment_not_refundable` (the state or the provider does not
 * allow it), `payment_already_decided` (somebody approved or rejected it first), `refund_not_open` (the refund is
 * already closed), `provider_error` (the provider did not answer clearly: the refund may exist, look at the list),
 * `coupon_code_taken`, `coupon_already_archived` and `coupon_in_use`. The `info` of the backend never reaches the screen.
 */
export function moneyRefusal(operation: MoneyOperation, error: ApiError): ErrorView {
  const view = errorViewOf(error);
  if (error.kind !== "http") return view;
  if (error.status === 502) return { kind: "unavailable", reason: "provider_error" };
  if (view.reason !== undefined || (view.issues?.length ?? 0) > 0) return view;
  const reason = reasonOf(operation, error.status);
  return reason === null ? view : { ...view, reason };
}

function reasonOf(operation: MoneyOperation, status: number): string | null {
  switch (operation) {
    case "refund":
      if (status === 400) return "refund_too_much";
      if (status === 409) return "payment_not_refundable";
      if (status === 422) return "idempotency_key_reused";
      return null;
    case "approve":
    case "reject":
      return status === 409
        ? "payment_already_decided"
        : status === 400
          ? "payment_not_manual"
          : null;
    case "resolve":
      return status === 409 ? "refund_not_open" : null;
    case "createCoupon":
      return status === 409 ? "coupon_code_taken" : null;
    case "editCoupon":
      return null;
    case "archiveCoupon":
      return status === 400 || status === 409 ? "coupon_already_archived" : null;
    case "deleteCoupon":
      return status === 409 ? "coupon_in_use" : null;
    case "resume":
      return null;
  }
}
