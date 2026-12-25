"use server";

import { revalidatePath } from "next/cache";
import { errorViewOf } from "@/lib/api-error";
import type { SessionData } from "@/lib/session/payload";
import { forgetPlanIntent, requireContext } from "@/features/auth/server";
import { clearPlanIntent, readPlanIntent } from "@/lib/session/write";
import { canManageBilling } from "../access";
import { CHECKOUT_KINDS, type CheckoutKind } from "../checkout-rules";
import { confirmPayment, getPayment, payChange, paySeats, renew, subscribe } from "../dal/payments";
import { buyPack } from "../dal/pack-order";
import { hasModule } from "@/lib/session";
import type { Method, PaymentAnswer } from "../dal/payments";
import { failureOf } from "../failure";
import { cleanCouponCode } from "../coupon-rules";
import { FAKE_PROVIDER, isFakeToken, isFlow, outcomeOf } from "../payment-rules";
import { returnParamsOf } from "../return-rules";
import { isSeats } from "../seat-rules";
import type { CheckoutState, PaymentState } from "../state";

/**
 * The actions that pay. Each one asks the session for the right to manage the billing first (hiding the button is
 * comfort; this is the closed door), checks what the browser sent, and lets the backend judge again: it takes the amount
 * from the plan, never from here. A payment is only a success when the backend says `succeeded`.
 */

type ApiError = Parameters<typeof errorViewOf>[0];

const KEY = /^[A-Za-z0-9._-]{8,64}$/;
const PLAN_CODE = /^[a-z0-9][a-z0-9_-]{0,49}$/;
const PROVIDER = /^[a-z0-9_-]{1,30}$/;
const isId = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value > 0;

export interface CheckoutInput {
  kind: CheckoutKind;
  planCode: string | null;
  priceId: number | null;
  /** The seats in TOTAL: only for a price per person, or the ones to have (`seats`). */
  seats?: number | null;
  /** `null` (and no flow): the screen said there is nothing to pay today, so no way of paying was asked. */
  provider: string | null;
  flow: string | null;
  /** The test card of the fake provider; `null` for every other way. */
  token: string | null;
  /** The coupon of this purchase; `null`: none. */
  coupon: string | null;
  /** The `Idempotency-Key` of this attempt. */
  key: string;
}

const INVALID: CheckoutState = { view: { kind: "refused" } };

/**
 * What the browser asks to pay with, checked. A provider is paid on its hosted page (`redirect`), in its own element
 * inside this page (`embedded`: the card never touches this web or the backend), or by hand (`manual`: a transfer). Only
 * the test provider takes a token (`direct`): a real card is never typed into this web.
 */
function methodOf(input: CheckoutInput): Method | null {
  if (input.provider === null || !PROVIDER.test(input.provider)) return null;
  const flow: unknown = input.flow;
  if (!isFlow(flow)) return null;
  if (flow === "redirect" || flow === "embedded" || flow === "manual")
    return { provider: input.provider, flow, token: null };
  if (input.provider === FAKE_PROVIDER && isFakeToken(input.token))
    return { provider: input.provider, flow: "direct", token: input.token };
  return null;
}

/** An answer that never came (no network, a timeout, a 5xx): the attempt may be repeated with the SAME key. */
/** What the provider answered when it is CERTAIN that nothing was charged (`data.reason` of a 502 or a 503 of the backend). */
const NOT_CHARGED = ["provider_refused", "provider_not_configured"] as const;
const notCharged = (error: ApiError): string | undefined => {
  if (error.kind !== "http" || error.status < 500) return undefined;
  const reason = (error.body as { data?: { reason?: unknown } | null } | null | undefined)?.data
    ?.reason;
  return NOT_CHARGED.find((known) => known === reason);
};
const isLost = (error: ApiError): boolean =>
  (error.kind !== "http" || error.status >= 500) && notCharged(error) === undefined;

/** What may cost nothing today: a plan or a next period the balance covers, and a free trial with no card. */
const MAY_BE_FREE: readonly CheckoutKind[] = ["buy", "trial", "renew"];

/** Pays: buys a plan, pays a change that charges, pays the next period, or saves the card of a free trial. */
export async function checkoutAction(input: CheckoutInput): Promise<CheckoutState> {
  const { session, context } = await requireContext();
  if (!canManageBilling(context)) return { view: { kind: "forbidden" } };
  const method = methodOf(input);
  // With nothing to charge no way of paying is sent: were there something after all, the backend refuses it
  const free = input.provider === null && input.flow === null && MAY_BE_FREE.includes(input.kind);
  if (
    (method === null && !free) ||
    !(CHECKOUT_KINDS as readonly string[]).includes(input.kind) ||
    !KEY.test(input.key)
  )
    return INVALID;

  const { kind, planCode, priceId } = input;
  const seats = input.seats ?? null;
  if (!isSeats(seats) || (kind === "seats" && seats === null)) return INVALID;
  // A coupon rides only with a purchase, and only a well formed code is sent (the backend judges it)
  const coupon = kind === "buy" && input.coupon !== null ? cleanCouponCode(input.coupon) : null;
  if (kind === "buy" && input.coupon !== null && coupon === null) return INVALID;
  const needsPrice = kind === "buy" || kind === "trial" || kind === "change" || kind === "pack";
  // A pack of credits is for a wallet: the module must be on (the backend answers 404 otherwise, this is the closed door)
  if (kind === "pack" && !hasModule(context, "credits")) return INVALID;
  if (needsPrice && !isId(priceId)) return INVALID;
  if ((kind === "buy" || kind === "trial") && (planCode === null || !PLAN_CODE.test(planCode)))
    return INVALID;

  let result;
  if (kind === "renew") result = await renew(session, method, input.key);
  else if (kind === "buy" || kind === "trial")
    result = await subscribe(
      session,
      {
        planCode: planCode as string,
        priceId: priceId as number,
        trial: kind === "trial",
        seats,
        method,
        couponCode: coupon,
      },
      input.key,
    );
  // The other three always charge something
  else if (method === null) return INVALID;
  else if (kind === "pack")
    result = await buyPack(session, { packId: priceId as number, method }, input.key);
  else if (kind === "change")
    result = await payChange(session, { priceId: priceId as number, seats, method }, input.key);
  else result = await paySeats(session, { seats: seats as number, method }, input.key);

  if (!result.ok) {
    const { error } = result;
    // Nothing was going to be charged and the total is another one now, or another tab did it first: nothing was charged
    if (method === null && error.kind === "http" && error.status === 400)
      return { nothingCharged: true };
    return stateOfError(error);
  }
  return stateOfAnswer(result.value, session);
}

function stateOfError(error: ApiError): CheckoutState {
  if (isLost(error)) return { lost: true, view: errorViewOf(error) };
  const refusal = notCharged(error);
  if (refusal !== undefined) return { view: { kind: "refused", reason: refusal } };
  const failure = failureOf(error);
  if (error.kind === "http" && error.status === 409) {
    if (failure.view.reason === "trial_not_available") return { trialUnavailable: true };
    // Another payment of the person has an unknown result, so a new one is refused. Only this reason says so: the 409
    // of a payment that is already canceled or cannot make that step comes with no reason, and is an ordinary error.
    if (failure.view.reason === "payment_being_verified") return { blocked: true };
  }
  return failure.quota === undefined
    ? { view: failure.view }
    : { view: failure.view, quota: failure.quota };
}

async function stateOfAnswer(answer: PaymentAnswer, session: SessionData): Promise<CheckoutState> {
  const outcome = outcomeOf(answer.payment, answer.nextAction, answer.subscription !== null);
  if (outcome.kind !== "done") return { outcome };
  // Paid: the plan chosen before is used up (the backend removes it by itself, the cookie of this browser is cleared)
  await forgetPlanIntent(session);
  // Only when this browser has the cookie: an action that writes a cookie makes Next draw the page again, and the page of a
  // change that was just made sees nothing left to pay and redirects, which would swallow the «Payment confirmed» screen
  if ((await readPlanIntent()) !== null) await clearPlanIntent();
  // No revalidation of /billing here: this very page is `buy` and would redirect to the plans (the subscription is alive
  // now) and swallow the success screen. The pages of billing are dynamic: they read the backend on every visit.
  const sub = answer.subscription;
  return {
    outcome,
    until: sub === null ? null : (sub.trialEndsAt ?? sub.currentPeriodEnd),
    seats: sub?.quantity ?? null,
  };
}

/** Asks the backend for the state of a payment of mine now (it reads it from the provider when it has to). */
export async function paymentStatusAction(id: number): Promise<PaymentState> {
  const { session } = await requireContext();
  if (!isId(id)) return { notFound: true };
  const result = await getPayment(session, id);
  if (!result.ok) return { view: errorViewOf(result.error) };
  if (result.value.status === "succeeded") revalidatePath("/billing", "layout");
  return { payment: result.value };
}

/**
 * The customer came back from the page of the provider: the backend reads the payment from the provider NOW (it does not
 * wait for a webhook that may be late). When the provider saved a card (Tilopay) the data of the way back go along, and
 * the backend charges the saved card when the payment has an amount. Only the five keys of the way back are sent, and only
 * as short texts; with none, the call carries no `return`.
 */
export async function confirmReturnAction(
  id: number,
  query: Readonly<Record<string, string>>,
): Promise<PaymentState> {
  const { session } = await requireContext();
  if (!isId(id)) return { notFound: true };
  const result = await confirmPayment(session, id, returnParamsOf(query));
  if (!result.ok) return { view: errorViewOf(result.error) };
  if (result.value.status === "succeeded") revalidatePath("/billing", "layout");
  return { payment: result.value };
}
