import type { createBillingExtrasMock } from "./billing-extras";
import type { createCompaniesMock } from "./companies";
import type { createPaymentsMock } from "./payments";
import type { createPlansMock, Plan, Price } from "./plans";
import type { Call, Reply } from "./platform";
import { overOf, type FitOver } from "./plan-fit";
import { USERS, findUser, type MockUser } from "./users";

/**
 * The subscriptions of the mock backend (module billing): "my subscription" (`/me/subscription*`, `/me/usage`) and the
 * routes of the platform (`/subscriptions`). It answers like the backend of phase 2b: a free trial with no card, a quote
 * for a change (up applies now with a prorated charge, down waits for the end of the period), cancel with a reason and
 * resume, a refresh of a suspended or closed company. The state is one subscription per owner (the company in a
 * multi-tenant app, the user in a single-company one) and `control` puts it in any of the states the screens draw.
 * Test-only; dates are counted from the moment of the call.
 */

type Companies = ReturnType<typeof createCompaniesMock>;
type Plans = ReturnType<typeof createPlansMock>;
type Payments = ReturnType<typeof createPaymentsMock>;
type Extras = ReturnType<typeof createBillingExtrasMock>;

const DAY = 24 * 60 * 60 * 1000;
const NOTICE_DAYS = 7;
const REASONS = ["too_expensive", "missing_features", "not_using", "switching", "other"];

interface Sub {
  id: number;
  owner: string;
  planCode: string;
  priceId: number;
  status: "trialing" | "active" | "past_due" | "canceled" | "expired";
  start: number;
  end: number;
  cancelAtEnd: boolean;
  trialEndsAt: number | null;
  pastDueSince: number | null;
  nextRetryAt: number | null;
  graceEndsAt: number | null;
  auto: boolean;
  card: { brand: string; last4: string } | null;
  scheduled: { priceId: number; appliesAt: number } | null;
  /** The next period was paid while a downgrade waited: the change can no longer be undone. */
  nextPaid?: boolean;
  /** A plan the platform gave (2.1p.2): when it ends, or `null` for one with no end. Nothing is ever charged. */
  gift?: { until: number | null };
}

export type Scenario =
  | "seed"
  | "none"
  | "activeAuto"
  | "agencyActive"
  | "activeManual"
  | "payDue"
  | "payDueYearly"
  | "trial"
  | "pastDueAuto"
  | "pastDueManual"
  | "ending"
  | "endingSoon"
  | "trialSoon"
  | "scheduled"
  | "scheduledManual"
  | "gift"
  | "giftUntil";
const SCENARIOS: readonly Scenario[] = [
  "seed",
  "none",
  "activeAuto",
  "agencyActive",
  "activeManual",
  "payDue",
  "payDueYearly",
  "trial",
  "pastDueAuto",
  "pastDueManual",
  "endingSoon",
  "trialSoon",
  "ending",
  "scheduled",
  "scheduledManual",
  "gift",
  "giftUntil",
];
type UsageLevel = "normal" | "warn" | "full";

const envelope = (
  status: number,
  message: string,
  data: unknown,
  info: string | null,
  extra = {},
) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info,
  ...extra,
});
const ok = (data: unknown, extra = {}): Reply => ({
  status: 200,
  body: envelope(200, "Success", data, "Success", extra),
});
const TEXT: Record<number, string> = {
  400: "Bad Request",
  422: "Unprocessable Entity",
  402: "Payment Required",
  403: "Forbidden",
  404: "Not Found",
  409: "Conflict",
};
/** A refusal with its `reason` (the `info` is developer text that must never reach a screen). */
const refuse = (status: number, reason: string | null): Reply => ({
  status,
  body: envelope(
    status,
    TEXT[status] ?? "Bad Request",
    reason === null ? null : { reason },
    "INTERNAL-ONLY subscription rule",
  ),
});

const iso = (time: number): string => new Date(time).toISOString();
const monthOf = (price: Price): number =>
  price.interval === "year" ? price.amount / 12 : price.amount;
const lengthOf = (price: Price): number => (price.interval === "year" ? 365 : 30) * DAY;

export interface SubscriptionsWho {
  user: MockUser;
  organizationId: string | null;
  /** Whether the person holds a permission where they work (the owner of a company has `organization.billing`). */
  can: (permission: string) => boolean;
}

export function createSubscriptionsMock(
  plans: Plans,
  companies: Companies,
  pay: Payments,
  extras: Extras,
) {
  const subs = new Map<string, Sub | null>();
  const trialUsed = new Set<string>();
  const keys = new Map<string, { fingerprint: string; reply: Reply }>();
  const state = {
    scenario: "seed" as Scenario,
    trialAvailable: true,
    usage: "normal" as UsageLevel,
    lastCancel: null as { reason: string | null; comment: string | null } | null,
    lastChange: null as { priceId: number; status: string } | null,
  };
  let nextId = 1;

  const ownerOf = (who: SubscriptionsWho): string => who.organizationId ?? who.user.email;

  /** An active Pro subscription of a card that renews by itself, in the middle of its month. */
  const active = (owner: string): Sub => {
    const now = Date.now();
    return {
      id: nextId++,
      owner,
      planCode: "pro",
      priceId: 1,
      status: "active",
      start: now - 10 * DAY,
      end: now + 20 * DAY,
      cancelAtEnd: false,
      trialEndsAt: null,
      pastDueSince: null,
      nextRetryAt: null,
      graceEndsAt: null,
      auto: true,
      card: { brand: "Visa", last4: "4242" },
      scheduled: null,
    };
  };

  /** A subscription of the shape each scenario names, for `owner`. */
  const build = (owner: string, scenario: Scenario): Sub | null => {
    const now = Date.now();
    const base = active(owner);
    switch (scenario) {
      case "none":
        return null;
      case "seed":
        return owner === "org-1" || owner === "org-5" ? base : null;
      case "activeAuto":
        return base;
      case "agencyActive":
        return { ...base, planCode: "agency", priceId: 3 };
      case "activeManual":
        return { ...base, auto: false, card: null, end: now + 25 * DAY };
      case "payDue":
        return { ...base, auto: false, card: null, end: now + 5 * DAY };
      // On the yearly price of Pro (id 2) while the plan still sells the monthly one first
      case "payDueYearly":
        return { ...base, priceId: 2, auto: false, card: null, end: now + 5 * DAY };
      case "trial": {
        const savedCard = plans.lookup.trialMode() === "start";
        return {
          ...base,
          status: "trialing",
          start: now - 4 * DAY,
          end: now + 10 * DAY,
          trialEndsAt: now + 10 * DAY,
          auto: savedCard,
          card: savedCard ? base.card : null,
        };
      }
      case "pastDueAuto":
        return {
          ...base,
          status: "past_due",
          pastDueSince: now - 2 * DAY,
          nextRetryAt: now + 1 * DAY,
          graceEndsAt: now + 5 * DAY,
        };
      case "pastDueManual":
        return {
          ...base,
          status: "past_due",
          auto: false,
          card: null,
          pastDueSince: now - 2 * DAY,
          graceEndsAt: now + 5 * DAY,
        };
      case "ending":
        return { ...base, cancelAtEnd: true, end: now + 12 * DAY };
      // Notices of the whole app (phase 2d): a subscription that ends in 4 days, and a trial that ends in 2
      case "endingSoon":
        return { ...base, cancelAtEnd: true, end: now + 4 * DAY };
      case "trialSoon": {
        const savedCard = plans.lookup.trialMode() === "start";
        return {
          ...base,
          status: "trialing",
          start: now - 12 * DAY,
          end: now + 2 * DAY,
          trialEndsAt: now + 2 * DAY,
          auto: savedCard,
          card: savedCard ? base.card : null,
        };
      }
      case "scheduled":
        return {
          ...base,
          planCode: "agency",
          priceId: 3,
          scheduled: { priceId: 1, appliesAt: base.end },
        };
      // A downgrade that waits, paid by hand: the next period is the one of the plan it goes to
      case "scheduledManual":
        return {
          ...base,
          planCode: "agency",
          priceId: 3,
          auto: false,
          card: null,
          end: now + 5 * DAY,
          scheduled: { priceId: 1, appliesAt: now + 5 * DAY },
        };
      // A plan the platform gave: with no end, and until a day two months ahead (its free period ends before)
      case "gift":
        return { ...base, auto: false, card: null, gift: { until: null } };
      case "giftUntil":
        return { ...base, auto: false, card: null, gift: { until: now + 60 * DAY } };
    }
  };

  const get = (owner: string): Sub | null => {
    if (!subs.has(owner)) subs.set(owner, build(owner, state.scenario));
    return subs.get(owner) ?? null;
  };
  const live = (sub: Sub | null): sub is Sub =>
    sub !== null && sub.status !== "canceled" && sub.status !== "expired";

  const priceOf = (sub: Sub) => plans.lookup.price(sub.priceId);

  /**
   * What paying the next period charges, as the backend works it out (`next_charge`): the price of the next period (the
   * one of a downgrade that waits) minus the coupons of the owner and its credit. `null` when nobody asks the customer
   * to pay it: the subscription ends, it renews by itself, or its price has no period.
   */
  const nextChargeOf = (sub: Sub, code: unknown = null) => {
    if (!live(sub) || sub.cancelAtEnd || sub.auto || sub.status === "trialing" || sub.gift)
      return null;
    const target =
      sub.scheduled === null ? priceOf(sub) : plans.lookup.price(sub.scheduled.priceId);
    if (target === undefined || target.price.amount <= 0 || target.price.interval === null)
      return null;
    const amount = target.price.amount;
    const discount = extras.discountFor(sub.owner, amount, code);
    const credit = Math.min(pay.credit(), amount - discount);
    const total = amount - discount - credit;
    return {
      target,
      value: {
        price_id: target.price.id,
        plan_code: target.plan.code,
        amount,
        discount,
        credit,
        total,
        total_display: (total / 100).toFixed(2),
        currency: target.price.currency,
        interval: target.price.interval,
        interval_count: target.price.interval_count,
      },
    };
  };

  const wire = (sub: Sub) => {
    const renewalNotice =
      !sub.auto && sub.status === "active" && sub.gift === undefined
        ? sub.end - NOTICE_DAYS * DAY
        : null;
    const endsAt = sub.cancelAtEnd ? sub.end : (sub.gift?.until ?? null);
    const target = sub.scheduled === null ? undefined : plans.lookup.price(sub.scheduled.priceId);
    return {
      id: sub.id,
      user_id: null,
      plan_code: sub.planCode,
      status: sub.status,
      current_period_start: iso(sub.start),
      current_period_end: iso(sub.end),
      cancel_at_period_end: sub.cancelAtEnd,
      trial_ends_at: sub.trialEndsAt === null ? null : iso(sub.trialEndsAt),
      past_due_since: sub.pastDueSince === null ? null : iso(sub.pastDueSince),
      next_retry_at: sub.nextRetryAt === null ? null : iso(sub.nextRetryAt),
      grace_ends_at: sub.graceEndsAt === null ? null : iso(sub.graceEndsAt),
      has_saved_payment_method: sub.card !== null,
      renews_automatically: sub.auto,
      renewal_notice_at: renewalNotice === null ? null : iso(renewalNotice),
      complimentary: sub.gift !== undefined,
      ends_at: endsAt === null ? null : iso(endsAt),
      scheduled_change:
        sub.scheduled === null || target === undefined
          ? null
          : {
              price_id: target.price.id,
              plan_code: target.plan.code,
              plan_name: target.plan.name,
              amount: target.price.amount,
              currency: target.price.currency,
              interval: target.price.interval,
              applies_at: iso(sub.scheduled.appliesAt),
            },
      payment_method: sub.auto ? sub.card : null,
      next_charge: nextChargeOf(sub)?.value ?? null,
    };
  };

  const mine = (who: SubscriptionsWho): Reply => {
    const owner = ownerOf(who);
    const sub = get(owner);
    // A subscription that is over leaves the account on the default plan again
    const current = live(sub) ? priceOf(sub) : undefined;
    const fallback = plans.lookup.defaultPlan();
    const plan = current?.plan ?? fallback;
    // Like the backend: `plan.price` is the FIRST price the plan sells; `subscription.price` is the one the subscription
    // is on, which is what a renewal charges
    const first = plan?.prices.find((item) => item.status === "active");
    const paid = current?.price;
    return ok({
      plan:
        plan === undefined
          ? null
          : {
              code: plan.code,
              name: plan.name,
              price: first?.amount ?? 0,
              currency: first?.currency ?? "USD",
              interval: first?.interval ?? null,
              is_default: plan.is_default,
            },
      subscription:
        sub === null
          ? null
          : {
              ...wire(sub),
              price:
                paid === undefined
                  ? null
                  : {
                      price_id: paid.id,
                      amount: paid.amount,
                      amount_display: (paid.amount / 100).toFixed(2),
                      currency: paid.currency,
                      type: paid.type,
                      interval: paid.interval,
                      interval_count: paid.interval_count,
                    },
            },
      trial_available: !live(sub) && state.trialAvailable && !trialUsed.has(owner),
      complimentary: live(sub) && sub.gift !== undefined,
    });
  };

  /** `used / limit` of each metric, from the usage level the test picked. */
  const usage = (who: SubscriptionsWho): Reply => {
    const sub = get(ownerOf(who));
    const plan = (live(sub) ? priceOf(sub)?.plan : undefined) ?? plans.lookup.defaultPlan();
    if (plan === undefined) return ok({ plan: "", metrics: [] });
    const share = state.usage === "full" ? 1 : state.usage === "warn" ? 0.85 : 0.2;
    // The seats and the client workspaces count what exists: the people and the agency mocks add those
    const metrics: Record<string, unknown>[] = Object.entries(plan.limits)
      .filter(([metric]) => metric !== "members" && metric !== "client_workspaces")
      .map(([metric, limit]) => {
        const period = /_per_(day|week|month)$/.exec(metric)?.[1] ?? "lifetime";
        const used = Math.floor(limit * share);
        const reset = period === "lifetime" ? null : iso(Date.now() + 3 * DAY);
        return { metric, period, limit, used, remaining: limit - used, resets_at: reset };
      });
    // A metric with no limit, to draw "no limit" (paid plans only)
    if (metrics.length > 0 && !plan.is_default)
      metrics.push({
        metric: "reports_per_month",
        period: "month",
        limit: null,
        used: 120,
        remaining: null,
        resets_at: iso(Date.now() + 10 * DAY),
      });
    return ok({ plan: plan.code, metrics });
  };

  /** What a change to `priceId` would do, or the refusal. */
  const quoteOf = (sub: Sub, priceId: unknown) => {
    const target = plans.lookup.price(priceId);
    const current = priceOf(sub);
    if (
      target === undefined ||
      current === undefined ||
      target.price.status !== "active" ||
      target.price.type !== "recurring" ||
      target.plan.status !== "active" ||
      target.price.id === current.price.id
    )
      return refuse(400, "invalid_plan");
    const now = Date.now();
    const trial = sub.status === "trialing";
    const up = monthOf(target.price) > monthOf(current.price);
    const left = Math.max(0, sub.end - now) / lengthOf(current.price);
    const credit = trial || !up ? 0 : Math.round(current.price.amount * left);
    const chargeNow = trial || !up ? 0 : Math.max(0, target.price.amount - credit);
    const now_ = trial || up;
    const effective = now_ ? now : sub.end;
    return {
      target,
      quote: {
        kind: up ? "upgrade" : "downgrade",
        applies: now_ ? "now" : "period_end",
        in_trial: trial,
        from_price_id: current.price.id,
        to_price_id: target.price.id,
        to_plan_code: target.plan.code,
        currency: "USD",
        current_amount: current.price.amount,
        new_amount: target.price.amount,
        credit,
        charge_now: chargeNow,
        leftover_credit: 0,
        effective_at: iso(effective),
        new_period_start: iso(effective),
        new_period_end: iso(effective + lengthOf(target.price)),
        // 2.1p: what the company has over the limits of the new plan (empty: it fits)
        over: overOf(
          companies.store,
          companies.store.company(sub.owner) ? sub.owner : null,
          target.plan,
        ),
      },
    };
  };

  /** 2.1p: the refusal of a voluntary move to a plan that does not fit, with what is over. */
  const overLimit = (over: FitOver[]): Reply => ({
    status: 409,
    body: envelope(409, "Conflict", { reason: "plan_over_limit", over }, "INTERNAL-ONLY plan fit"),
  });

  const needsBilling = (who: SubscriptionsWho): Reply | null =>
    who.user.tenancy === "single" || who.can("organization.billing") ? null : refuse(403, null);

  /**
   * A call with an `Idempotency-Key` (mandatory): the same key and the same request answers the same, another request
   * with that key is refused with 422 (as the real backend does).
   */
  const once = (call: Call, owner: string, make: () => Reply): Reply => {
    if (call.idempotencyKey === undefined || call.idempotencyKey.length < 8)
      return refuse(400, "invalid_request");
    const slot = `${owner}|${call.idempotencyKey}`;
    const fingerprint = `${call.path}|${JSON.stringify(call.body)}`;
    const seen = keys.get(slot);
    if (seen !== undefined)
      return seen.fingerprint === fingerprint ? seen.reply : refuse(422, "idempotency_key_reused");
    const reply = make();
    if (reply.status < 400) keys.set(slot, { fingerprint, reply });
    return reply;
  };

  /** Whether the provider the person paid with renews the subscription by itself (and keeps the card). */
  const autoOf = (provider: unknown): boolean =>
    pay.providers().find((item) => item.name === provider)?.renews_automatically === true;

  const meRoute = (call: Call, who: SubscriptionsWho): Reply | null => {
    const { method, path, query, body } = call;
    if (path.startsWith("/me/payments"))
      return plans.isOn() ? pay.route(call, ownerOf(who)) : refuse(404, null);
    if (
      path.startsWith("/me/coupons") ||
      path.startsWith("/me/receipts") ||
      path === "/me/billing_details"
    ) {
      if (!plans.isOn()) return refuse(404, null);
      const denied = needsBilling(who);
      if (denied !== null) return denied;
      return extras.route(call, ownerOf(who), (id) => plans.lookup.price(id)?.price);
    }
    if (!path.startsWith("/me/subscription") && path !== "/me/usage") return null;
    if (!plans.isOn()) return refuse(404, null);
    const owner = ownerOf(who);
    // A client workspace the agency pays for has no subscription of its own: it shows the plan of the agency
    const company =
      who.organizationId === null ? undefined : companies.store.company(who.organizationId);
    const agency = company?.parentId ?? null;
    if (
      company !== undefined &&
      agency !== null &&
      company.billingMode === "parent" &&
      company.transferred !== true
    ) {
      if (method === "GET" && path === "/me/subscription") {
        const covered = mine({ ...who, organizationId: agency });
        const body = covered.body as { data: Record<string, unknown> };
        body.data = { ...body.data, subscription: null, covered_by_agency: true };
        return covered;
      }
      if (method === "GET" && path === "/me/usage")
        return usage({ ...who, organizationId: agency });
      return refuse(409, "covered_by_agency");
    }
    if (method === "GET" && path === "/me/subscription") return mine(who);
    if (method === "GET" && path === "/me/usage") return usage(who);
    const denied = needsBilling(who);
    const sub = get(owner);
    if (method === "GET" && path === "/me/subscription/change/quote") {
      if (denied !== null) return denied;
      if (!live(sub)) return refuse(404, "not_found");
      if (sub.gift !== undefined) return refuse(409, "complimentary");
      const result = quoteOf(sub, Number(query.get("price_id")));
      return "quote" in result ? ok(result.quote) : result;
    }
    // 2.1p: whether what the company has fits a plan (only the limits that count what exists)
    if (method === "GET" && path === "/me/subscription/fit") {
      if (denied !== null) return denied;
      const plan = plans.lookup.plan(query.get("plan_code"));
      if (plan === undefined || plan.status !== "active") return refuse(400, "invalid_plan");
      const over = overOf(companies.store, who.organizationId, plan);
      return ok({ plan_code: plan.code, fits: over.length === 0, over });
    }
    if (method !== "POST") return null;
    if (denied !== null) return denied;
    if (path === "/me/subscription") {
      return once(call, owner, () => {
        const target = plans.lookup.price(body.price_id);
        if (target === undefined || target.plan.code !== body.plan_code)
          return refuse(400, "invalid_plan");
        // A plan the platform gave does not stop a purchase: what is bought takes its place
        if (live(sub) && sub.gift === undefined) return refuse(409, "invalid_request");
        const over = overOf(companies.store, who.organizationId, target.plan);
        if (over.length > 0) return overLimit(over);
        const free =
          target.price.trial_days > 0 &&
          state.trialAvailable &&
          !trialUsed.has(owner) &&
          !live(sub);
        const wantsTrial = body.trial === true;
        // A trial that was asked for and is not there (used already, or this price has none): nothing is charged
        if (wantsTrial && !free) return refuse(409, "trial_not_available");
        const now = Date.now();
        const trial = (): Sub => ({
          ...active(owner),
          planCode: target.plan.code,
          priceId: target.price.id,
          status: "trialing",
          start: now,
          end: now + target.price.trial_days * DAY,
          trialEndsAt: now + target.price.trial_days * DAY,
          auto: false,
          card: null,
        });
        if (wantsTrial && plans.lookup.trialMode() === "end") {
          const created = trial();
          subs.set(owner, created);
          trialUsed.add(owner);
          return ok({
            payment: null,
            next_action: { type: "none", url: null },
            subscription: wire(created),
          });
        }
        if (typeof body.provider !== "string") return refuse(400, "invalid_request");
        const auto = autoOf(body.provider);
        // The card at the start: a payment of 0 that saves the card; the trial begins when it succeeds
        if (wantsTrial)
          return pay.start({
            owner,
            amount: 0,
            currency: target.price.currency,
            purpose: "trial_setup",
            provider: body.provider,
            flow: body.flow,
            token: body.payment_method_token,
            key: call.idempotencyKey ?? "",
            apply: () => {
              const created = { ...trial(), auto, card: auto ? active(owner).card : null };
              subs.set(owner, created);
              trialUsed.add(owner);
              return wire(created);
            },
          });
        const refusedCoupon = extras.check(body.coupon_code);
        if (refusedCoupon !== null) return refusedCoupon;
        const discount = extras.discountFor(owner, target.price.amount, body.coupon_code ?? "");
        return pay.start({
          owner,
          amount: target.price.amount - discount,
          currency: target.price.currency,
          purpose: "subscription",
          description: `${target.plan.name} plan`,
          planCode: target.plan.code,
          discount,
          coupon: body.coupon_code,
          provider: body.provider,
          flow: body.flow,
          token: body.payment_method_token,
          key: call.idempotencyKey ?? "",
          apply: () => {
            const created: Sub = {
              ...active(owner),
              planCode: target.plan.code,
              priceId: target.price.id,
              start: now,
              end: now + lengthOf(target.price),
              auto,
              card: auto ? active(owner).card : null,
            };
            subs.set(owner, created);
            return wire(created);
          },
        });
      });
    }
    if (path === "/me/subscription/renew") {
      return once(call, owner, () => {
        if (!live(sub)) return refuse(404, "not_found");
        if (sub.gift !== undefined) return refuse(409, "complimentary");
        const current = priceOf(sub);
        if (current === undefined || typeof body.provider !== "string")
          return refuse(400, "invalid_request");
        const refusedCoupon = extras.check(body.coupon_code);
        if (refusedCoupon !== null) return refusedCoupon;
        // What the next period costs now (a downgrade that waits changes the price), with the coupon sent with this call
        const next = nextChargeOf({ ...sub, auto: false }, body.coupon_code ?? "");
        const price = next?.target.price ?? current.price;
        const amount = next === null ? price.amount : next.value.total;
        return pay.start({
          owner,
          amount,
          currency: price.currency,
          purpose: "subscription_renewal",
          description: `${(next?.target.plan ?? current.plan).name} plan, next period`,
          planCode: (next?.target.plan ?? current.plan).code,
          discount: next?.value.discount ?? 0,
          credit: next?.value.credit ?? 0,
          coupon: body.coupon_code,
          provider: body.provider,
          flow: body.flow,
          token: body.payment_method_token,
          key: call.idempotencyKey ?? "",
          apply: () => {
            sub.end = Math.max(sub.end, Date.now()) + lengthOf(current.price);
            sub.status = "active";
            sub.pastDueSince = null;
            sub.nextRetryAt = null;
            sub.graceEndsAt = null;
            // The plan and the price stay as they are until the day the downgrade applies; the change is paid for now
            if (sub.scheduled !== null) sub.nextPaid = true;
            return wire(sub);
          },
        });
      });
    }
    if (path === "/me/subscription/change") {
      return once(call, owner, () => {
        if (!live(sub)) return refuse(404, "not_found");
        if (sub.gift !== undefined) return refuse(409, "complimentary");
        // As the real backend: a whole number, never the text of one
        if (!Number.isInteger(body.price_id) || Number(body.price_id) <= 0)
          return refuse(400, "invalid_request");
        const result = quoteOf(sub, Number(body.price_id));
        if (!("quote" in result)) return result;
        // A voluntary move to a plan that does not fit is refused (a cancel never is)
        if (result.quote.over.length > 0) return overLimit(result.quote.over);
        const target = result.target;
        const charge = result.quote.charge_now;
        if (charge > 0) {
          if (typeof body.provider !== "string" || !pay.offered())
            return refuse(402, "payment_required");
          return pay.start({
            owner,
            amount: charge,
            currency: "USD",
            purpose: "subscription_change",
            provider: body.provider,
            flow: body.flow,
            token: body.payment_method_token,
            key: call.idempotencyKey ?? "",
            apply: () => {
              sub.planCode = target.plan.code;
              sub.priceId = target.price.id;
              sub.scheduled = null;
              state.lastChange = { priceId: target.price.id, status: "applied" };
              return wire(sub);
            },
          });
        }
        const status = result.quote.applies === "now" ? "applied" : "scheduled";
        if (status === "applied") {
          sub.planCode = result.target.plan.code;
          sub.priceId = result.target.price.id;
          sub.scheduled = null;
        } else sub.scheduled = { priceId: result.target.price.id, appliesAt: sub.end };
        state.lastChange = { priceId: result.target.price.id, status };
        return ok({
          change: { status, effective_at: result.quote.effective_at },
          subscription: wire(sub),
        });
      });
    }
    if (path === "/me/subscription/change/cancel") {
      if (!live(sub)) return refuse(404, "not_found");
      if (sub.scheduled === null) return refuse(409, "no_scheduled_change");
      if (sub.nextPaid === true) return refuse(409, "next_period_paid");
      sub.scheduled = null;
      return ok(wire(sub));
    }
    if (path === "/me/subscription/cancel") {
      if (!live(sub)) return refuse(404, "not_found");
      const reason = typeof body.reason === "string" ? body.reason : null;
      const comment = typeof body.comment === "string" ? body.comment.slice(0, 500) : null;
      if (reason !== null && !REASONS.includes(reason)) return refuse(400, "invalid_request");
      if (sub.cancelAtEnd) return refuse(409, "already_canceled");
      sub.cancelAtEnd = true;
      state.lastCancel = { reason, comment };
      return ok(wire(sub));
    }
    if (path === "/me/subscription/resume") {
      if (!live(sub)) return refuse(404, "not_found");
      if (who.organizationId !== null && companies.store.company(who.organizationId)?.closesAt)
        return refuse(409, "closing_scheduled");
      if (!sub.cancelAtEnd) return refuse(409, "nothing_to_resume");
      sub.cancelAtEnd = false;
      return ok(wire(sub));
    }
    return null;
  };

  // ---- the routes of the platform ----

  const nameOf = (email: string): string => findUser(email)?.name ?? email;
  const rowOf = (sub: Sub, plan: Plan | undefined) => {
    const company = companies.store.company(sub.owner);
    const ownerEmail =
      company === undefined
        ? sub.owner
        : (companies.store
            .members()
            .find(
              (member) =>
                member.organizationId === sub.owner &&
                member.role === "owner" &&
                member.status === "active",
            )?.email ?? null);
    const [first = "", ...rest] = ownerEmail === null ? [] : nameOf(ownerEmail).split(" ");
    return {
      ...wire(sub),
      user_id: company === undefined ? sub.owner : null,
      organization_id: company === undefined ? null : sub.owner,
      organization_name: company?.name ?? null,
      plan_name: plan?.name ?? sub.planCode,
      owner:
        ownerEmail === null
          ? null
          : { id: ownerEmail, first_name: first, last_name: rest.join(" "), email: ownerEmail },
    };
  };
  /** Every owner that can have a subscription: the companies, and the users of a single-company app. */
  const owners = (): string[] => [
    ...[1, 2, 3, 4, 5, 6, 7, 8]
      .map((index) => `org-${String(index)}`)
      .filter((id) => companies.store.company(id) !== undefined),
    ...USERS.filter((user) => user.tenancy === "single").map((user) => user.email),
  ];

  const adminRoute = (call: Call, who: SubscriptionsWho): Reply | null => {
    const { method, path, query, body } = call;
    if (!path.startsWith("/subscriptions")) return null;
    if (!plans.isOn()) return refuse(404, null);
    const allow = (key: string) => who.user.permissions[key] !== undefined;
    if (method === "GET" && path === "/subscriptions") {
      if (!allow("subscription.get_all")) return refuse(403, null);
      const q = (query.get("q") ?? "").toLowerCase();
      const status = query.get("status");
      const planCode = query.get("plan_code");
      const organization = query.get("organization_id");
      const rows = owners()
        .map((owner) => get(owner))
        .filter((sub): sub is Sub => sub !== null)
        .map((sub) => rowOf(sub, plans.lookup.plan(sub.planCode)))
        .filter(
          (row) =>
            (status === null || row.status === status) &&
            (planCode === null || row.plan_code === planCode) &&
            (organization === null || row.organization_id === organization) &&
            (q === "" ||
              [row.organization_name, row.plan_name, row.owner?.email, row.owner?.first_name]
                .join(" ")
                .toLowerCase()
                .includes(q)),
        );
      const size = Math.min(100, Math.max(1, Number(query.get("size") ?? 25) || 25));
      const page = Math.max(1, Number(query.get("page") ?? 1) || 1);
      return ok(rows.slice((page - 1) * size, page * size), {
        pagination: {
          total: rows.length,
          page,
          size,
          total_pages: Math.max(1, Math.ceil(rows.length / size)),
        },
      });
    }
    if (method === "POST" && path === "/subscriptions") {
      if (!allow("subscription.create")) return refuse(403, null);
      const owner =
        typeof body.organization_id === "string"
          ? body.organization_id
          : typeof body.user_id === "string"
            ? body.user_id
            : null;
      const plan = plans.lookup.plan(body.plan_code);
      const known = owner !== null && owners().includes(owner);
      if (!known || plan === undefined || plan.status !== "active")
        return refuse(400, "invalid_plan");
      const now = Date.now();
      // Three shapes: no end (`forever`), until a future date (`current_period_end`) or one period (none of the two)
      const wrong = (field: string, code: string): Reply => ({
        status: 400,
        body: envelope(
          400,
          "Bad Request",
          { errors: [{ field, code }] },
          "INTERNAL-ONLY gift rule",
        ),
      });
      const dated = body.current_period_end !== undefined;
      if (body.forever !== undefined && (typeof body.forever !== "boolean" || dated))
        return wrong("forever", "invalid");
      const until = dated ? Date.parse(String(body.current_period_end)) : now + 30 * DAY;
      if (Number.isNaN(until)) return wrong("current_period_end", "invalid");
      if (until <= now) return wrong("current_period_end", "out_of_range");
      const priceId = plan.prices.find((price) => price.status === "active")?.id ?? 0;
      const gift: Sub = {
        ...active(owner),
        planCode: plan.code,
        priceId,
        start: now,
        // Like the backend: the period is a free one of the plan; the real end is `ends_at`
        end: Math.min(until, now + 30 * DAY),
        auto: false,
        card: null,
        gift: { until: body.forever === true ? null : until },
      };
      subs.set(owner, gift);
      return ok(rowOf(gift, plan));
    }
    const one = /^\/subscriptions\/(\d+)$/.exec(path);
    if (method === "PUT" && one) {
      if (!allow("subscription.update")) return refuse(403, null);
      const found = owners()
        .map((owner) => get(owner))
        .find((sub) => sub?.id === Number(one[1]));
      if (found === undefined || found === null) return refuse(404, "not_found");
      if (typeof body.plan_code === "string") {
        const plan = plans.lookup.plan(body.plan_code);
        if (plan === undefined || plan.status !== "active") return refuse(400, "invalid_plan");
        found.planCode = plan.code;
        found.priceId = plan.prices.find((price) => price.status === "active")?.id ?? found.priceId;
        found.scheduled = null;
      }
      if (typeof body.current_period_end === "string") {
        found.end = Date.parse(body.current_period_end);
        // The end of a gift that has one moves with it
        if (found.gift !== undefined && found.gift.until !== null)
          found.gift = { until: found.end };
      }
      if (typeof body.cancel_at_period_end === "boolean")
        found.cancelAtEnd = body.cancel_at_period_end;
      if (body.status === "canceled" || body.status === "expired") found.status = body.status;
      return ok(rowOf(found, plans.lookup.plan(found.planCode)));
    }
    return null;
  };

  return {
    reset: () => {
      subs.clear();
      trialUsed.clear();
      keys.clear();
      nextId = 1;
      Object.assign(state, {
        scenario: "seed",
        trialAvailable: true,
        usage: "normal",
        lastCancel: null,
        lastChange: null,
      });
    },
    /**
     * `/__billing`: `sub` puts every owner in one of the states of the screens (or `owner` just one), `trialAvailable`
     * says whether the free trial is still there, and `usage` fills the usage bars (normal, warn at 85 %, full).
     */
    control: (body: Record<string, unknown>) => {
      const scenario = SCENARIOS.find((item) => item === body.sub);
      if (scenario !== undefined) {
        if (typeof body.owner === "string") subs.set(body.owner, build(body.owner, scenario));
        else {
          subs.clear();
          state.scenario = scenario;
        }
      }
      if (typeof body.trialAvailable === "boolean") {
        state.trialAvailable = body.trialAvailable;
        if (body.trialAvailable) trialUsed.clear();
      }
      if (body.usage === "normal" || body.usage === "warn" || body.usage === "full")
        state.usage = body.usage;
      return { ...state };
    },
    /** The routes of the subscription of the person and of the platform; `null` when the call is not one of them. */
    route: (call: Call, who: SubscriptionsWho): Reply | null =>
      meRoute(call, who) ?? adminRoute(call, who),
  };
}
