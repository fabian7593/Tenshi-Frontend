import { errorViewOf, type ErrorView } from "@/lib/api-error";

type ApiError = Parameters<typeof errorViewOf>[0];

/** What the platform asks of the plan routes; the refusals of each one have a meaning of their own. */
export type PlanOperation =
  "createPlan" | "editPlan" | "archivePlan" | "createPrice" | "editPrice" | "archivePrice";

/**
 * The plan routes answer a refusal with `409` (the data does not allow it) or `400`, and a message for developers, but
 * no stable code. The web knows which operation it asked for, so it names the reason itself and writes its own text:
 * `plan_code_taken` (another plan, even an archived or deleted one, has the code), `price_in_use` (a subscription or a
 * payment points to the price: archive it and make another) and `default_plan` (the plan everybody starts with cannot
 * be archived). The `info` of the backend never reaches the screen.
 */
export function planRefusal(operation: PlanOperation, error: ApiError): ErrorView {
  const view = errorViewOf(error);
  if (error.kind !== "http" || view.reason !== undefined) return view;
  if (error.status === 409 && operation === "createPlan")
    return { ...view, reason: "plan_code_taken" };
  if (error.status === 409 && operation === "editPrice") return { ...view, reason: "price_in_use" };
  if (error.status === 400 && operation === "archivePlan")
    return { ...view, reason: "default_plan" };
  return view;
}
