"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { InlineAlert } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { formatMoney, withPeriod } from "../money";
import { monthsOf, type PlanView } from "../plan-rules";
import { keepUnsold, unsoldOf, type RefusedPrice } from "../unsold-price";
import { usePeriodText } from "./use-period-text";

/** Which price was refused, with its amount, and the reason under it. `first`: the price the plan started with. */
export function RefusedPriceText({ refused, first }: { refused: RefusedPrice; first: boolean }) {
  const t = useTranslations("billing.editor.unsold");
  const errors = useErrorText();
  const locale = useLocale();
  const period = usePeriodText();
  const { price, view } = refused;
  const amount = withPeriod(
    formatMoney(price.amount, price.currency, locale),
    period(price, price.perSeat),
  );
  return (
    <>
      <p className="m-0 font-semibold">
        {first
          ? t("first", { price: amount })
          : t("term", { price: amount, months: monthsOf(price) ?? 0 })}
      </p>
      <p className="m-0">
        {/* Raising a price paid once does not help: the credits would still be given every month */}
        {price.type === "lifetime" && view.reason === "ai_at_a_loss"
          ? t("paidOnce")
          : errors.text(view)}
      </p>
    </>
  );
}

/**
 * On the page of a plan that was just made: what was saved, the price the backend refused and why, and where to add it.
 * It leaves as soon as another price is on sale, and it is forgotten with the page.
 */
export function UnsoldNotice({ plan }: { plan: PlanView }) {
  const t = useTranslations("billing.editor.unsold");
  const format = useFormatter();
  const [unsold] = useState(() => unsoldOf(plan.id));
  useEffect(
    () => () => {
      keepUnsold(null);
    },
    [],
  );
  if (unsold === null) return null;
  const at = unsold.prices.indexOf(unsold.refused.price);
  if (plan.prices.length > at) return null;
  const months = (from: number, to?: number) =>
    unsold.prices.slice(from, to).map((price) => String(monthsOf(price) ?? 0));
  const sold = months(1, at)[0];
  const after = months(at + 1);
  return (
    <InlineAlert tone="warning">
      <div className="flex flex-col gap-1" data-testid="plan-unsold">
        <p className="m-0">
          {sold !== undefined
            ? t("savedTerm", { months: sold })
            : at > 0
              ? t("savedMonth")
              : t("savedPlan")}
        </p>
        <RefusedPriceText refused={unsold.refused} first={at === 0} />
        {after.length === 0 ? null : (
          <p className="m-0">{t("untried", { count: after.length, months: format.list(after) })}</p>
        )}
        <p className="m-0 text-muted">{t("next")}</p>
      </div>
    </InlineAlert>
  );
}
