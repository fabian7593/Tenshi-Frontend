"use client";

import { useLocale, useTranslations } from "next-intl";
import { Field, Input } from "@/components/ui";
import { formatMoney, withPeriod } from "../money";
import { monthlyPrice, savingOf, type PlanView, type PriceView } from "../plan-rules";
import { TERMS, soldTerm, termPercent, termPrice, type Term, type TermDraft } from "../term-rules";
import { useFieldHelp } from "./use-field-help";
import { usePeriodText } from "./use-period-text";

/**
 * "Discount for paying several months": a percent for 6 and for 12 months. Under each one, what the customer will pay
 * and save; a term that is already on sale says so instead, because a price is archived and made again, never changed.
 */
export function TermFields({
  plan,
  value,
  onChange,
}: {
  plan: Pick<PlanView, "prices">;
  value: TermDraft;
  onChange: (next: TermDraft) => void;
}) {
  const t = useTranslations("billing.terms");
  const help = useFieldHelp("price");
  const locale = useLocale();
  const period = usePeriodText();
  const month = monthlyPrice(plan);
  const money = (price: PriceView) =>
    withPeriod(formatMoney(price.amount, price.currency, locale), period(price, price.perSeat));

  const hintOf = (months: Term): string => {
    const sold = soldTerm(plan, months);
    if (sold !== undefined) {
      const saving = savingOf(plan, sold);
      return saving === null
        ? t("soldFlat", { price: money(sold) })
        : t("sold", { price: money(sold), percent: saving.percent });
    }
    const percent = termPercent(value[months]);
    if (month === undefined || percent === null || percent === undefined) return t("empty");
    const price = termPrice(month, months, percent);
    return t("preview", {
      price: money(price),
      saved: formatMoney(month.amount * months - price.amount, month.currency, locale),
    });
  };

  if (month === undefined)
    return (
      <p className="m-0 text-sm text-muted" data-testid="terms-no-monthly">
        {t("noMonthly")}
      </p>
    );
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {TERMS.map((months) => {
        const label = t("field", { months });
        return (
          <Field
            key={months}
            label={label}
            {...help("terms", label)}
            hint={hintOf(months)}
            error={termPercent(value[months]) === undefined ? t("wrong") : undefined}
          >
            {(control) => (
              <Input
                {...control}
                data-testid={`term-${String(months)}`}
                inputMode="numeric"
                autoComplete="off"
                value={value[months]}
                disabled={soldTerm(plan, months) !== undefined}
                invalid={termPercent(value[months]) === undefined}
                onChange={(event) => {
                  onChange({ ...value, [months]: event.target.value });
                }}
              />
            )}
          </Field>
        );
      })}
    </div>
  );
}
