import { useLocale } from "next-intl";
import { useTransition } from "react";
import { savePriceAction } from "../actions/plans";
import { decimalSeparator } from "../money";
import { priceDraftOf } from "../plan-draft";
import type { PriceView } from "../plan-rules";
import type { RefusedPrice } from "../unsold-price";

/** Adds prices to a plan one after the other; the first one the backend refuses stops the rest and is the answer. */
export async function addPrices(
  planId: number,
  prices: readonly PriceView[],
  decimal: "." | ",",
): Promise<RefusedPrice | null> {
  for (const price of prices) {
    const result = await savePriceAction(
      planId,
      null,
      priceDraftOf(price, decimal),
      price.currency,
    );
    if (result.ok !== true) return { price, view: result.view ?? { kind: "unavailable" } };
  }
  return null;
}

/** `addPrices` for a button: what it says goes to `done` (`null`: every price is on sale). */
export function useAddPrices(): {
  pending: boolean;
  add: (
    planId: number,
    prices: readonly PriceView[],
    done: (refused: RefusedPrice | null) => void,
  ) => void;
} {
  const locale = useLocale();
  const [pending, startTransition] = useTransition();
  return {
    pending,
    add: (planId, prices, done) => {
      startTransition(async () => {
        done(await addPrices(planId, prices, decimalSeparator(locale)));
      });
    },
  };
}
