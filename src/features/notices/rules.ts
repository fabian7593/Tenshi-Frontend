/**
 * The rules of the notices of the whole app (specs/100-phase-2-saas.md, section 4.8). Pure: they read what the backend says
 * (`/me/subscription`, `/me/credits`, `/me/payments`) and its dates; the web never works a date out from its own rules. One
 * banner is shown at a time, by priority, and it can be dismissed for the session, except the payment that failed.
 */

/** The fields of the subscription that the notices read (a `SubscriptionView` has them all). */
export interface NoticeSubscription {
  status: string;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: string;
  trialEndsAt: string | null;
  graceEndsAt: string | null;
  /** Who makes the next charge: only with `customer` the person has something to pay. `null`: there is none. */
  nextCharge: { chargedBy: string } | null;
  /** When the saved card is tried again after it failed; `null`: never. */
  nextRetryAt: string | null;
  renewalNoticeAt: string | null;
  /** The platform gave the plan: there is nothing to pay, so no banner asks for it. */
  complimentary: boolean;
}

/** A payment of the person, as far as the notices need it. */
export interface NoticePayment {
  id: number;
  flow: string | null;
  status: string;
  failureReason: string | null;
  createdAt: string | null;
  /** The company it was paid for (`null`: a personal one). */
  organizationId: string | null;
}

export interface NoticeInput {
  now: Date;
  subscription: NoticeSubscription | null;
  /** `billing.renewal_notice_days` of the capabilities: how many days before the end the notice goes. */
  renewalNoticeDays: number;
  /** The wallet (module credits on): what is left, and whether it is little (the backend decides: 80 % used by default). */
  credits: { available: number; total: number; low: boolean } | null;
  /** The latest payments of the person, newest first. */
  payments: readonly NoticePayment[];
  /** The company the person is in: the payment of another one is told there, not here. */
  organizationId: string | null;
}

export const NOTICE_KINDS = [
  "pastDue",
  "payDue",
  "ending",
  "trialEnding",
  "noCredits",
  "lowCredits",
  "paymentRejected",
  "paymentApproved",
] as const;
export type NoticeKind = (typeof NOTICE_KINDS)[number];

export interface AppNotice {
  /** Stable: the same situation has the same id, so a dismissed notice stays dismissed for the session. */
  id: string;
  kind: NoticeKind;
  tone: "danger" | "warning" | "info" | "success";
  /** The failed payment cannot be dismissed: it stays until it is paid or the grace days end. */
  dismissible: boolean;
  /** The person has a period to pay by hand: the button opens the checkout. */
  toPay?: true;
  /** The date the text says (ISO): the end of the grace days, of the period or of the trial. */
  date: string | null;
  /** The credits that are left, for the notices of the credits. */
  left?: { available: number; total: number };
}

/** Days before the end of a free trial when its notice goes. */
export const TRIAL_NOTICE_DAYS = 3;
/** Days a decided manual payment is still news. */
export const DECISION_DAYS = 14;
/** The default of `billing.renewal_notice_days`. */
export const DEFAULT_RENEWAL_NOTICE_DAYS = 7;

const DAY = 86_400_000;
const time = (iso: string): number => new Date(iso).getTime();
const within = (iso: string, now: Date, days: number): boolean => {
  const left = time(iso) - now.getTime();
  return left >= 0 && left <= days * DAY;
};

/** A transfer an admin rejected fails with `rejected` or `rejected: <reason>`. */
const isRejection = (reason: string | null): boolean =>
  reason !== null && /^rejected(:|$)/.test(reason);

/**
 * The notices that apply now, the most important first. The banner shows the first one that was not dismissed. The order:
 * a payment that failed, a renewal that has to be paid by hand, a subscription that ends, a trial that ends, low credits and
 * a manual payment that was decided.
 */
export function appNoticesOf(input: NoticeInput): AppNotice[] {
  const { now, subscription, credits } = input;
  const notices: AppNotice[] = [];
  const byHand = subscription?.nextCharge?.chargedBy === "customer";
  if (
    subscription !== null &&
    !subscription.complimentary &&
    subscription.status !== "canceled" &&
    subscription.status !== "expired"
  ) {
    const cardGaveUp =
      subscription.nextCharge?.chargedBy === "saved_method" && subscription.nextRetryAt === null;
    // The coupon or the balance covers the next period: it renews by itself, so there is nothing to warn about
    const covered = subscription.nextCharge?.chargedBy === "none";
    if (subscription.status === "past_due" && !covered)
      notices.push({
        id: "pastDue",
        kind: "pastDue",
        tone: "danger",
        dismissible: false,
        ...(byHand || cardGaveUp ? { toPay: true as const } : {}),
        date: subscription.graceEndsAt,
      });
    if (
      subscription.status === "active" &&
      !subscription.cancelAtPeriodEnd &&
      byHand &&
      subscription.renewalNoticeAt !== null &&
      time(subscription.renewalNoticeAt) <= now.getTime() &&
      time(subscription.currentPeriodEnd) >= now.getTime()
    )
      notices.push({
        id: `payDue:${subscription.currentPeriodEnd}`,
        kind: "payDue",
        tone: "warning",
        dismissible: true,
        toPay: true,
        date: subscription.currentPeriodEnd,
      });
    if (
      subscription.cancelAtPeriodEnd &&
      within(subscription.currentPeriodEnd, now, input.renewalNoticeDays)
    )
      notices.push({
        id: `ending:${subscription.currentPeriodEnd}`,
        kind: "ending",
        tone: "warning",
        dismissible: true,
        date: subscription.currentPeriodEnd,
      });
    if (
      subscription.status === "trialing" &&
      subscription.trialEndsAt !== null &&
      !covered &&
      within(subscription.trialEndsAt, now, TRIAL_NOTICE_DAYS)
    )
      notices.push({
        id: `trialEnding:${subscription.trialEndsAt}`,
        kind: "trialEnding",
        tone: "info",
        dismissible: true,
        date: subscription.trialEndsAt,
      });
  }
  // Who never had credits is not told that they ran out: the page of the credits says how to start
  if (credits !== null && credits.low) {
    const kind = credits.available <= 0 ? "noCredits" : "lowCredits";
    notices.push({
      id: kind,
      kind,
      tone: kind === "noCredits" ? "danger" : "warning",
      dismissible: true,
      date: null,
      left: { available: credits.available, total: credits.total },
    });
  }
  const decided = input.payments.find(
    (payment) =>
      payment.organizationId === input.organizationId &&
      payment.flow === "manual" &&
      payment.createdAt !== null &&
      now.getTime() - time(payment.createdAt) <= DECISION_DAYS * DAY &&
      (payment.status === "succeeded" ||
        (payment.status === "failed" && isRejection(payment.failureReason))),
  );
  if (decided !== undefined) {
    const approved = decided.status === "succeeded";
    notices.push({
      id: `payment:${String(decided.id)}`,
      kind: approved ? "paymentApproved" : "paymentRejected",
      tone: approved ? "success" : "danger",
      dismissible: true,
      date: null,
    });
  }
  return notices;
}

/** The first notice that was not dismissed in this session; the failed payment is never dismissed. */
export function visibleNotice(
  notices: readonly AppNotice[],
  dismissed: ReadonlySet<string>,
): AppNotice | null {
  return notices.find((notice) => !notice.dismissible || !dismissed.has(notice.id)) ?? null;
}

/** The pages that already say it in full: the banner of that kind is not repeated there. */
export function hiddenOn(kind: NoticeKind, pathname: string): boolean {
  const on = (path: string) => pathname === path || pathname.startsWith(`${path}/`);
  if (kind === "lowCredits" || kind === "noCredits") return on("/credits");
  if (kind === "paymentApproved" || kind === "paymentRejected") return on("/billing/payments");
  return on("/billing");
}
