import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { MetricCard } from "@/features/metrics";
import { formatUsd } from "@/lib/i18n/currency";
import { marginOf, type UsageTotals } from "../rules";

/** What the AI brought in, what it cost and what is left; without credits, only what it cost and how much it was used. */
export async function PlatformCards({
  totals,
  price,
  credits,
}: {
  totals: UsageTotals;
  /** What the cheapest credit brings in, in US dollars; `null`: no credit is sold yet. */
  price: number | null;
  credits: boolean;
}) {
  const [t, format, locale] = await Promise.all([
    getTranslations("aiUsage.platform.cards"),
    getFormatter(),
    getLocale(),
  ]);
  const { chargedUsd, percent } = marginOf(totals, price);
  const card = (
    id: "charged" | "cost" | "margin" | "credits" | "requests",
    line: string | null,
    detail?: string,
  ) => (
    <MetricCard
      id={`ai-${id}`}
      label={t(`${id}.label`)}
      help={t(`${id}.help`)}
      helpLabel={t("helpLabel", { name: t(`${id}.label`) })}
      lines={line === null ? [] : [line]}
      empty={t("none")}
      {...(detail === undefined ? {} : { detail })}
    />
  );
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" data-testid="platform-cards">
      {credits ? card("charged", chargedUsd === null ? null : formatUsd(chargedUsd, locale)) : null}
      {card("cost", formatUsd(totals.costUsd ?? 0, locale))}
      {credits
        ? card(
            "margin",
            percent === null
              ? null
              : format.number(percent / 100, { style: "percent", maximumFractionDigits: 0 }),
          )
        : null}
      {credits ? card("credits", format.number(totals.credits)) : null}
      {credits
        ? null
        : card(
            "requests",
            format.number(totals.requests),
            totals.failed > 0 ? t("requests.failed", { count: totals.failed }) : undefined,
          )}
    </div>
  );
}
