import type { ErrorView } from "@/lib/api-error";
import type { PriceView } from "./plan-rules";

/** Result of an action on a plan: done, or the codes of what failed (the screen writes its own text for them). */
export interface PlanState {
  ok?: true;
  view?: ErrorView;
  /** The plan that was saved. */
  plan?: { id: number; code: string };
}

/** Result of an action on a price. */
export interface PriceState {
  ok?: true;
  view?: ErrorView;
  /** The price that was saved, as the backend keeps it. */
  price?: PriceView;
}
