/** The one currency of the mock project (`PAYMENTS.CURRENCY` of the backend, `billing.currency` of the capabilities). */
export const PROJECT_CURRENCY = "USD";

/**
 * The currency of a plan price, a pack or an amount coupon, read as the backend reads it: left out, the one of the
 * project; in any case; any other one is refused (`null`), because the whole project charges in one currency.
 */
export function sentCurrency(value: unknown): string | null {
  if (value === undefined || value === null || (typeof value === "string" && value.trim() === ""))
    return PROJECT_CURRENCY;
  const sent = typeof value === "string" ? value.trim().toUpperCase() : "";
  return sent === PROJECT_CURRENCY ? sent : null;
}
