import { useFormatter, useLocale, useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DescriptionList,
  InlineAlert,
  type DescriptionItem,
} from "@/components/ui";
import { joinSentences } from "@/lib/i18n/format";
import { CheckoutLink } from "./checkout-link";
import { formatMoney, withPeriod } from "../money";
import type { PlanOver } from "../plan-fit-rules";
import {
  endOf,
  giftOf,
  nextPaymentOf,
  mayPayNow,
  noticesOf,
  paidUntilOf,
  stateOf,
  type MySubscription,
  type Notice,
} from "../subscription-rules";
import { GiftCard } from "./gift-card";
import { NextCharge } from "./next-charge";
import { OwnerBalance } from "./owner-balance";
import { ScheduledChange } from "./scheduled-change";
import { SeatsLine } from "./seats-line";
import { StateBadge } from "./state-badge";
import { CancelButton, ResumeButton } from "./subscription-actions";

/** What a late payment says first, by who had to charge it. */
const LATE_WORDS = {
  provider: "pastDueAuto",
  saved_method: "pastDueSaved",
  customer: "pastDueManual",
} as const;

/**
 * The plan tab of "My subscription": the notices that apply now, the plan with its price, state and dates, how the next
 * period is paid, a change of plan that waits for its day, and the actions. A person who may not change the billing
 * sees all of it and is told whom to ask. A plan the platform gave has its own, shorter card (`GiftCard`). `now` comes
 * from the server, so the page and the tests agree on the day.
 */
export function SubscriptionSummary({
  data,
  now,
  canManage,
  single,
  payable,
  cancelReasons,
  pause = null,
  resumed = false,
}: {
  /** The backend has a way to pay that this web can use (payments module on): without it there is no "Pay" at all. */
  payable: boolean;
  /** A company: the default plan and what it would not fit, for the cancel dialog ("what will be paused"). */
  pause?: { planName: string; over: readonly PlanOver[] } | null;
  data: MySubscription;
  /** The cancel was taken back a moment ago (it may be the person who pays from now on). */
  resumed?: boolean;
  /** When the page was drawn (ISO). */
  now: string;
  canManage: boolean;
  /** A single-company app: the person is the owner, so "ask the owner" makes no sense. */
  single: boolean;
  /** The reasons of the cancel form: the list of the backend (`billing.cancel_reasons`). */
  cancelReasons: readonly string[];
}) {
  const t = useTranslations("billing.subscription");
  const card = useTranslations("billing.card");
  const seatText = useTranslations("billing.seats");
  const format = useFormatter();
  const locale = useLocale();
  const { plan, subscription } = data;
  const gift = giftOf(subscription);
  if (gift !== null)
    return (
      <GiftCard
        planName={plan?.name ?? subscription?.planCode ?? ""}
        seats={subscription?.quantity ?? null}
        until={gift.until}
        balance={<OwnerBalance data={data} />}
        canManage={canManage}
        payable={payable}
        single={single}
      />
    );
  const state = stateOf(subscription);
  const day = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "long" });
  const live = subscription !== null && state !== "canceled" && state !== "expired";

  // What is paid is the price of the subscription (it can be the yearly one); the plan only shows its first price
  const paid = live && subscription.price !== null ? subscription.price : null;
  const shown =
    paid !== null
      ? {
          amount: paid.amount,
          currency: paid.currency,
          interval: paid.interval,
          count: paid.intervalCount,
          // "$7 per person per month": what one costs; the seats and the next charge have their own lines
          words: paid.perSeat ? ("perSeat" as const) : ("every" as const),
        }
      : plan === null
        ? null
        : {
            amount: plan.amount,
            currency: plan.currency,
            interval: plan.interval,
            count: 1,
            words: "every" as const,
          };
  const price =
    shown === null || shown.amount <= 0
      ? t("plan.noPrice")
      : withPeriod(
          formatMoney(shown.amount, shown.currency, locale),
          shown.interval === null
            ? ""
            : card(`${shown.words}.${shown.interval}`, { count: shown.count }),
        );

  const noticeText = (notice: Notice): string => {
    switch (notice.kind) {
      case "pastDue":
        return joinSentences(
          [
            t(`notice.${LATE_WORDS[notice.by]}`),
            notice.by === "customer" || notice.nextRetryAt === null
              ? null
              : t(notice.by === "saved_method" ? "notice.retrySaved" : "notice.retry", {
                  date: day(notice.nextRetryAt),
                }),
            notice.graceEndsAt === null
              ? null
              : t("notice.grace", { date: day(notice.graceEndsAt) }),
          ].filter((part) => part !== null),
          locale,
        );
      case "ending":
        return t("notice.ending", { date: day(notice.on) });
      case "trialEnding":
        return notice.saved
          ? t("notice.trialSaved", { date: day(notice.on) })
          : t("notice.trialNoCard", { date: day(notice.on) });
      case "payDue":
        return t("notice.payDue", { date: day(notice.on) });
      case "resumed":
        return t("notice.resumed", { date: day(notice.on) });
    }
  };

  const endsOn = endOf(subscription);
  const until =
    subscription === null
      ? null
      : subscription.status === "trialing" && subscription.trialEndsAt !== null
        ? subscription.trialEndsAt
        : paidUntilOf(subscription);
  const next = nextPaymentOf(subscription, new Date(now));
  const items: DescriptionItem[] = [
    { label: t("plan.title"), value: <span className="font-semibold">{plan?.name ?? ""}</span> },
    { label: t("plan.price"), value: price },
    ...(paid?.perSeat === true && data.seats !== null
      ? [
          {
            label: seatText("label"),
            value: (
              <SeatsLine use={data.seats} price={paid} canManage={canManage} payable={payable} />
            ),
          },
        ]
      : []),
    {
      label: t("plan.status"),
      value: <StateBadge state={state} />,
    },
    ...(subscription === null
      ? []
      : [
          {
            label:
              subscription.status === "trialing" && subscription.trialEndsAt !== null
                ? t("plan.trialUntil")
                : t("plan.paidUntil"),
            value: until === null ? t("plan.noEnd") : day(until),
          },
        ]),
    ...(endsOn === null
      ? []
      : [
          {
            label: t("plan.renewal"),
            value: (
              <span data-testid="subscription-renewal">{t("ends", { date: day(endsOn) })}</span>
            ),
          },
        ]),
    ...(next === null
      ? []
      : [
          {
            label: t("plan.nextCharge"),
            value: <NextCharge payment={next} />,
          },
        ]),
  ];

  const scheduled = subscription?.scheduledChange ?? null;
  const notices = noticesOf(subscription, new Date(now), resumed);
  const toPay = subscription !== null && mayPayNow(subscription);
  const canCancel = live && !subscription.cancelAtPeriodEnd;

  return (
    <div className="flex flex-col gap-5">
      {notices.map((notice) => (
        <InlineAlert
          key={notice.kind}
          tone={
            notice.kind === "pastDue" ? "danger" : notice.kind === "ending" ? "warning" : "info"
          }
        >
          <div
            className="flex flex-wrap items-center justify-between gap-3"
            data-testid="subscription-notice"
            data-notice={notice.kind}
          >
            <p className="m-0 min-w-0 grow basis-60">{noticeText(notice)}</p>
            {notice.kind === "ending" && canManage ? <ResumeButton /> : null}
            {/* Only what may be paid here has a button: what a provider charges is tried again by itself */}
            {canManage && payable && toPay && notice.kind !== "ending" ? (
              <Button asChild variant="primary" size="sm">
                <CheckoutLink
                  request={{ kind: "renew", planCode: null, priceId: null }}
                  data-testid="pay-now"
                >
                  {notice.kind === "trialEnding" ? t("notice.chooseHow") : t("notice.payNow")}
                </CheckoutLink>
              </Button>
            ) : null}
          </div>
        </InlineAlert>
      ))}
      <Card>
        <CardHeader>
          <CardTitle>{t("plan.title")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {plan === null || subscription === null ? (
            <div className="flex flex-col gap-1" data-testid="subscription-free">
              <p className="m-0 font-semibold">{plan?.name ?? t("plan.free")}</p>
              <p className="m-0 text-sm text-muted">{t("plan.freeBody")}</p>
            </div>
          ) : (
            <DescriptionList items={items} />
          )}
          <OwnerBalance data={data} />
          {scheduled === null ? null : (
            <ScheduledChange
              change={scheduled}
              // Fewer seats of the same price: the words speak of seats, not of another plan
              seatsOnly={scheduled.quantity !== null && scheduled.priceId === paid?.priceId}
              samePlan={scheduled.planCode === subscription?.planCode}
              canManage={canManage}
            />
          )}
          {canManage ? (
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="primary">
                <Link href="/billing/plans">
                  {subscription === null ? t("plan.choose") : t("plan.change")}
                </Link>
              </Button>
              {canCancel ? (
                <CancelButton
                  endsOn={subscription.trialEndsAt ?? subscription.currentPeriodEnd}
                  trial={subscription.status === "trialing"}
                  reasons={cancelReasons}
                  pause={pause}
                />
              ) : null}
            </div>
          ) : (
            <p className="m-0 text-sm text-muted" data-testid="subscription-read-only">
              {single ? t("readOnlySingle") : t("readOnly")}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
