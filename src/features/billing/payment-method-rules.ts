/**
 * The saved payment methods of the payer (`/me/payment_methods`, backend 2.1x), as the big subscription apps keep them: one
 * principal that the renewals charge, at most one backup tried once when the principal is declined, and any number of
 * others. A card is never edited (its number is never stored): a new one is added and the old one removed. The backend
 * decides every rule; the web only shows them and says why something cannot be done.
 */

export type MethodRole = "principal" | "backup" | null;

export interface SavedMethodView {
  id: number;
  provider: string;
  type: "card" | "wallet";
  /** visa, mastercard... as the provider said it; for a wallet, the card under it when the provider tells it. */
  brand: string;
  last4: string | null;
  expMonth: number | null;
  expYear: number | null;
  /** `apple_pay`, `google_pay`, or `null` for a card typed by hand. */
  wallet: string | null;
  role: MethodRole;
  expired: boolean;
  expiresSoon: boolean;
  createdAt: string;
}

export interface SavedMethodsView {
  methods: SavedMethodView[];
  /** The providers that can save a method now; empty: nothing can be added here. */
  providers: string[];
  renewsAutomatically: boolean;
  renewalProvider: string | null;
}

const WALLET_NAMES: Record<string, string> = {
  apple_pay: "Apple Pay",
  google_pay: "Google Pay",
  paypal: "PayPal",
};
const BRAND_NAMES: Record<string, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  amex: "American Express",
  discover: "Discover",
  diners: "Diners Club",
  jcb: "JCB",
  unionpay: "UnionPay",
};

/** A wallet the provider names by its code (`apple_pay`) reads as its name; any other brand stays as the provider said it. */
export const walletBrand = (brand: string): string => WALLET_NAMES[brand] ?? brand;

/** "Visa", "Mastercard", "Apple Pay"...: the name a person knows; an unknown brand keeps its word, capitalized. */
export function brandName(method: Pick<SavedMethodView, "brand" | "wallet">): string {
  if (method.wallet !== null && WALLET_NAMES[method.wallet] !== undefined)
    return WALLET_NAMES[method.wallet] ?? "";
  if (WALLET_NAMES[method.brand] !== undefined) return WALLET_NAMES[method.brand] ?? "";
  const known = BRAND_NAMES[method.brand.toLowerCase()];
  if (known !== undefined) return known;
  return method.brand === "" ? "" : method.brand.charAt(0).toUpperCase() + method.brand.slice(1);
}

/** "08/27": the month and the year a card expires; `null` when the provider did not say. */
export function expiryText(method: Pick<SavedMethodView, "expMonth" | "expYear">): string | null {
  if (method.expMonth === null || method.expYear === null) return null;
  return `${String(method.expMonth).padStart(2, "0")}/${String(method.expYear % 100).padStart(2, "0")}`;
}

/**
 * Why a method cannot be removed now, as the backend will answer it: the principal of a subscription that renews by
 * itself with that provider stays until another one is the principal (or, when it is the only one, until another is
 * added or the renewal is canceled). `null`: it can be removed.
 */
export function removeBlock(
  method: SavedMethodView,
  view: Pick<SavedMethodsView, "methods" | "renewsAutomatically" | "renewalProvider">,
): "principal_in_use" | "last_method_in_use" | null {
  if (method.role !== "principal" || !view.renewsAutomatically) return null;
  if (view.renewalProvider !== null && view.renewalProvider !== method.provider) return null;
  const others = view.methods.filter(
    (item) => item.id !== method.id && item.provider === method.provider,
  );
  return others.length === 0 ? "last_method_in_use" : "principal_in_use";
}

/** The principal first, then the backup, then the rest from the newest. */
export function orderMethods(methods: readonly SavedMethodView[]): SavedMethodView[] {
  const rank = (role: MethodRole) => (role === "principal" ? 0 : role === "backup" ? 1 : 2);
  return [...methods].sort(
    (a, b) => rank(a.role) - rank(b.role) || b.createdAt.localeCompare(a.createdAt) || b.id - a.id,
  );
}
