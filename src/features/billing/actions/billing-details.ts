"use server";

import { revalidatePath } from "next/cache";
import { errorViewOf } from "@/lib/api-error";
import { requireContext } from "@/features/auth/server";
import { canManageBilling } from "../access";
import { BILLING_FIELDS, billingProblemsOf } from "../billing-details-rules";
import { saveBillingDetails } from "../dal/billing-details";
import type { BillingDetailsState } from "../state";

/**
 * Saves the billing details (`PUT /me/billing_details`). The values are read again here (the browser may send anything),
 * checked with the same schema as the form, and the backend judges once more. The receipts issued keep the details they
 * had; only the next ones use these.
 */
export async function saveBillingDetailsAction(
  input: Record<string, unknown>,
): Promise<BillingDetailsState> {
  const { session, context } = await requireContext();
  if (!canManageBilling(context)) return { view: { kind: "forbidden" } };
  const values = {} as Record<(typeof BILLING_FIELDS)[number], string>;
  for (const field of BILLING_FIELDS) {
    const value = input[field];
    if (value !== undefined && typeof value !== "string") return { view: { kind: "refused" } };
    values[field] = value ?? "";
  }
  const problems = billingProblemsOf(values);
  if (problems.length > 0)
    return {
      view: {
        kind: "refused",
        issues: problems.map((problem) => ({ field: problem.field, code: problem.code })),
      },
    };
  const result = await saveBillingDetails(session, values);
  if (!result.ok) return { view: errorViewOf(result.error) };
  revalidatePath("/billing", "layout");
  return { ok: true, values: result.value.values };
}
