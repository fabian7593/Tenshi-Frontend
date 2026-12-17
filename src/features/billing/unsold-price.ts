import type { ErrorView } from "@/lib/api-error";
import type { PriceView } from "./plan-rules";

/** A price the backend refused, and why. */
export interface RefusedPrice {
  price: PriceView;
  view: ErrorView;
}

/**
 * What a new plan could not put on sale. The plan exists by then, so its own page (`/platform/plans/<id>`) says which
 * price was refused and why. It lives in the memory of the tab: a reload forgets it, and the prices of the plan stay the
 * truth.
 */
export interface UnsoldPrices {
  planId: number;
  /** The prices the person asked for, in the order they are put on sale. */
  prices: readonly PriceView[];
  refused: RefusedPrice;
}

let unsold: UnsoldPrices | null = null;

/** Keeps it for the page that comes next; `null` forgets it. */
export function keepUnsold(next: UnsoldPrices | null): void {
  unsold = next;
}

/** What the plan [planId] could not put on sale, or `null`. */
export const unsoldOf = (planId: number): UnsoldPrices | null =>
  unsold?.planId === planId ? unsold : null;
