import type { createBillingExtrasMock } from "./billing-extras";
import type { createCompaniesMock } from "./companies";
import type { createPaymentsMock } from "./payments";
import type { createPlansMock, Plan, Price } from "./plans";
import type { Call, Reply } from "./platform";
import { overOf, peopleOf, type FitOver } from "./plan-fit";
import { addedSeatsCharge, seatsOf, totalOf } from "./seats";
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
  /** The seats bought with a price per person, or the ones given with a gift; `null` with any other price. */
  seats: number | null;
  status: "trialing" | "active" | "past_due" | "canceled" | "expired";
  start: number;
  end: number;
  cancelAtEnd: boolean;
  trialEndsAt: number | null;
  pastDueSince: number | null;
  nextRetryAt: number | null;
  graceEndsAt: number | null;
  auto: boolean;
  /** Tenshi charges the saved card (`saved_method`); without it a charge made by itself is the one of the provider. */
  saved?: boolean;
  card: { brand: string; last4: string } | null;
  scheduled: { priceId: number; seats: number | null; appliesAt: number } | null;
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
  | "pastDueSaved"
  | "pastDueManual"
  | "ending"
  | "endingSoon"
  | "trialSoon"
  | "scheduled"
  | "scheduledManual"
  | "gift"
  | "giftUntil"
  | "team"
  | "teamManual"
  | "teamScheduled"
  | "teamTrial"
  | "teamPrepaid";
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
  "pastDueSaved",
  "pastDueManual",
  "endingSoon",
  "trialSoon",
  "ending",
  "scheduled",
  "scheduledManual",
  "gift",
  "giftUntil",
  "team",
  "teamManual",
  "teamScheduled",
  "teamTrial",
  "teamPrepaid",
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
const monthOf = (price: Price, seats: number | null): number =>
  totalOf(price, seats) / (price.interval === "year" ? 12 : 1);
const money = (minor: number): string => `$${(minor / 100).toFixed(2)}`;
/** What a payment buys, as its receipt says it: `Team (monthly): 5 seats × $7.00`, or just the plan. */
const chargeText = (plan: Plan, price: Price, seats: number | null): string =>
  price.per_seat
    ? `${plan.name} (${price.interval === "year" ? "yearly" : "monthly"}): ${String(seats ?? 1)} seats × ${money(price.amount)}`
    : `${plan.name} plan`;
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
    /** The seats of the scenarios of a plan paid per person. */
    seats: 5,
    /** The provider had already ended it: after resuming, the customer pays each period. */
    resumeByHand: false,
  };
  let nextId = 1;
  /** The request being answered: what a customer reads (the name of a plan) comes in its language. */
  let asked: Pick<Call, "headers"> = {};

  const ownerOf = (who: SubscriptionsWho): string => who.organizationId ?? who.user.email;

  /** An active Pro subscription of a card that renews by itself, in the middle of its month. */
  const active = (owner: string): Sub => {
    const now = Date.now();
    return {
      id: nextId++,
      owner,
      planCode: "pro",
      priceId: 1,
      seats: null,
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

  const team = (now: number) => ({
    planCode: "team",
    priceId: 5,
    seats: state.seats,
    start: now - 15 * DAY,
    end: now + 15 * DAY,
  });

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
      case "pastDueSaved":
        return {
          ...base,
          status: "past_due",
          pastDueSince: now - 2 * DAY,
          nextRetryAt: now + 1 * DAY,
          graceEndsAt: now + 5 * DAY,
          saved: scenario === "pastDueSaved",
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
          scheduled: { priceId: 1, seats: null, appliesAt: base.end },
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
          scheduled: { priceId: 1, seats: null, appliesAt: now + 5 * DAY },
        };
      // The plan paid per person, in the middle of its month: $7 a month each, `seats` of them
      case "team":
        return { ...base, ...team(now) };
      case "teamManual":
        return { ...base, ...team(now), auto: false, card: null, end: now + 5 * DAY };
      case "teamScheduled": {
        const own = team(now);
        const scheduled = { priceId: 5, seats: Math.max(1, state.seats - 1), appliesAt: own.end };
        return { ...base, ...own, scheduled };
      }
      case "teamTrial":
        return {
          ...base,
          ...team(now),
          status: "trialing",
          trialEndsAt: now + 15 * DAY,
          auto: false,
          card: null,
        };
      // Paid by periods and not by itself: its seats are the ones of the purchase
      case "teamPrepaid":
        return { ...base, ...team(now), priceId: 7, auto: false, card: null };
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

  /** What a charge costs once the coupon and then the credit of the owner are taken off, as the backend works it out. */
  const chargeOf = (owner: string, amount: number, code: unknown) => {
    const { off: discount, code: coupon } = extras.discountFor(owner, amount, code);
    const credit = Math.min(pay.credit(), amount - discount);
    return { amount, discount, coupon, credit, total: amount - discount - credit };
  };

  /**
   * What the next period charges (`next_charge`): the price of the next period (the one of a downgrade that waits) minus
   * the coupon and the credit of the owner, and who pays it. `null` when there is none: the subscription ends, it is a
   * gift, or its price has no period.
   */
  /** A provider charges its own price in full; anything else that comes to 0 is charged by nobody. */
  const chargerOf = (sub: Sub, total: number): string => {
    if (sub.auto && sub.saved !== true) return "provider";
    if (total === 0) return "none";
    return sub.auto ? "saved_method" : "customer";
  };

  const nextChargeOf = (sub: Sub, code: unknown = null) => {
    if (!live(sub) || sub.cancelAtEnd || sub.gift) return null;
    const target =
      sub.scheduled === null ? priceOf(sub) : plans.lookup.price(sub.scheduled.priceId);
    if (target === undefined || target.price.amount <= 0 || target.price.interval === null)
      return null;
    const seats = sub.scheduled === null ? sub.seats : sub.scheduled.seats;
    const amount = totalOf(target.price, seats);
    const { coupon, discount, credit, total } = chargeOf(sub.owner, amount, code);
    return {
      target,
      coupon,
      value: {
        charged_by: chargerOf(sub, total),
        price_id: target.price.id,
        plan_code: target.plan.code,
        amount,
        discount,
        credit,
        total,
        total_display: (total / 100).toFixed(2),
        quantity: seats,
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
      quantity: sub.seats,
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
              plan_name: plans.lookup.nameIn(target.plan, asked),
              amount: totalOf(target.price, sub.scheduled.seats),
              quantity: sub.scheduled.seats,
              currency: target.price.currency,
              interval: target.price.interval,
              applies_at: iso(sub.scheduled.appliesAt),
            },
      payment_method: sub.auto ? sub.card : null,
      next_charge: nextChargeOf(sub)?.value ?? null,
    };
  };

  /** The seats a company has by its subscription: bought (`perSeat`), given with a gift, or `null`: the plan says. */
  const seatsHeld = (owner: string): { perSeat: boolean; quantity: number } | null => {
    const sub = get(owner);
    if (!live(sub) || sub.seats === null) return null;
    return {
      perSeat: sub.gift === undefined && priceOf(sub)?.price.per_seat === true,
      quantity: sub.seats,
    };
  };
  /** `seats` of `GET /me/subscription` and `/me/usage`: how many people fit and how many there are. */
  const seatUse = (organizationId: string | null) => {
    const company = organizationId === null ? undefined : companies.store.company(organizationId);
    if (organizationId === null || company === undefined) return null;
    const held = seatsHeld(organizationId);
    const limit = held === null ? company.seatLimit : held.quantity;
    const used = peopleOf(companies.store, organizationId).used;
    return {
      per_seat: held?.perSeat === true,
      quantity: held?.quantity ?? null,
      limit,
      used,
      available: limit === null ? null : Math.max(0, limit - used),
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
              name: plans.lookup.nameIn(plan, asked),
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
                      per_seat: paid.per_seat,
                      total: totalOf(paid, sub.seats),
                      total_display: (totalOf(paid, sub.seats) / 100).toFixed(2),
                      currency: paid.currency,
                      type: paid.type,
                      interval: paid.interval,
                      interval_count: paid.interval_count,
                    },
            },
      trial_available: !live(sub) && state.trialAvailable && !trialUsed.has(owner),
      complimentary: live(sub) && sub.gift !== undefined,
      seats: seatUse(who.organizationId),
      owner_credit:
        pay.credit() === 0
          ? []
          : [
              {
                currency: "USD",
                amount: pay.credit(),
                amount_display: (pay.credit() / 100).toFixed(2),
              },
            ],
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
    return ok({ plan: plan.code, metrics, seats: seatUse(who.organizationId) });
  };

  const companyOf = (sub: Sub): string | null =>
    companies.store.company(sub.owner) === undefined ? null : sub.owner;

  /** What a change to `priceId` would do, or the refusal. `quantity`: the seats, with a price per person. */
  const quoteOf = (sub: Sub, priceId: unknown, quantity: unknown) => {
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
    const seats = seatsOf(target.price, quantity);
    if (seats === undefined) return refuse(400, "invalid_request");
    const currentTotal = totalOf(current.price, sub.seats);
    const newTotal = totalOf(target.price, seats);
    const now = Date.now();
    const trial = sub.status === "trialing";
    const up = monthOf(target.price, seats) > monthOf(current.price, sub.seats);
    const left = Math.max(0, sub.end - now) / lengthOf(current.price);
    const credit = trial || !up ? 0 : Math.round(currentTotal * left);
    const chargeNow = trial || !up ? 0 : Math.max(0, newTotal - credit);
    const now_ = trial || up;
    const effective = now_ ? now : sub.end;
    return {
      target,
      seats,
      quote: {
        kind: up ? "upgrade" : "downgrade",
        applies: now_ ? "now" : "period_end",
        in_trial: trial,
        from_price_id: current.price.id,
        to_price_id: target.price.id,
        to_plan_code: target.plan.code,
        from_quantity: sub.seats,
        to_quantity: seats,
        added_seats_until: null,
        currency: "USD",
        current_amount: currentTotal,
        new_amount: newTotal,
        credit,
        charge_now: chargeNow,
        leftover_credit: 0,
        effective_at: iso(effective),
        new_period_start: iso(effective),
        new_period_end: iso(effective + lengthOf(target.price)),
        // 2.1p: what the company has over the limits of the new plan (empty: it fits)
        over: overOf(companies.store, companyOf(sub), target.plan, seats),
      },
    };
  };

  /**
   * What having `quantity` seats in TOTAL would do, or the refusal (backend 2.1r). More seats are there now and only the
   * days left are charged; fewer wait for the end of the period; in both the dates of the subscription stay.
   */
  const seatsQuoteOf = (sub: Sub, quantity: unknown) => {
    const current = priceOf(sub);
    if (current === undefined || !current.price.per_seat || current.price.type !== "recurring")
      return refuse(400, "invalid_request");
    const seats = seatsOf(current.price, quantity);
    const now_ = sub.seats ?? 1;
    if (typeof seats !== "number" || quantity === undefined || quantity === null || seats === now_)
      return refuse(400, "invalid_request");
    const trial = sub.status === "trialing";
    const up = seats > now_;
    const left = Math.max(0, sub.end - Date.now());
    const currentTotal = totalOf(current.price, now_);
    const newTotal = totalOf(current.price, seats);
    const applies = up || trial ? "now" : "period_end";
    return {
      current,
      seats,
      quote: {
        kind: up ? "upgrade" : "downgrade",
        applies,
        in_trial: trial,
        from_price_id: current.price.id,
        to_price_id: current.price.id,
        to_plan_code: current.plan.code,
        from_quantity: now_,
        to_quantity: seats,
        added_seats_until: up && !trial ? iso(sub.end) : null,
        currency: current.price.currency,
        current_amount: currentTotal,
        new_amount: newTotal,
        credit: 0,
        charge_now:
          up && !trial
            ? addedSeatsCharge({ currentTotal, newTotal, left, period: sub.end - sub.start })
            : 0,
        leftover_credit: 0,
        effective_at: iso(applies === "now" ? Date.now() : sub.end),
        new_period_start: iso(applies === "now" ? sub.start : sub.end),
        new_period_end: iso(applies === "now" ? sub.end : sub.end + lengthOf(current.price)),
        over: overOf(companies.store, companyOf(sub), current.plan, seats),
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

  /**
   * What a purchase is about, checked: the plan and its price, the seats, the free trial that is still there and what it
   * costs. The purchase and its quote read it here, so both accept and refuse the same.
   */
  const purchaseOf = (who: SubscriptionsWho, sub: Sub | null, body: Record<string, unknown>) => {
    const owner = ownerOf(who);
    const target = plans.lookup.price(body.price_id);
    if (target === undefined || target.plan.code !== body.plan_code)
      return refuse(400, "invalid_plan");
    // What is bought takes the place of the plan there was, but one paid for life is not sold again
    const mine = live(sub) && sub.gift === undefined ? priceOf(sub) : undefined;
    if (mine?.price.type === "lifetime" && mine.plan.code === target.plan.code)
      return refuse(409, "lifetime_plan");
    // Without `quantity`, the seats in use now
    const inUse = seatUse(who.organizationId)?.used ?? 1;
    const seats = seatsOf(
      target.price,
      body.quantity ?? (target.price.per_seat ? inUse : undefined),
    );
    if (seats === undefined) return refuse(400, "invalid_request");
    const over = overOf(companies.store, who.organizationId, target.plan, seats);
    if (over.length > 0) return overLimit(over);
    const refusedCoupon = extras.check(owner, body.coupon_code);
    if (refusedCoupon !== null) return refusedCoupon;
    const trialDays =
      state.trialAvailable && !trialUsed.has(owner) && !live(sub) ? target.price.trial_days : 0;
    const charge = chargeOf(owner, totalOf(target.price, seats), body.coupon_code);
    const renews = mine?.price.id === target.price.id;
    return { target, seats, trialDays, charge, renews };
  };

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
      return extras.route(call, ownerOf(who), (id, quantity) => {
        const found = plans.lookup.price(id)?.price;
        const seats = found === undefined ? undefined : seatsOf(found, quantity);
        // The coupon comes off the total, once: never off the price of each person
        return found === undefined || seats === undefined
          ? undefined
          : { amount: totalOf(found, seats), currency: found.currency };
      });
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
        body.data = {
          ...body.data,
          subscription: null,
          covered_by_agency: true,
          owner_credit: [],
          seats: seatUse(who.organizationId),
        };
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
      const result = quoteOf(sub, Number(query.get("price_id")), query.get("quantity"));
      return "quote" in result ? ok(result.quote) : result;
    }
    // 2.1v: the first purchase before it is made, with the checks, the sum and the dates of the purchase
    if (method === "GET" && path === "/me/subscription/quote") {
      if (denied !== null) return denied;
      const asked = purchaseOf(who, sub, {
        plan_code: query.get("plan_code"),
        price_id: Number(query.get("price_id")),
        quantity: query.get("quantity") ?? undefined,
        coupon_code: query.get("coupon_code"),
      });
      if ("status" in asked) return asked;
      const { target, seats, trialDays, charge, renews } = asked;
      const display = (minor: number) => (minor / 100).toFixed(2);
      const now = Date.now();
      const start = renews && live(sub) ? sub.end : now + trialDays * DAY;
      const total = trialDays > 0 ? 0 : charge.total;
      return ok({
        plan_code: target.plan.code,
        price_id: target.price.id,
        currency: target.price.currency,
        unit_amount: target.price.amount,
        unit_amount_display: display(target.price.amount),
        quantity: seats,
        subtotal: charge.amount,
        subtotal_display: display(charge.amount),
        discount: charge.discount,
        discount_display: display(charge.discount),
        coupon_code: charge.coupon,
        credit: charge.credit,
        credit_display: display(charge.credit),
        total,
        total_display: display(total),
        renews_current: renews,
        period_start: iso(start),
        period_end: target.price.type === "lifetime" ? null : iso(start + lengthOf(target.price)),
        trial:
          trialDays === 0
            ? null
            : {
                days: trialDays,
                first_charge_at: iso(start),
                first_charge: charge.total,
                first_charge_display: display(charge.total),
              },
      });
    }
    if (method === "GET" && path === "/me/subscription/seats/quote") {
      if (denied !== null) return denied;
      if (!live(sub)) return refuse(404, "not_found");
      if (sub.gift !== undefined) return refuse(409, "complimentary");
      const result = seatsQuoteOf(sub, query.get("quantity"));
      return "quote" in result ? ok(result.quote) : result;
    }
    // 2.1p: whether what the company has fits a plan (only the limits that count what exists)
    if (method === "GET" && path === "/me/subscription/fit") {
      if (denied !== null) return denied;
      const plan = plans.lookup.plan(query.get("plan_code"));
      if (plan === undefined || plan.status !== "active") return refuse(400, "invalid_plan");
      const quantity = query.get("quantity");
      const seats = quantity === null ? null : seatsOf({ per_seat: true }, quantity);
      if (seats === undefined) return refuse(400, "invalid_request");
      const over = overOf(companies.store, who.organizationId, plan, seats);
      return ok({ plan_code: plan.code, fits: over.length === 0, over });
    }
    if (method !== "POST") return null;
    if (denied !== null) return denied;
    if (path === "/me/subscription") {
      return once(call, owner, () => {
        const asked = purchaseOf(who, sub, body);
        if ("status" in asked) return asked;
        const { target, seats, charge } = asked;
        // A trial that was asked for and is not there (used already, or this price has none): nothing is charged
        if (body.trial === true && asked.trialDays === 0) return refuse(409, "trial_not_available");
        // As the real backend: a price whose free trial is still there starts it, asked or not
        const wantsTrial = asked.trialDays > 0;
        const now = Date.now();
        const trial = (): Sub => ({
          ...active(owner),
          planCode: target.plan.code,
          priceId: target.price.id,
          seats,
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
        const bought = (auto: boolean) => () => {
          const created: Sub = {
            ...active(owner),
            planCode: target.plan.code,
            priceId: target.price.id,
            seats,
            start: now,
            end: now + lengthOf(target.price),
            auto,
            card: auto ? active(owner).card : null,
          };
          subs.set(owner, created);
          return wire(created);
        };
        if (!wantsTrial && charge.total === 0)
          return pay.free({
            owner,
            coupon: charge.coupon,
            credit: charge.credit,
            apply: bought(false),
          });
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
        return pay.start({
          owner,
          amount: charge.total,
          currency: target.price.currency,
          purpose: "subscription",
          description: chargeText(target.plan, target.price, seats),
          seats,
          planCode: target.plan.code,
          discount: charge.discount,
          credit: charge.credit,
          coupon: charge.coupon,
          provider: body.provider,
          flow: body.flow,
          token: body.payment_method_token,
          key: call.idempotencyKey ?? "",
          apply: bought(auto),
        });
      });
    }
    if (path === "/me/subscription/renew") {
      return once(call, owner, () => {
        if (!live(sub)) return refuse(404, "not_found");
        if (sub.gift !== undefined) return refuse(409, "complimentary");
        const current = priceOf(sub);
        // What its provider renews by itself is not paid by hand: it would be charged twice
        if (current === undefined || (sub.auto && sub.saved !== true && !sub.cancelAtEnd))
          return refuse(400, "invalid_request");
        const refusedCoupon = extras.check(owner, body.coupon_code);
        if (refusedCoupon !== null) return refusedCoupon;
        // What the next period costs now (a downgrade that waits changes the price), with the coupon sent with this call
        const next = nextChargeOf({ ...sub, auto: false }, body.coupon_code ?? "");
        const price = next?.target.price ?? current.price;
        const amount = next === null ? totalOf(price, sub.seats) : next.value.total;
        const renewed = () => {
          sub.end = Math.max(sub.end, Date.now()) + lengthOf(current.price);
          sub.status = "active";
          sub.pastDueSince = null;
          sub.nextRetryAt = null;
          sub.graceEndsAt = null;
          // The plan and the price stay as they are until the day the downgrade applies; the change is paid for now
          if (sub.scheduled !== null) sub.nextPaid = true;
          return wire(sub);
        };
        if (next !== null && amount === 0)
          return pay.free({
            owner,
            coupon: next.coupon,
            credit: next.value.credit,
            apply: renewed,
          });
        if (typeof body.provider !== "string") return refuse(400, "invalid_request");
        return pay.start({
          owner,
          amount,
          currency: price.currency,
          purpose: "subscription_renewal",
          description: `${chargeText(next?.target.plan ?? current.plan, price, next?.value.quantity ?? sub.seats)}, next period`,
          seats: next?.value.quantity ?? null,
          planCode: (next?.target.plan ?? current.plan).code,
          discount: next?.value.discount ?? 0,
          credit: next?.value.credit ?? 0,
          coupon: next?.coupon ?? null,
          provider: body.provider,
          flow: body.flow,
          token: body.payment_method_token,
          key: call.idempotencyKey ?? "",
          apply: renewed,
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
        const result = quoteOf(sub, Number(body.price_id), body.quantity);
        if (!("quote" in result)) return result;
        const seats = result.seats;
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
            ...(seats === null
              ? {}
              : { seats, description: chargeText(target.plan, target.price, seats) }),
            provider: body.provider,
            flow: body.flow,
            token: body.payment_method_token,
            key: call.idempotencyKey ?? "",
            apply: () => {
              sub.planCode = target.plan.code;
              sub.priceId = target.price.id;
              sub.seats = seats;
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
          sub.seats = seats;
          sub.scheduled = null;
        } else sub.scheduled = { priceId: result.target.price.id, seats, appliesAt: sub.end };
        state.lastChange = { priceId: result.target.price.id, status };
        return ok({
          change: { status, effective_at: result.quote.effective_at },
          subscription: wire(sub),
        });
      });
    }
    if (path === "/me/subscription/seats") {
      return once(call, owner, () => {
        if (!live(sub)) return refuse(404, "not_found");
        if (sub.gift !== undefined) return refuse(409, "complimentary");
        if (!Number.isInteger(body.quantity)) return refuse(400, "invalid_request");
        const result = seatsQuoteOf(sub, body.quantity);
        if (!("quote" in result)) return result;
        const { quote, seats, current } = result;
        if (quote.over.length > 0) return overLimit(quote.over);
        const change = (status: string) => ({
          status,
          effective_at: quote.effective_at,
          from_quantity: quote.from_quantity,
          to_quantity: quote.to_quantity,
          charge: quote.charge_now,
          added_seats_until: quote.added_seats_until,
        });
        if (quote.charge_now > 0) {
          if (typeof body.provider !== "string" || !pay.offered())
            return refuse(402, "payment_required");
          const added = quote.to_quantity - quote.from_quantity;
          return pay.start({
            owner,
            amount: quote.charge_now,
            currency: quote.currency,
            purpose: "subscription_change",
            description: `${current.plan.name}: ${String(added)} added seats × ${money(current.price.amount)} (prorated)`,
            seats: added,
            planCode: current.plan.code,
            provider: body.provider,
            flow: body.flow,
            token: body.payment_method_token,
            key: call.idempotencyKey ?? "",
            apply: () => {
              sub.seats = seats;
              sub.scheduled = null;
              return wire(sub);
            },
          });
        }
        if (quote.applies === "now") {
          sub.seats = seats;
          sub.scheduled = null;
        } else sub.scheduled = { priceId: sub.priceId, seats, appliesAt: sub.end };
        return ok({
          change: change(quote.applies === "now" ? "applied" : "scheduled"),
          subscription: wire(sub),
          payment: null,
          next_action: { type: "none", url: null },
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
      if (state.resumeByHand) sub.auto = false;
      return ok({ ...wire(sub), resumed: true });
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
      // 2.1r: how many people fit in the gift, with any plan; without it, the limit the plan has
      const seats =
        body.quantity === undefined || body.quantity === null
          ? null
          : seatsOf({ per_seat: true }, body.quantity);
      if (seats === undefined) return wrong("quantity", "out_of_range");
      const gift: Sub = {
        ...active(owner),
        planCode: plan.code,
        priceId,
        seats,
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
      // 2.1r: the plan and the people of a subscription somebody pays are changed by who pays it, never from here
      if ((body.plan_code !== undefined || body.quantity !== undefined) && found.gift === undefined)
        return refuse(409, "paid_subscription");
      if (body.quantity !== undefined) {
        const seats = body.quantity === null ? null : seatsOf({ per_seat: true }, body.quantity);
        if (seats === undefined) return refuse(400, "invalid_request");
        found.seats = seats;
      }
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
        seats: 5,
        resumeByHand: false,
      });
    },
    /** The seats a company has by its subscription, for the routes that count its people. */
    seatsHeld,
    /**
     * `/__billing`: `sub` puts every owner in one of the states of the screens (or `owner` just one), `trialAvailable`
     * says whether the free trial is still there, and `usage` fills the usage bars (normal, warn at 85 %, full). `seats`
     * is how many the scenarios of the plan paid per person have (with `perSeat`, which puts that plan on sale).
     */
    control: (body: Record<string, unknown>) => {
      if (typeof body.seats === "number") state.seats = body.seats;
      const scenario = SCENARIOS.find((item) => item === body.sub);
      if (scenario !== undefined) {
        if (typeof body.owner === "string") subs.set(body.owner, build(body.owner, scenario));
        else {
          subs.clear();
          state.scenario = scenario;
        }
      }
      if (typeof body.resumeByHand === "boolean") state.resumeByHand = body.resumeByHand;
      if (typeof body.trialAvailable === "boolean") {
        state.trialAvailable = body.trialAvailable;
        if (body.trialAvailable) trialUsed.clear();
      }
      if (body.usage === "normal" || body.usage === "warn" || body.usage === "full")
        state.usage = body.usage;
      return { ...state };
    },
    /** The routes of the subscription of the person and of the platform; `null` when the call is not one of them. */
    route: (call: Call, who: SubscriptionsWho): Reply | null => {
      asked = call;
      return meRoute(call, who) ?? adminRoute(call, who);
    },
  };
}
