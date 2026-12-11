import { useFormatter, useLocale, useTranslations } from "next-intl";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DescriptionList,
  type DescriptionItem,
} from "@/components/ui";
import type { OrderView } from "../checkout-rules";
import { formatMoney, lowered } from "../money";

/**
 * The summary of the order: what is bought and what is charged TODAY. Every amount is the backend's (a quote, the next
 * charge): nothing here is worked out, only written. When something comes off the price, each thing has its line. A free
 * trial says plainly that today nothing is charged and when the first charge comes, and how much it is.
 */
export function CheckoutOrder({
  order,
  savesCard = true,
  endsGift = false,
}: {
  order: OrderView;
  /** Only a free trial: the card is asked now and charged by itself when the trial ends. */
  savesCard?: boolean;
  /** The account has a plan the platform gave: paying puts this one in its place. */
  endsGift?: boolean;
}) {
  const t = useTranslations("billing.checkout.order");
  const card = useTranslations("billing.card");
  const gift = useTranslations("billing.gift");
  const seats = useTranslations("billing.seats");
  const format = useFormatter();
  const locale = useLocale();
  const money = (minor: number) => formatMoney(minor, order.currency, locale);
  const day = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "long" });
  const trial = order.trial ?? null;
  const period = order.period ?? null;
  const every =
    order.interval === null
      ? null
      : card(`every.${order.interval}`, { count: order.intervalCount });

  const items: DescriptionItem[] = [
    {
      label: order.kind === "pack" ? t("pack") : t("plan"),
      value: <span className="font-semibold">{order.planName}</span>,
    },
    ...(order.seats == null
      ? []
      : [
          {
            label: seats("label"),
            value: (
              <span data-testid="checkout-seats">
                {order.seats.each === null
                  ? seats("count", { seats: order.seats.count })
                  : seats("each", { seats: order.seats.count, price: money(order.seats.each) })}
              </span>
            ),
          },
        ]),
    ...(every === null ? [] : [{ label: t("interval"), value: every }]),
  ];
  if (order.kind === "pack" && order.credits !== undefined)
    items.push({ label: t("credits"), value: format.number(order.credits) });
  if (order.kind === "seats" && order.quote !== null) {
    const { quote } = order;
    const added = (quote.toQuantity ?? 0) - (quote.fromQuantity ?? 0);
    const until = day(quote.addedSeatsUntil ?? quote.newPeriodEnd);
    items.push(
      { label: t("seatsAdded"), value: t("seatsAddedUntil", { seats: added, date: until }) },
      {
        label: t("seatsAfter", { date: until }),
        value: `${money(quote.newAmount)} ${every ?? ""}`.trim(),
      },
    );
  } else if (order.quote !== null) {
    items.push({ label: t("price"), value: money(order.amount) });
    if (order.quote.credit > 0)
      items.push({ label: t("credit"), value: lowered(money(order.quote.credit)) });
    items.push({
      label: t("newPeriod"),
      value: t("newPeriodRange", {
        start: day(order.quote.newPeriodStart),
        end: day(order.quote.newPeriodEnd),
      }),
    });
  }
  if (period !== null)
    items.push({
      label: t("period"),
      value:
        period.end === null
          ? t("forLife")
          : t("newPeriodRange", { start: day(period.start), end: day(period.end) }),
    });
  const { discount = 0, credit = 0, coupon = null } = order.taken ?? {};
  if (discount > 0 || credit > 0) {
    items.push({ label: t("listPrice"), value: money(order.amount) });
    if (discount > 0)
      items.push({
        label: coupon === null ? t("discount") : t("coupon", { code: coupon }),
        value: <span data-testid="checkout-discount">{lowered(money(discount))}</span>,
      });
    if (credit > 0)
      items.push({
        label: t("balance"),
        value: <span data-testid="checkout-credit">{lowered(money(credit))}</span>,
      });
  }
  if (trial !== null)
    items.push({
      label: t(savesCard ? "afterTrial" : "afterTrialFree", { date: day(trial.chargeOn) }),
      value: <span data-testid="checkout-first-charge">{money(trial.charge)}</span>,
    });

  return (
    <Card data-testid="checkout-order">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <DescriptionList items={items} />
        {order.dueNow === null ? null : (
          <p
            className="m-0 flex flex-wrap items-baseline justify-between gap-2 border-t border-border pt-4 text-lg font-bold"
            data-testid="checkout-total"
          >
            <span>{order.kind === "trial" ? t("dueToday") : t("total")}</span>
            <span>{money(order.dueNow)}</span>
          </p>
        )}
        {order.kind === "seats" ? (
          <p className="m-0 text-sm text-muted" data-testid="checkout-seats-note">
            {seats("dateStays")}
          </p>
        ) : null}
        {order.downgrade != null ? (
          <p className="m-0 text-sm text-muted" data-testid="checkout-downgrade-note">
            {t("downgradeNote", {
              plan: order.downgrade.planName,
              date: day(order.downgrade.on),
            })}
          </p>
        ) : null}
        {trial === null ? null : (
          <p className="m-0 text-sm text-muted" data-testid="checkout-trial-note">
            {t(savesCard ? "trialNote" : "trialNoteFree", { days: trial.days })}
          </p>
        )}
        {order.takesPlace == null ? null : (
          <p className="m-0 text-sm text-muted" data-testid="checkout-takes-place">
            {t(`takesPlace.${order.takesPlace}`)}
          </p>
        )}
        {endsGift ? (
          <p className="m-0 text-sm text-muted" data-testid="checkout-gift-note">
            {gift("order")}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
