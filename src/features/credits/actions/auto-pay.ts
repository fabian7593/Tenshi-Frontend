"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { hasModule } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { canManageBilling } from "@/features/billing/server";
import type { AutoPayBody, AutoPayView } from "../auto-pay";
import { retryAutoPay, saveAutoPay } from "../dal/auto-pay";

/** What saving answers: the choice as the backend has it now, or why not. */
export type AutoPayState = { ok: true; autoPay: AutoPayView } | { ok?: false; view: ErrorView };

const FORBIDDEN: ErrorView = { kind: "forbidden" };
const INVALID: ErrorView = { kind: "refused" };

const count = z.number().int().min(1).max(2_147_483_647);
const bodySchema = z
  .discriminatedUnion("mode", [
    z.object({
      mode: z.literal("top_up"),
      pack_id: count,
      threshold: count,
      max_per_month: count,
    }),
    z.object({ mode: z.literal("overage"), pack_id: count, overage_limit: count }),
  ])
  .nullable();

/** Only who pays may choose: the person in a single-company app, or who holds the billing of the company. */
async function payer() {
  const access = await requireContext();
  const allowed =
    hasModule(access.context, "credits") &&
    hasModule(access.context, "billing") &&
    canManageBilling(access.context);
  return allowed ? access : null;
}

const refresh = () => {
  revalidatePath("/credits");
  revalidatePath("/org/ai");
};

/** Chooses how the credits are paid by themselves when they run out, or turns it off (`null`). */
export async function saveAutoPayAction(body: unknown): Promise<AutoPayState> {
  const access = await payer();
  if (access === null) return { view: FORBIDDEN };
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return { view: INVALID };
  const result = await saveAutoPay(access.session, parsed.data satisfies AutoPayBody | null);
  if (!result.ok) return { view: errorViewOf(result.error) };
  refresh();
  return { ok: true, autoPay: result.value };
}

/** Charges again the payment that failed; when it succeeds the AI goes on. */
export async function retryAutoPayAction(): Promise<
  { ok: true } | { ok?: false; view: ErrorView }
> {
  const access = await payer();
  if (access === null) return { view: FORBIDDEN };
  const result = await retryAutoPay(access.session);
  if (!result.ok) return { view: errorViewOf(result.error) };
  refresh();
  return { ok: true };
}
