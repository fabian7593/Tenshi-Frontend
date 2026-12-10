import { useLocale, useTranslations } from "next-intl";
import { formatMoney, withPeriod } from "../money";
import type { SubscriptionPriceView } from "../subscription-rules";

/**
 * Writes what all the seats cost each period ("$35 per month"): the amount is the one of a quote of the backend, and the
 * period the one of the price the subscription is on.
 */
export function useSeatPrice(
  price: Pick<SubscriptionPriceView, "interval" | "intervalCount">,
): (amount: number, currency: string) => string {
  const t = useTranslations("billing.card.every");
  const locale = useLocale();
  return (amount, currency) => {
    const money = formatMoney(amount, currency, locale);
    return price.interval === null
      ? money
      : withPeriod(money, t(price.interval, { count: price.intervalCount }));
  };
}
