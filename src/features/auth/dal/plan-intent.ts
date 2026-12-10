import "server-only";
import { z } from "zod";
import { envelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { PlanIntent } from "@/lib/session/plan-intent";
import type { SessionData } from "@/lib/session/payload";

/** The plan chosen as the backend reads it; `quantity` goes only with a price per person. */
export const planIntentBody = (
  intent: PlanIntent,
): { plan_code: string; price_id: number | null; quantity?: number } => ({
  plan_code: intent.plan,
  price_id: intent.price,
  ...(intent.seats === undefined ? {} : { quantity: intent.seats }),
});

const kept = envelope(z.object({ plan_code: z.string() }).loose());
const removed = envelope(z.object({ removed: z.boolean() }));

/**
 * `PUT /me/plan_intent`: the plan the person chose before paying now belongs to the person (not to a browser), so any
 * device that signs in finds it in `GET /me/context`. It is only a wish: nothing is charged.
 */
export async function savePlanIntent(
  session: SessionData,
  intent: PlanIntent,
): Promise<Result<true, ApiError>> {
  const result = await tenshi().request({
    method: "PUT",
    path: "/me/plan_intent",
    accessToken: session.at,
    body: planIntentBody(intent),
    schema: kept,
  });
  return result.ok ? { ok: true, value: true } : result;
}

/** `DELETE /me/plan_intent`: the wish was used (or dropped). It does not fail when there was none. */
export async function forgetPlanIntent(session: SessionData): Promise<Result<boolean, ApiError>> {
  const result = await tenshi().request({
    method: "DELETE",
    path: "/me/plan_intent",
    accessToken: session.at,
    schema: removed,
  });
  return result.ok ? { ok: true, value: result.value.data.removed } : result;
}
