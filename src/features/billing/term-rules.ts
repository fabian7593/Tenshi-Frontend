import { readWhole } from "./price-draft";
import { monthlyPrice, monthsOf, type PlanView, type PriceView } from "./plan-rules";

/**
 * "15 % off when they pay 6 months": the platform types a percent and the web makes the price of those months out of the
 * monthly one. A price of the backend is always the final amount, so what the customer sees is what is charged and no
 * coupon is needed. Pure.
 */

/** The terms the editor offers; any other one is added by hand as a price. */
export const TERMS = [6, 12] as const;
export type Term = (typeof TERMS)[number];
/** What was typed for each term; empty: without a discount, no price is made. */
export type TermDraft = Readonly<Record<Term, string>>;
export const EMPTY_TERMS: TermDraft = { 6: "", 12: "" };

const PERCENT_MAX = 90;

/** The percent of a term: `null` while it is empty, `undefined` when it is not a whole number from 1 to 90. */
export function termPercent(text: string): number | null | undefined {
  if (text.trim() === "") return null;
  return readWhole(text.trim(), 1, PERCENT_MAX) ?? undefined;
}

/** The price of [months] at once with [percent] off, made out of the monthly one; twelve months are a year. */
export function termPrice(month: PriceView, months: Term, percent: number): PriceView {
  return {
    ...month,
    id: 0,
    amount: Math.round((month.amount * months * (100 - percent)) / 100),
    interval: months === 12 ? "year" : "month",
    intervalCount: months === 12 ? 1 : months,
  };
}

/** The price that already sells these months (it renews and it is on sale). */
export const soldTerm = (plan: Pick<PlanView, "prices">, months: Term): PriceView | undefined =>
  plan.prices.find(
    (price) =>
      price.status === "active" && price.type === "recurring" && monthsOf(price) === months,
  );

/** The prices to make: one for each term with a percent that is not sold yet. Empty without a monthly price. */
export function termPrices(plan: Pick<PlanView, "prices">, draft: TermDraft): PriceView[] {
  const month = monthlyPrice(plan);
  if (month === undefined) return [];
  return TERMS.flatMap((months) => {
    const percent = termPercent(draft[months]);
    return percent === null || percent === undefined || soldTerm(plan, months) !== undefined
      ? []
      : [termPrice(month, months, percent)];
  });
}

/** Some percent is typed and is not a whole number from 1 to 90. */
export const termsWrong = (draft: TermDraft): boolean =>
  TERMS.some((months) => termPercent(draft[months]) === undefined);
