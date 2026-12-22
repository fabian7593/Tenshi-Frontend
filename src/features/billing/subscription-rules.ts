import type { Interval, PlanView, PriceView } from "./plan-rules";
import type { SeatUse } from "./seat-rules";

/**
 * The rules of the screen "My subscription" (specs/100-phase-2-saas.md, section 4.4). Pure: the page draws what these
 * functions say, so what a state means is written once and tested once. Dates are ISO texts; `now` is always given.
 */

export const SUBSCRIPTION_STATUSES = [
  "trialing",
  "active",
  "past_due",
  "canceled",
  "expired",
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/** The card that paid the subscription last, only what the provider told (never more). */
export interface PaymentMethodView {
  brand: string;
  /** `null` for a wallet (the PayPal account has no card number): show the brand alone, never "•••• null". */
  last4: string | null;
  /** 2.1x: the principal saved card has expired; the renewal will fail until another one is the principal. */
  expired?: boolean;
}

/** Who makes the next charge: the provider by itself, Tenshi with the card that is kept, or the customer by hand. */
export const CHARGED_BY = ["provider", "saved_method", "customer", "none"] as const;
export type ChargedBy = (typeof CHARGED_BY)[number];

/**
 * What the next period charges (`subscription.next_charge`): the price of the next period (the one of a downgrade that
 * waits, when there is one) minus the coupon and minus the balance of the owner. The web writes these numbers; it never
 * works them out. Its date is the end of the period. `null`: there is no next charge (it ends, it is for life, a gift).
 */
export interface NextChargeView {
  /** Only with `customer` does the person have something to pay: the others are charged by themselves. */
  chargedBy: ChargedBy;
  priceId: number;
  planCode: string;
  /** The list price of the next period (minor units). */
  amount: number;
  discount: number;
  credit: number;
  /** What is charged: never below 0. */
  total: number;
  /** The seats of the next period, only for a price per person (`amount` is already what all of them cost). */
  quantity: number | null;
  currency: string;
  interval: Interval | null;
  intervalCount: number;
}

/** A downgrade, or fewer seats, that waits for the end of the period (`scheduled_change` of the backend). */
export interface ScheduledChangeView {
  priceId: number;
  planCode: string;
  planName: string;
  /** What one period will cost then: of all the seats, when the price is per person. */
  amount: number;
  /** The seats it will have then, only for a price per person. */
  quantity: number | null;
  currency: string;
  interval: Interval | null;
  appliesAt: string;
}

export interface SubscriptionView {
  id: number;
  status: SubscriptionStatus;
  planCode: string;
  /** The seats it has now: the ones paid for, or the ones a gift gives; `null` when the plan is not per person. */
  quantity: number | null;
  currentPeriodStart: string;
  /** The last day paid (for a prepaid price, the end of the periods paid). */
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
  trialEndsAt: string | null;
  pastDueSince: string | null;
  nextRetryAt: string | null;
  graceEndsAt: string | null;
  hasSavedPaymentMethod: boolean;
  /** The provider or Tenshi charges each period; `false`: the customer pays by hand. */
  renewsAutomatically: boolean;
  /** When the notice "pay now" goes (or went) to whoever pays by hand; `null` when none applies. */
  renewalNoticeAt: string | null;
  /** The platform gave this plan: nothing is ever charged, and buying a plan takes its place. */
  complimentary: boolean;
  /** When it ends by itself. For a gift, its real end (`currentPeriodEnd` is only its free period); `null`: no end. */
  endsAt: string | null;
  scheduledChange: ScheduledChangeView | null;
  paymentMethod: PaymentMethodView | null;
  /**
   * The price the subscription is on: what one more period costs (what the renewal charges). It can be the yearly price
   * while `plan` shows the first price the plan sells. `null`: unknown (a plan with no price, a price that is gone, or an
   * answer of an action, which does not carry it).
   */
  price: SubscriptionPriceView | null;
  /** What the next period charges (see `NextChargeView`); `null` when there is none or the answer does not carry it. */
  nextCharge: NextChargeView | null;
}

export interface SubscriptionPriceView {
  priceId: number;
  /** Minor units of one more period, before a coupon; of ONE person when the price is per seat. */
  amount: number;
  /** The price is paid for each person. */
  perSeat: boolean;
  /** It renews each period. Only then the seats change in the middle: a prepaid one is bought again when it ends. */
  recurring: boolean;
  /** What one more period costs, all the seats counted (the backend multiplies it); the same as `amount` otherwise. */
  total: number;
  currency: string;
  /** `null` for a lifetime price. */
  interval: Interval | null;
  intervalCount: number;
}

/** The plan the account is on and the price it pays (`plan` of `GET /me/subscription`). */
export interface CurrentPlanView {
  code: string;
  name: string;
  /** Minor units of the price now paid; 0 for a plan with no price. */
  amount: number;
  currency: string;
  interval: Interval | null;
  isDefault: boolean;
}

/** Money of the owner that the next payment of a plan spends by itself (the time of a plan it did not use). */
export interface OwnerCredit {
  currency: string;
  /** Minor units. */
  amount: number;
}

export interface MySubscription {
  plan: CurrentPlanView | null;
  /** `null`: the account is on the default plan. */
  subscription: SubscriptionView | null;
  /** The owner never had a free trial and has no current subscription. */
  trialAvailable: boolean;
  /** The balance of the owner in each currency, also without a subscription; empty: it has none. */
  ownerCredit: readonly OwnerCredit[];
  /** The agency's subscription covers this space: no plan to buy, no payment, and the pay buttons are not drawn. */
  covered: boolean;
  /** With `covered`: the name of the agency that pays (what its people read, "Covered by ..."); `null` if it did not say. */
  coveredBy?: string | null;
  /** How many people there are and how many fit; `null` for one person (single mode) or with the seats off. */
  seats: SeatUse | null;
}

/** The state shown as a badge. A subscription set to end says so before anything else. */
export type StateKey =
  "free" | "trialing" | "active" | "pastDue" | "ending" | "canceled" | "expired";

export function stateOf(subscription: SubscriptionView | null): StateKey {
  if (subscription === null) return "free";
  if (subscription.status === "expired") return "expired";
  if (subscription.status === "canceled") return "canceled";
  if (subscription.cancelAtPeriodEnd) return "ending";
  if (subscription.status === "past_due") return "pastDue";
  return subscription.status === "trialing" ? "trialing" : "active";
}

const time = (iso: string): number => new Date(iso).getTime();

const isOver = (subscription: Pick<SubscriptionView, "status">): boolean =>
  subscription.status === "canceled" || subscription.status === "expired";

/** A complimentary plan that runs now: nothing to pay, renew, cancel or resume; `until: null` means it has no end. */
export function giftOf(
  subscription: Pick<SubscriptionView, "status" | "complimentary" | "endsAt"> | null,
): { until: string | null } | null {
  if (subscription === null || !subscription.complimentary || isOver(subscription)) return null;
  return { until: subscription.endsAt };
}

/** The period started less than two minutes ago:the person is probably looking at the payment that started it. */
export function startedJustNow(subscription: SubscriptionView, now: number = Date.now()): boolean {
  return now - new Date(subscription.currentPeriodStart).getTime() < 120_000;
}

/** When a subscription that was canceled ends; `null`: it was not canceled, or it is over, or the platform gave the plan. */
export const endOf = (subscription: SubscriptionView | null): string | null =>
  subscription === null ||
  isOver(subscription) ||
  subscription.complimentary ||
  !subscription.cancelAtPeriodEnd
    ? null
    : subscription.currentPeriodEnd;

/**
 * Only a price that renews is changed for another one that renews. Any other way (prepaid, for life) is bought, and what is
 * bought takes the place of the plan there was.
 */
export const isBoughtAnew = (
  paid: Pick<SubscriptionPriceView, "recurring"> | null,
  price: Pick<PriceView, "type">,
): boolean => price.type !== "recurring" || paid?.recurring === false;

/** It was paid once and it has no end: nothing of that plan is left to buy. */
export const isForLife = (
  paid: Pick<SubscriptionPriceView, "recurring" | "interval"> | null,
): boolean => paid !== null && !paid.recurring && paid.interval === null;

/**
 * The day until which the plan is paid; `null`: it has no end. A plan paid once has months inside for the backend, so the
 * end of its period says nothing: `endsAt` is the end of a prepaid plan, and one for life has none.
 */
export const paidUntilOf = (
  subscription: Pick<SubscriptionView, "endsAt" | "price" | "currentPeriodEnd">,
): string | null =>
  subscription.endsAt ?? (isForLife(subscription.price) ? null : subscription.currentPeriodEnd);

/** There is a next period and the person pays it: only then a button to pay is drawn. */
export const paysByHand = (subscription: Pick<SubscriptionView, "nextCharge">): boolean =>
  subscription.nextCharge?.chargedBy === "customer";

/**
 * The person may pay the next period here: they always pay it by hand, or the saved card failed and it is late. The backend
 * then counts the period as paid and does not try the card again. Never what a provider renews by itself: it refuses the
 * payment, and it would charge the same period too.
 */
export const mayPayNow = (subscription: Pick<SubscriptionView, "nextCharge" | "status">): boolean =>
  paysByHand(subscription) ||
  (subscription.status === "past_due" && subscription.nextCharge?.chargedBy === "saved_method");

/** The coupon or the balance covers the next period: it renews by itself and nothing is asked of anybody. */
const isCovered = (subscription: Pick<SubscriptionView, "nextCharge">): boolean =>
  subscription.nextCharge?.chargedBy === "none";

/** The next period is charged with nobody doing anything. Without a next charge, what the subscription says of itself. */
const chargedByItself = (subscription: SubscriptionView): boolean =>
  subscription.nextCharge === null ? subscription.renewsAutomatically : !paysByHand(subscription);

/**
 * The sentence of the next charge. By itself: `auto` (it comes), `onItsWay` (its day passed and its provider has not told
 * yet), `retry` (it failed and is tried again), `autoNothing` (the coupon or the balance covers it all). By hand: `you`, or
 * `youLate` when its day passed.
 */
export type NextPaymentWords = "auto" | "autoNothing" | "onItsWay" | "retry" | "you" | "youLate";

export interface NextPayment {
  words: NextPaymentWords;
  on: string;
  charge: NextChargeView;
  /** The card or the wallet that is charged by itself, when the provider told it. */
  card: PaymentMethodView | null;
  /** When the notice to pay goes, while it has not gone (only by hand). */
  noticeAt: string | null;
}

/** The next charge in words the page can show; `null`: there is none. */
export function nextPaymentOf(
  subscription: SubscriptionView | null,
  now: Date,
): NextPayment | null {
  if (subscription?.nextCharge == null) return null;
  if (isOver(subscription) || subscription.cancelAtPeriodEnd) return null;
  const charge = subscription.nextCharge;
  const on = subscription.currentPeriodEnd;
  const byHand = paysByHand(subscription);
  const past = time(on) < now.getTime();
  let words: NextPaymentWords;
  if (isCovered(subscription)) words = "autoNothing";
  else if (subscription.status === "past_due") words = byHand ? "youLate" : "retry";
  else if (byHand) words = past ? "youLate" : "you";
  else words = past ? "onItsWay" : "auto";
  const notice = byHand && !past ? subscription.renewalNoticeAt : null;
  return {
    words,
    on,
    charge,
    card: byHand || isCovered(subscription) ? null : subscription.paymentMethod,
    noticeAt: notice !== null && time(notice) > now.getTime() ? notice : null,
  };
}

/** A notice written inside the page (the notices of the whole app belong to phase 2d). */
export type Notice =
  | {
      kind: "pastDue";
      /** Who had to charge it: its provider (it tries again), Tenshi with the saved card, or the person, by hand. */
      by: Exclude<ChargedBy, "none">;
      nextRetryAt: string | null;
      graceEndsAt: string | null;
    }
  | { kind: "ending"; on: string }
  /** The trial ends: with a payment method kept it is charged; without one the person chooses how to pay. */
  | { kind: "trialEnding"; on: string; card: PaymentMethodView | null; saved: boolean }
  | { kind: "payDue"; on: string }
  /** It goes on because the person took back the cancel, and nobody charges it any more: they may pay it already. */
  | { kind: "resumed"; on: string };

/**
 * The notices that apply now, the most urgent first. A change of state needs no change in the page, only a new read.
 * `resumed`: the person took back the cancel a moment ago.
 */
export function noticesOf(
  subscription: SubscriptionView | null,
  now: Date,
  resumed = false,
): Notice[] {
  // A gift asks for nothing: its own card says until when it lasts
  if (subscription === null || isOver(subscription) || subscription.complimentary) return [];
  const notices: Notice[] = [];
  const by =
    subscription.nextCharge?.chargedBy ??
    (subscription.renewsAutomatically ? "provider" : "customer");
  // What is covered (`none`) renews by itself: neither a late charge nor the end of a trial asks for anything
  if (subscription.status === "past_due" && by !== "none") {
    notices.push({
      kind: "pastDue",
      by,
      nextRetryAt: subscription.nextRetryAt,
      graceEndsAt: subscription.graceEndsAt,
    });
  }
  if (subscription.cancelAtPeriodEnd) {
    notices.push({ kind: "ending", on: subscription.currentPeriodEnd });
    return notices;
  }
  if (subscription.status === "trialing" && subscription.trialEndsAt !== null && by !== "none") {
    notices.push({
      kind: "trialEnding",
      on: subscription.trialEndsAt,
      card: subscription.paymentMethod,
      saved: chargedByItself(subscription),
    });
  }
  if (subscription.status === "active" && paysByHand(subscription)) {
    const { renewalNoticeAt, currentPeriodEnd: on } = subscription;
    if (renewalNoticeAt !== null && time(renewalNoticeAt) <= now.getTime())
      notices.push({ kind: "payDue", on });
    else if (resumed) notices.push({ kind: "resumed", on });
  }
  return notices;
}

/**
 * The price of the plan card that is the one the account pays now: the price of the subscription when the answer carries
 * it (`paid`), else the same plan with the same amount and interval.
 */
export function isCurrentPrice(
  plan: Pick<PlanView, "code">,
  price: PriceView | null,
  current: CurrentPlanView | null,
  paid: Pick<SubscriptionPriceView, "priceId"> | null = null,
): boolean {
  if (current === null || plan.code !== current.code) return false;
  if (price === null) return current.amount === 0;
  if (paid !== null) return price.id === paid.priceId;
  return price.amount === current.amount && price.interval === current.interval;
}

/** The first thing a card offers a person, from what they have now. */
export type CardOffer =
  | { kind: "current" }
  /** The free trial with no payment method (the default): one click starts it. */
  | { kind: "startTrial"; days: number }
  /** The free trial that asks for the card at the start: the checkout saves it, and nothing is charged today. */
  | { kind: "trialWithCard"; days: number }
  /** A price that is paid now: the checkout. `trialUsed`: it has a trial but this owner already had it. */
  | { kind: "buy"; trialUsed: boolean }
  | { kind: "change" }
  /** The default plan while a subscription runs: going back to it is a cancel at the end of the period (`on`). */
  | { kind: "backToDefault"; on: string }
  /** The subscription already ends: the account goes back to the default plan on `on`. */
  | { kind: "returning"; on: string }
  /** A free price, or one the screen does not change to. */
  | { kind: "none" };

/** Whether pressing the button of the card starts a free trial. */
export const givesTrial = (offer: CardOffer): boolean =>
  offer.kind === "startTrial" || offer.kind === "trialWithCard";

/** Whether the customer can still start a free trial: they never had one and nothing is running. */
export const canStartTrial = (
  mine: Pick<MySubscription, "trialAvailable" | "subscription">,
): boolean => mine.trialAvailable && (mine.subscription === null || isOver(mine.subscription));

/**
 * What the button of a card does. Without a subscription (or after one ended) a price with a free trial starts it (once;
 * with the card at the start it goes through the checkout); any other first choice is bought in the checkout. With a
 * subscription, another recurring price is a change, and one that does not renew is bought (`isBoughtAnew`). A gift of the
 * platform is not a subscription that changes: any price is bought, and the purchase takes its place (the same plan too,
 * when the gift has an end). A plan paid for life is the current one whatever the price of the card.
 */
export function offerFor(input: {
  plan: PlanView;
  price: PriceView | null;
  current: CurrentPlanView | null;
  subscription: SubscriptionView | null;
  trialAvailable: boolean;
  trialMode: "start" | "end";
}): CardOffer {
  const { plan, price, current, subscription, trialAvailable, trialMode } = input;
  const gift = giftOf(subscription);
  if (gift !== null) {
    const sold = price !== null && price.amount > 0;
    if (plan.code === current?.code && (gift.until === null || !sold)) return { kind: "current" };
    return sold ? { kind: "buy", trialUsed: false } : { kind: "none" };
  }
  const paid = subscription?.price ?? null;
  if (isCurrentPrice(plan, price, current, paid) && (subscription !== null || plan.isDefault))
    return { kind: "current" };
  const over = subscription === null || isOver(subscription);
  if (!over && plan.code === current?.code && isForLife(paid)) return { kind: "current" };
  // The free default plan is never "bought": while a subscription runs, its card is the way back (a cancel)
  if (plan.isDefault && !over && (price === null || price.amount <= 0)) {
    const on = subscription.currentPeriodEnd;
    return subscription.cancelAtPeriodEnd
      ? { kind: "returning", on }
      : { kind: "backToDefault", on };
  }
  if (price === null || price.amount <= 0) return { kind: "none" };
  if (over) {
    if (price.trialDays > 0 && trialAvailable)
      return trialMode === "end"
        ? { kind: "startTrial", days: price.trialDays }
        : { kind: "trialWithCard", days: price.trialDays };
    return { kind: "buy", trialUsed: price.trialDays > 0 && !trialAvailable };
  }
  return isBoughtAnew(paid, price) ? { kind: "buy", trialUsed: false } : { kind: "change" };
}
