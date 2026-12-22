/**
 * The rules of the change of plan (spec 100, owner answer 1, option (c)): going up applies now with a prorated charge
 * and a credit for the time not used; going down waits for the end of the period the person already paid. The quote
 * (`GET /me/subscription/change/quote`) is the backend's own calculation: the web never works money out, it shows it.
 */

import type { PlanOver } from "./plan-fit-rules";

export interface ChangeQuote {
  kind: "upgrade" | "downgrade";
  /** `now`, or `period_end` (a downgrade waits for the end of the period). */
  applies: "now" | "period_end";
  inTrial: boolean;
  fromPriceId: number;
  toPriceId: number;
  toPlanCode: string;
  currency: string;
  currentAmount: number;
  newAmount: number;
  /** What the unused time of the current price is worth, in minor units. */
  credit: number;
  /** What is charged at the moment of the change, in minor units (0 when nothing is). */
  chargeNow: number;
  leftoverCredit: number;
  /** The seats before and after, only for a price per person (`null` otherwise). */
  fromQuantity: number | null;
  toQuantity: number | null;
  /** Until when `chargeNow` pays the seats added (more seats on the same price); `null` in any other change. */
  addedSeatsUntil: string | null;
  effectiveAt: string;
  newPeriodStart: string;
  newPeriodEnd: string;
  /** What the target plan would not fit: not empty, the change is refused until the company adjusts. */
  over: readonly PlanOver[];
}

/**
 * What the dialog offers once it shows the quote. A change that charges nothing (going down, or any change in the
 * middle of a trial) is confirmed with one click. A change that charges needs a payment, which belongs to phase 2b.3:
 * until then the dialog only shows what would happen and closes.
 */
export type QuoteAction = "confirm" | "pay";

export const quoteAction = (quote: Pick<ChangeQuote, "chargeNow">): QuoteAction =>
  quote.chargeNow > 0 ? "pay" : "confirm";

/** The text key of the first sentence of the dialog: what the change does and when. */
export type QuoteSummary =
  "upgradeNow" | "upgradeTrial" | "downgradeAtEnd" | "downgradeNow" | "periodAtEnd" | "periodNow";

/**
 * [currentPlanCode] is the plan the company has now: the same plan at another price (monthly to yearly) only changes the
 * billing period, which is neither going up nor going down for the person who pays.
 */
export function summaryOf(
  quote: Pick<ChangeQuote, "kind" | "applies" | "inTrial"> & { toPlanCode?: string | null },
  currentPlanCode: string | null = null,
): QuoteSummary {
  if (quote.inTrial) return "upgradeTrial";
  if (currentPlanCode !== null && quote.toPlanCode === currentPlanCode)
    return quote.applies === "period_end" ? "periodAtEnd" : "periodNow";
  if (quote.kind === "upgrade") return "upgradeNow";
  return quote.applies === "period_end" ? "downgradeAtEnd" : "downgradeNow";
}
