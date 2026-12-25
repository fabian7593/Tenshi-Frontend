import { Check } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Badge, cn } from "@/components/ui";
import { formatMoney } from "../money";
import {
  humanize,
  isCardLimit,
  savingOf,
  type PlanView,
  type PriceView,
  type TrialNote,
} from "../plan-rules";
import { useMetricName } from "./use-metric-name";
import { usePeriodText } from "./use-period-text";

/**
 * One plan as a card of the price page. The public page and the live preview of the plan editor draw this same
 * component, so what the owner sees while typing is what visitors will see. It reads no data and fetches nothing: the
 * page decides the price, the trial text and the button.
 */
export function PriceCard({
  plan,
  price,
  featured,
  trial,
  seats = null,
  heading: Heading = "h2",
  action,
}: {
  plan: PlanView;
  price: PriceView | null;
  featured: boolean;
  trial: TrialNote;
  /** Only for a price per person: how many people, and what they cost together. */
  seats?: ReactNode;
  /** `h3` where the cards are a section of a longer page (the landing). */
  heading?: "h2" | "h3";
  /** The button (or link) at the bottom. */
  action: ReactNode;
}) {
  const t = useTranslations("billing.card");
  const locale = useLocale();
  const format = useFormatter();
  const period = usePeriodText();
  // In a price per person the seats bought say how many people fit: the limit written in the plan does not count
  const limits = plan.limits.filter(
    (limit) => isCardLimit(limit) && !(price?.perSeat === true && limit.metric === "members"),
  );
  const saving = savingOf(plan, price);
  const amount = price === null ? "" : formatMoney(price.amount, price.currency, locale);

  const metricName = useMetricName();

  return (
    <article
      data-testid="price-card"
      data-plan={plan.code}
      data-featured={featured ? "true" : undefined}
      aria-labelledby={`plan-${plan.code}`}
      className={cn(
        "relative flex min-w-0 flex-col gap-5 rounded-lg border bg-surface p-6 text-text shadow-card",
        featured ? "border-accent shadow-glow" : "border-border",
      )}
    >
      <div className="flex min-h-6 flex-wrap items-center gap-2 @max-2xl:empty:hidden">
        {featured ? <Badge tone="accent">{t("featured")}</Badge> : null}
        {plan.isDefault ? <Badge>{t("everyone")}</Badge> : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <Heading id={`plan-${plan.code}`} className="font-display text-xl font-semibold">
          {plan.name}
        </Heading>
        <p className="min-h-10 text-sm text-muted @max-2xl:min-h-0">{plan.description ?? ""}</p>
      </div>
      <div className="flex flex-col gap-1">
        <p className="m-0 flex flex-wrap items-baseline gap-x-1.5">
          <span className="font-display text-4xl font-bold tabular-nums" data-testid="price-amount">
            {price === null ? t("free") : amount}
          </span>
          <span className="text-sm text-muted" data-testid="price-shape">
            {period(price, price?.perSeat === true)}
          </span>
        </p>
        {saving === null || price === null ? null : (
          <p className="m-0 text-[13px] font-semibold text-success" data-testid="price-saving">
            {t(price.perSeat ? "savingPerson" : "saving", {
              percent: saving.percent,
              price: formatMoney(saving.perMonth, price.currency, locale),
            })}
          </p>
        )}
        <p
          className="m-0 min-h-10 text-[13px] text-muted @max-2xl:min-h-0"
          data-testid="price-trial"
        >
          {trial.kind === "noCard" ? t("trial.noCard", { days: trial.days }) : null}
          {trial.kind === "card"
            ? t("trial.card", {
                days: trial.days,
                date: format.dateTime(trial.chargeOn, { dateStyle: "long" }),
              })
            : null}
        </p>
      </div>
      {seats}
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0 text-sm" data-testid="price-includes">
        {limits.map((limit) => (
          <li key={limit.metric} className="flex items-start gap-2">
            <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
            <span>
              {t.has(`limitOf.${limit.metric}`)
                ? t(`limitOf.${limit.metric}`, { amount: format.number(limit.limit) })
                : t(`limit.${limit.period}`, {
                    amount: format.number(limit.limit),
                    name: metricName(
                      limit.metric,
                      limit.period,
                      plan.names?.limits[limit.metric],
                      limit.limit,
                    ),
                  })}
            </span>
          </li>
        ))}
        {plan.credits.map((credit) => (
          <li key={credit.type} className="flex items-start gap-2">
            <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
            <span>
              {t("credits", {
                amount: format.number(credit.credits),
                type: t.has(`creditTypes.${credit.type}`)
                  ? t(`creditTypes.${credit.type}`)
                  : (plan.names?.credits[credit.type] ?? humanize(credit.type)),
              })}
            </span>
          </li>
        ))}
        {plan.features.map((feature) => (
          <li key={feature} className="flex items-start gap-2">
            <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
            <span>
              {t.has(`features.${feature}`)
                ? t(`features.${feature}`)
                : (plan.names?.features[feature] ?? humanize(feature))}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-auto">{action}</div>
    </article>
  );
}
