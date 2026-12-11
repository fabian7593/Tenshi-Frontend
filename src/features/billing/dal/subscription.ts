import "server-only";
import { z } from "zod";
import {
  envelope,
  ok,
  tenshi,
  type ApiError,
  type HttpMethod,
  type Output,
  type Result,
} from "@/lib/tenshi";
import { languageHeader } from "@/lib/i18n/backend-language";
import type { SessionData } from "@/lib/session/payload";
import type { ChangeQuote } from "../change-rules";
import { toOver, type FitMap, type PlanOver } from "../plan-fit-rules";
import type { MySubscription, SubscriptionView } from "../subscription-rules";
import type { UsageMetric } from "../usage-rules";
import {
  fitWire,
  mySubscriptionWire,
  quoteWire,
  subscriptionWire,
  toMySubscription,
  toQuote,
  toSubscriptionView,
  toUsage,
  usageWire,
} from "./subscription-wire";

/**
 * The calls of the subscription of the person (or of the company they work in, in a multi-tenant app): read it, its
 * usage, quote and make a change, start a free trial, cancel and resume. The backend keeps the whole rule (who may, what
 * is charged, when it applies); these functions only ask and read.
 */

/** Every call says the language of the page: the answers carry the name of the plan, which the backend translates. */
async function call<S extends z.ZodType>(
  session: SessionData,
  method: HttpMethod,
  path: string,
  schema: S,
  options: {
    body?: unknown;
    query?: Record<string, string | number>;
    idempotencyKey?: string;
  } = {},
): Promise<Result<Output<S>, ApiError>> {
  const headers = await languageHeader();
  return tenshi().request({ method, path, accessToken: session.at, schema, headers, ...options });
}

/** `quantity` of a call: only with a price per person. */
export const seatsParam = (seats: number | null): { quantity?: number } =>
  seats === null ? {} : { quantity: seats };

/** `GET /me/subscription`: the plan, the subscription (`null` on the default plan) and whether a trial is still there. */
export async function getMySubscription(
  session: SessionData,
): Promise<Result<MySubscription, ApiError>> {
  const result = await call(session, "GET", "/me/subscription", envelope(mySubscriptionWire));
  return result.ok ? ok(toMySubscription(result.value.data)) : result;
}

/** `GET /me/usage`: the limits of the plan, what is used, what is left and when each count starts again. */
export async function getMyUsage(session: SessionData): Promise<Result<UsageMetric[], ApiError>> {
  const result = await call(session, "GET", "/me/usage", envelope(usageWire));
  return result.ok ? ok(toUsage(result.value.data)) : result;
}

/**
 * `GET /me/subscription/change/quote?price_id=`: what the change would do, writing nothing. `seats` goes only with a price
 * per person (the backend refuses it with any other).
 */
export async function getChangeQuote(
  session: SessionData,
  priceId: number,
  seats: number | null = null,
): Promise<Result<ChangeQuote, ApiError>> {
  const result = await call(session, "GET", "/me/subscription/change/quote", envelope(quoteWire), {
    query: { price_id: priceId, ...seatsParam(seats) },
  });
  return result.ok ? ok(toQuote(result.value.data)) : result;
}

/**
 * `GET /me/subscription/fit?plan_code=`: what the company has now that a plan would not fit (its people and pending
 * invitations, its client workspaces), changing nothing. Empty when it fits. Needs `organization.billing`. `seats`: the
 * ones to buy, which take the place of the limit of people in a plan paid per person.
 */
export async function getPlanFit(
  session: SessionData,
  planCode: string,
  seats: number | null = null,
): Promise<Result<PlanOver[], ApiError>> {
  const result = await call(session, "GET", "/me/subscription/fit", envelope(fitWire), {
    query: { plan_code: planCode, ...seatsParam(seats) },
  });
  return result.ok ? ok(result.value.data.fits ? [] : result.value.data.over.map(toOver)) : result;
}

/**
 * The fit of several plans at once (the cards of the plan chooser), only the ones that do not fit. A failed question
 * counts as "fits": the backend still refuses the move with `409 plan_over_limit`, and the screen says it then.
 */
export async function loadPlanFits(
  session: SessionData,
  plans: readonly { code: string; seats?: number | null }[],
): Promise<FitMap> {
  const answers = await Promise.all(
    plans.map(
      async ({ code, seats }) => [code, await getPlanFit(session, code, seats ?? null)] as const,
    ),
  );
  const fits: Record<string, PlanOver[]> = {};
  for (const [code, answer] of answers)
    if (answer.ok && answer.value.length > 0) fits[code] = answer.value;
  return fits;
}

const startWire = envelope(z.object({ subscription: subscriptionWire.nullable() }));

/**
 * `POST /me/subscription`: starts the free trial of a price (no payment method, so no payment). The answer has the
 * subscription, or `null` when a payment still has to happen first (the card at the start: phase 2b.3).
 */
export async function startTrial(
  session: SessionData,
  input: { planCode: string; priceId: number; seats: number | null },
  idempotencyKey: string,
): Promise<Result<SubscriptionView | null, ApiError>> {
  const result = await call(session, "POST", "/me/subscription", startWire, {
    // `trial: true`: the person asked for the free trial and nothing else. If it is not available (used, even a second ago
    // in another tab) the backend answers `409 trial_not_available` and charges nothing; without it, it would be paid.
    body: {
      plan_code: input.planCode,
      price_id: input.priceId,
      trial: true,
      ...seatsParam(input.seats),
    },
    idempotencyKey,
  });
  if (!result.ok) return result;
  const subscription = result.value.data.subscription;
  return ok(subscription === null ? null : toSubscriptionView(subscription));
}

const changeWire = envelope(
  z.object({
    change: z.object({ status: z.string(), effective_at: z.string() }),
    subscription: subscriptionWire,
  }),
);

/** What a change did: applied now, or scheduled for the end of the period. */
export interface ChangeResult {
  status: string;
  effectiveAt: string;
}

const toChangeResult = (data: z.infer<typeof changeWire>["data"]): ChangeResult => ({
  status: data.change.status,
  effectiveAt: data.change.effective_at,
});

/** `POST /me/subscription/change`: the change the quote described (here only one that charges nothing). */
export async function changePlan(
  session: SessionData,
  input: { priceId: number; seats: number | null },
  idempotencyKey: string,
): Promise<Result<ChangeResult, ApiError>> {
  const result = await call(session, "POST", "/me/subscription/change", changeWire, {
    // A whole number (the contract types it as an integer)
    body: { price_id: input.priceId, ...seatsParam(input.seats) },
    idempotencyKey,
  });
  return result.ok ? ok(toChangeResult(result.value.data)) : result;
}

/** `GET /me/subscription/seats/quote?quantity=`: what having that many seats in TOTAL would do, writing nothing. */
export async function getSeatsQuote(
  session: SessionData,
  seats: number,
): Promise<Result<ChangeQuote, ApiError>> {
  const result = await call(session, "GET", "/me/subscription/seats/quote", envelope(quoteWire), {
    query: { quantity: seats },
  });
  return result.ok ? ok(toQuote(result.value.data)) : result;
}

/**
 * `POST /me/subscription/seats`: the change of seats a quote described, here only one that charges nothing (fewer seats at
 * the end of the period, a free trial, an amount too small to charge). One that charges goes through the checkout.
 */
export async function changeSeats(
  session: SessionData,
  seats: number,
  idempotencyKey: string,
): Promise<Result<ChangeResult, ApiError>> {
  const result = await call(session, "POST", "/me/subscription/seats", changeWire, {
    body: { quantity: seats },
    idempotencyKey,
  });
  return result.ok ? ok(toChangeResult(result.value.data)) : result;
}

const subscriptionOnly = envelope(subscriptionWire);

/** `POST /me/subscription/change/cancel`: takes back the downgrade that waits for the end of the period. */
export async function undoChange(session: SessionData): Promise<Result<true, ApiError>> {
  const result = await call(session, "POST", "/me/subscription/change/cancel", subscriptionOnly, {
    body: {},
  });
  return result.ok ? ok(true) : result;
}

export interface CancelInput {
  reason: string | null;
  comment: string | null;
}

/** `POST /me/subscription/cancel`: ends at the end of the period; the optional reason and comment go to the audit. */
export async function cancelSubscription(
  session: SessionData,
  input: CancelInput,
): Promise<Result<true, ApiError>> {
  const body: Record<string, string> = {};
  if (input.reason !== null) body.reason = input.reason;
  if (input.comment !== null) body.comment = input.comment;
  const result = await call(session, "POST", "/me/subscription/cancel", subscriptionOnly, {
    body,
  });
  return result.ok ? ok(true) : result;
}

/**
 * `POST /me/subscription/resume`: takes back the cancel while the period has not ended; nothing is charged. The provider
 * that renews it is told too; when it does not answer, nothing changes (`502`).
 */
export async function resumeSubscription(session: SessionData): Promise<Result<true, ApiError>> {
  const result = await call(session, "POST", "/me/subscription/resume", subscriptionOnly, {
    body: {},
  });
  return result.ok ? ok(true) : result;
}
