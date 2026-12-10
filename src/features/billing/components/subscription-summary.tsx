import { useFormatter, useLocale, useTranslations } from "next-intl";
import Link from "next/link";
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
import { checkoutHref } from "../checkout-rules";
import { formatMoney } from "../money";
import type { PlanOver } from "../plan-fit-rules";
import {
  giftOf,
  noticesOf,
  renewalOf,
  stateOf,
  type MySubscription,
  type Notice,
  type RenewalLine,
} from "../subscription-rules";
import { GiftCard } from "./gift-card";
import { StateBadge } from "./state-badge";
import { CancelButton, ResumeButton, UndoChangeButton } from "./subscription-actions";

/**
 * The plan tab of "My subscription": the notices that apply now, the plan with its price, state and dates, how the next
 * period is paid, a change of plan that waits for its day, and the actions. A person who may not change the billing
 * sees all of it and is told whom to ask. A plan the platform gave has its own, shorter card (`GiftCard`). `now` comes from the server, so the page and the tests agree on the day.
 */
export function SubscriptionSummary({
  data,
  now,
  canManage,
  single,
  payable,
  cancelReasons,
  pause = null,
}: {
  /** The backend has a way to pay that this web can use (payments module on): without it there is no "Pay" at all. */
  payable: boolean;
  /** A company: the default plan and what it would not fit, for the cancel dialog ("what will be paused"). */
  pause?: { planName: string; over: readonly PlanOver[] } | null;
  data: MySubscription;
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
  const format = useFormatter();
  const locale = useLocale();
  const { plan, subscription } = data;
  const gift = giftOf(subscription);
  if (gift !== null)
    return (
      <GiftCard
        planName={plan?.name ?? subscription?.planCode ?? ""}
        until={gift.until}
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
        }
      : plan === null
        ? null
        : { amount: plan.amount, currency: plan.currency, interval: plan.interval, count: 1 };
  const price =
    shown === null || shown.amount <= 0
      ? t("plan.noPrice")
      : `${formatMoney(shown.amount, shown.currency, locale)}${
          shown.interval === null
            ? ""
            : ` ${card(`every.${shown.interval}`, { count: shown.count })}`
        }`;

  const renewalText = (line: RenewalLine): string => {
    switch (line.kind) {
      case "auto":
        if (line.card === null) return t("renewal.auto", { date: day(line.on) });
        // A wallet (the PayPal account) has no card number: the brand alone, never a "null" at the end
        return line.card.last4 === null
          ? t("renewal.autoWallet", { date: day(line.on), brand: line.card.brand })
          : t("renewal.autoCard", {
              date: day(line.on),
              brand: line.card.brand,
              last4: line.card.last4,
            });
      case "manual":
        return line.noticeAt === null
          ? t("renewal.manual")
          : t("renewal.manualNotice", { date: day(line.noticeAt) });
      case "ends":
        return t("renewal.ends", { date: day(line.on) });
      case "trialEnds":
        return t("renewal.trialEnds", { date: day(line.on) });
    }
  };

  const noticeText = (notice: Notice): string => {
    switch (notice.kind) {
      case "pastDue":
        return joinSentences(
          [
            notice.byItself ? t("notice.pastDueAuto") : t("notice.pastDueManual"),
            notice.byItself && notice.nextRetryAt !== null
              ? t("notice.retry", { date: day(notice.nextRetryAt) })
              : null,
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
    }
  };

  const renewal = subscription === null ? null : renewalOf(subscription);
  // What the next period charges is the backend's own number (price, coupon and credit): the web never works it out
  const next = live && !subscription.cancelAtPeriodEnd ? subscription.nextCharge : null;
  const items: DescriptionItem[] = [
    { label: t("plan.title"), value: <span className="font-semibold">{plan?.name ?? ""}</span> },
    { label: t("plan.price"), value: price },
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
            value: day(
              subscription.status === "trialing" && subscription.trialEndsAt !== null
                ? subscription.trialEndsAt
                : subscription.currentPeriodEnd,
            ),
          },
        ]),
    ...(renewal === null
      ? []
      : [
          {
            label: t("plan.renewal"),
            value: <span data-testid="subscription-renewal">{renewalText(renewal)}</span>,
          },
        ]),
    ...(next === null
      ? []
      : [
          {
            label: t("plan.nextCharge"),
            value: (
              <span className="flex flex-col gap-0.5" data-testid="subscription-next-charge">
                <span className="font-semibold">
                  {formatMoney(next.total, next.currency, locale)}
                </span>
                {next.discount > 0 || next.credit > 0 ? (
                  <span className="text-[13px] text-muted">
                    {[
                      t("nextCharge.price", {
                        amount: formatMoney(next.amount, next.currency, locale),
                      }),
                      next.discount > 0
                        ? t("nextCharge.discount", {
                            amount: formatMoney(next.discount, next.currency, locale),
                          })
                        : null,
                      next.credit > 0
                        ? t("nextCharge.credit", {
                            amount: formatMoney(next.credit, next.currency, locale),
                          })
                        : null,
                    ]
                      .filter((part): part is string => part !== null)
                      .join(" · ")}
                  </span>
                ) : null}
              </span>
            ),
          },
        ]),
  ];

  const scheduled = subscription?.scheduledChange ?? null;
  const notices = noticesOf(subscription, new Date(now));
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
            <p className="m-0 min-w-0 flex-1">{noticeText(notice)}</p>
            {notice.kind === "ending" && canManage ? <ResumeButton /> : null}
            {/* Paying the next period: a late one that the provider does NOT renew (when it does, it tries again by
                itself and there is nothing to press: changing the card is for phase 2c), one that is due by hand, or
                the end of a trial with no card */}
            {canManage &&
            payable &&
            ((notice.kind === "pastDue" && !notice.byItself) ||
              notice.kind === "payDue" ||
              (notice.kind === "trialEnding" && !notice.saved)) ? (
              <Button asChild variant="primary" size="sm">
                <Link
                  href={checkoutHref({ kind: "renew", planCode: null, priceId: null })}
                  data-testid="pay-now"
                >
                  {notice.kind === "trialEnding" ? t("notice.chooseHow") : t("notice.payNow")}
                </Link>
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
          {scheduled === null ? null : (
            <div
              className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-surface-2 px-3.5 py-3 text-sm"
              data-testid="subscription-scheduled"
            >
              <span>
                {t("scheduled.text", { plan: scheduled.planName, date: day(scheduled.appliesAt) })}
              </span>
              {canManage ? <UndoChangeButton /> : null}
            </div>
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
