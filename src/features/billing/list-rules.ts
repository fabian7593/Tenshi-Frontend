import type { TableSpec } from "@/lib/table";
import type { PlanView, PriceView } from "./plan-rules";

/** What the backend can sort and filter the plans by (`GET /plan/get_all`). */
export const PLANS_TABLE: TableSpec = {
  sorts: ["name", "code", "status", "sort_order", "created_date"],
  filters: ["status", "is_public"],
  defaultSort: { sort: "sort_order", order: "asc" },
};

export const PLAN_STATUSES = ["active", "archived"] as const;

/** The price a list row shows: the cheapest one that is on sale, or `null` for a plan with none (a free plan). */
export function cheapestPrice(plan: PlanView): PriceView | null {
  const active = plan.prices.filter((price) => price.status === "active");
  return active.reduce<PriceView | null>(
    (best, price) => (best === null || price.amount < best.amount ? price : best),
    null,
  );
}

/**
 * Which actions a plan offers to this person. The plan everybody starts with cannot be archived (the backend refuses:
 * make another plan the default first), an archived plan has nothing left to do, and a plan is changed only with
 * `plan.update`.
 */
export function planActions(
  plan: Pick<PlanView, "status" | "isDefault">,
  has: (permission: string) => boolean,
): { edit: boolean; archive: boolean } {
  const open = plan.status === "active";
  return {
    edit: has("plan.update"),
    archive: open && !plan.isDefault && has("plan.update"),
  };
}
