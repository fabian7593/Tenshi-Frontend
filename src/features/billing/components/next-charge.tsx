import { useFormatter, useLocale, useTranslations } from "next-intl";
import { joinSentences } from "@/lib/i18n/format";
import { formatMoney } from "../money";
import type { NextPayment } from "../subscription-rules";

/**
 * The next charge in one sentence: how much, when, and whether it is charged by itself (with which card) or the person
 * pays it. The numbers are the backend's (price, coupon and balance): the web never works them out. The parts are
 * written only when something is taken off the price.
 */
export function NextCharge({ payment }: { payment: NextPayment }) {
  const t = useTranslations("billing.subscription.nextCharge");
  const locale = useLocale();
  const format = useFormatter();
  const { charge, card, words, noticeAt } = payment;
  const money = (amount: number) => formatMoney(amount, charge.currency, locale);
  const day = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "long" });
  const values = { amount: money(charge.total), date: day(payment.on) };
  const sentence = (): string => {
    if (words !== "auto" || card === null) return t(words, values);
    // A wallet (the PayPal account) has no card number: the brand alone, never a "null" at the end
    return card.last4 === null
      ? t("autoWallet", { ...values, brand: card.brand })
      : t("autoCard", { ...values, brand: card.brand, last4: card.last4 });
  };
  return (
    <span className="flex flex-col gap-0.5" data-testid="subscription-next-charge">
      <span className="font-semibold">
        {joinSentences(
          [
            sentence(),
            ...(noticeAt === null ? [] : [t("notice", { date: day(noticeAt) })]),
            ...(card?.expired === true ? [t("expired")] : []),
          ],
          locale,
        )}
      </span>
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
