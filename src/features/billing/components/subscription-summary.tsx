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
import { formatMoney } from "../money";
import {
  noticesOf,
  renewalOf,
  stateOf,
  type MySubscription,
  type Notice,
  type RenewalLine,
} from "../subscription-rules";
import { StateBadge } from "./state-badge";
import { CancelButton, ResumeButton, UndoChangeButton } from "./subscription-actions";

/**
 * The plan tab of "My subscription": the notices that apply now, the plan with its price, state and dates, how the next
 * period is paid, a change of plan that waits for its day, and the actions. A person who may not change the billing
 * sees all of it and is told whom to ask. `now` comes from the server, so the page and the tests agree on the day.
 */
export function SubscriptionSummary({
  data,
  now,
  canManage,
  single,
}: {
  data: MySubscription;
  /** When the page was drawn (ISO). */
  now: string;
  canManage: boolean;
  /** A single-company app: the person is the owner, so "ask the owner" makes no sense. */
  single: boolean;
}) {
  const t = useTranslations("billing.subscription");
  const card = useTranslations("billing.card");
  const format = useFormatter();
  const locale = useLocale();
  const { plan, subscription } = data;
  const state = stateOf(subscription);
  const day = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "long" });
  const live = subscription !== null && state !== "canceled" && state !== "expired";

  const price =
    plan === null || plan.amount <= 0
      ? t("plan.noPrice")
      : `${formatMoney(plan.amount, plan.currency, locale)}${
          plan.interval === null ? "" : ` ${card(`every.${plan.interval}`, { count: 1 })}`
        }`;

  const renewalText = (line: RenewalLine): string => {
    switch (line.kind) {
      case "auto":
        return line.card === null
          ? t("renewal.auto", { date: day(line.on) })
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
        return [
          notice.byItself ? t("notice.pastDueAuto") : t("notice.pastDueManual"),
          notice.byItself && notice.nextRetryAt !== null
            ? t("notice.retry", { date: day(notice.nextRetryAt) })
            : null,
          notice.graceEndsAt === null ? null : t("notice.grace", { date: day(notice.graceEndsAt) }),
        ]
          .filter((part): part is string => part !== null)
          .join(" ");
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
            {/* TODO(2b.3): "Pay now" for a late or due payment and "Choose how to pay" at the end of a trial. */}
            {notice.kind === "ending" && canManage ? <ResumeButton /> : null}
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
