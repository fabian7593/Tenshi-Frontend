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
import { formatMoney } from "../money";

/**
 * The summary of the order: what is bought and what is charged TODAY. Every amount is the backend's (a price, the quote of
 * a change, the price now paid): nothing here is worked out, only written. A trial with the card says plainly that today
 * nothing is charged and when the first charge comes.
 */
export function CheckoutOrder({
  order,
  endsGift = false,
}: {
  order: OrderView;
  /** The account has a plan the platform gave: paying puts this one in its place. */
  endsGift?: boolean;
}) {
  const t = useTranslations("billing.checkout.order");
  const card = useTranslations("billing.card");
  const gift = useTranslations("billing.gift");
  const format = useFormatter();
  const locale = useLocale();
  const money = (minor: number) => formatMoney(minor, order.currency, locale);
  const day = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "long" });
  const every =
    order.interval === null
      ? null
      : card(`every.${order.interval}`, { count: order.intervalCount });

  const items: DescriptionItem[] = [
    {
      label: order.kind === "pack" ? t("pack") : t("plan"),
      value: <span className="font-semibold">{order.planName}</span>,
    },
    ...(every === null ? [] : [{ label: t("interval"), value: every }]),
  ];
  if (order.kind === "pack" && order.credits !== undefined)
    items.push({ label: t("credits"), value: format.number(order.credits) });
  if (order.quote !== null) {
    items.push({ label: t("price"), value: money(order.amount) });
    if (order.quote.credit > 0)
      items.push({ label: t("credit"), value: money(order.quote.credit) });
    items.push({
      label: t("newPeriod"),
      value: t("newPeriodRange", {
        start: day(order.quote.newPeriodStart),
        end: day(order.quote.newPeriodEnd),
      }),
    });
  } else if (order.kind === "trial" && order.chargeOn !== null) {
    items.push({
      label: t("afterTrial", { date: day(order.chargeOn) }),
      value: money(order.amount),
    });
  } else if (order.kind === "renew") {
    const renewal = order.renewal ?? null;
    if (renewal === null) items.push({ label: t("nextPeriod"), value: t("renewNote") });
    else {
      items.push({ label: t("price"), value: money(order.amount) });
      if (renewal.discount > 0)
        items.push({ label: t("discount"), value: `− ${money(renewal.discount)}` });
      if (renewal.credit > 0)
        items.push({ label: t("creditRenew"), value: `− ${money(renewal.credit)}` });
    }
  }

  return (
    <Card data-testid="checkout-order">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <DescriptionList items={items} />
        <p
          className="m-0 flex flex-wrap items-baseline justify-between gap-2 border-t border-border pt-4 text-lg font-bold"
          data-testid="checkout-total"
        >
          <span>{order.kind === "trial" ? t("dueToday") : t("total")}</span>
          <span>{order.dueNow === null ? t("totalUnknown") : money(order.dueNow)}</span>
        </p>
        {order.renewal?.downgrade != null ? (
          <p className="m-0 text-sm text-muted" data-testid="checkout-downgrade-note">
            {t("downgradeNote", {
              plan: order.renewal.downgrade.planName,
              date: day(order.renewal.downgrade.on),
            })}
          </p>
        ) : null}
        {order.kind === "trial" ? (
          <p className="m-0 text-sm text-muted" data-testid="checkout-trial-note">
            {t("trialNote", { days: order.trialDays })}
          </p>
        ) : null}
        {endsGift ? (
          <p className="m-0 text-sm text-muted" data-testid="checkout-gift-note">
            {gift("order")}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
