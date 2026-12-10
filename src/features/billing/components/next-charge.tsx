import { useLocale, useTranslations } from "next-intl";
import { formatMoney } from "../money";
import type { SubscriptionView } from "../subscription-rules";

/**
 * What the next period charges, with the numbers of the backend (price, coupon and credit): the web never works it out.
 * The parts are written only when something is taken off the price.
 */
export function NextCharge({ charge }: { charge: NonNullable<SubscriptionView["nextCharge"]> }) {
  const t = useTranslations("billing.subscription.nextCharge");
  const locale = useLocale();
  const money = (amount: number) => formatMoney(amount, charge.currency, locale);
  return (
    <span className="flex flex-col gap-0.5" data-testid="subscription-next-charge">
      <span className="font-semibold">{money(charge.total)}</span>
      {charge.discount > 0 || charge.credit > 0 ? (
        <span className="text-[13px] text-muted">
          {[
            t("price", { amount: money(charge.amount) }),
            charge.discount > 0 ? t("discount", { amount: money(charge.discount) }) : null,
            charge.credit > 0 ? t("credit", { amount: money(charge.credit) }) : null,
          ]
            .filter((part): part is string => part !== null)
            .join(" · ")}
        </span>
      ) : null}
    </span>
  );
}
