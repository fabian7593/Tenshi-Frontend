import { getFormatter, getTranslations } from "next-intl/server";
import { MetricCard } from "@/features/metrics";
import type { UsageTotals, UsefulView } from "../rules";

/** The totals of the period: credits (with the limit of the month, when there is one), tokens, questions and how useful. */
export async function UsageCards({
  totals,
  useful,
  credits,
  limit,
}: {
  totals: UsageTotals;
  useful: UsefulView | null;
  /** The app has credits: without them the tokens go first and alone. */
  credits: boolean;
  /** The monthly limit, only when the page shows this month. */
  limit: number | null;
}) {
  const [t, format] = await Promise.all([getTranslations("aiUsage.cards"), getFormatter()]);
  const card = (
    id: "credits" | "tokens" | "requests" | "useful",
    line: string,
    detail?: string,
  ) => (
    <MetricCard
      id={`ai-${id}`}
      label={t(`${id}.label`)}
      help={t(`${id}.help`)}
      helpLabel={t("helpLabel", { name: t(`${id}.label`) })}
      lines={line === "" ? [] : [line]}
      empty={t("useful.none")}
      {...(detail === undefined ? {} : { detail })}
    />
  );
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" data-testid="usage-cards">
      {credits
        ? card(
            "credits",
            format.number(totals.credits),
            limit === null ? undefined : t("credits.limit", { limit: format.number(limit) }),
          )
        : null}
      {card("tokens", format.number(totals.tokens))}
      {card(
        "requests",
        format.number(totals.requests),
        totals.failed > 0 ? t("requests.failed", { count: totals.failed }) : undefined,
      )}
      {useful === null
        ? null
        : card(
            "useful",
            useful.percent === null
              ? ""
              : format.number(useful.percent / 100, {
                  style: "percent",
                  maximumFractionDigits: 0,
                }),
            useful.votes > 0 ? t("useful.votes", { count: useful.votes }) : undefined,
          )}
    </div>
  );
}
