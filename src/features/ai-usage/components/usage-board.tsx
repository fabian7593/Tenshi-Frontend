import { ChartColumn } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/ui";
import type { UsageBoardData } from "../load";
import { usageNames } from "../names";
import { byArea, everyDay, type UsageQuery, type UsageTotals } from "../rules";
import { PeopleTable } from "./people-table";
import { UsageCards } from "./usage-cards";
import { UsageChart } from "./usage-chart";

/** The use of a person or of a company in a period: the totals, day by day, for what, with which level and by whom. */
export async function UsageBoard({
  base,
  query,
  data,
  credits,
  limit,
  mine,
}: {
  base: string;
  query: UsageQuery;
  data: UsageBoardData;
  credits: boolean;
  limit: number | null;
  /** The page of one person about herself. */
  mine: boolean;
}) {
  const [t, names] = await Promise.all([getTranslations("aiUsage.charts"), usageNames()]);
  const { days, purposes, tiers, people, models, useful } = data;
  if (days.totals.requests === 0)
    return (
      <EmptyState
        icon={ChartColumn}
        title={t("emptyTitle")}
        description={t(mine ? "emptyMine" : "emptyBody")}
      />
    );
  const range = { from: query.from, to: query.to };
  const measures = [...(credits ? [t("credits")] : []), t("tokens"), t("requests")];
  const valuesOf = (totals: UsageTotals) => [
    ...(credits ? [totals.credits] : []),
    totals.tokens,
    totals.requests,
  ];
  const chart = { measures, range };
  return (
    <div className="flex flex-col gap-4">
      <UsageCards totals={days.totals} useful={useful} credits={credits} limit={limit} />
      <UsageChart
        {...chart}
        testId="usage-days"
        title={t(credits ? "daysCredits" : "daysTokens")}
        group={t("day")}
        byDay
        rows={everyDay(days.rows, query.from, query.to).map((day) => ({
          name: day.day,
          values: valuesOf(day),
        }))}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <UsageChart
          {...chart}
          testId="usage-areas"
          title={t("areas")}
          group={t("area")}
          rows={byArea(purposes.rows, credits ? "credits" : "tokens").map((row) => ({
            name: names.area(row.area),
            values: valuesOf(row),
          }))}
        />
        <UsageChart
          {...chart}
          testId="usage-levels"
          title={t("levels")}
          group={t("level")}
          rows={tiers.rows.map((row) => ({ name: names.tier(row.key), values: valuesOf(row) }))}
        />
        {models === null || models.rows.length === 0 ? null : (
          <UsageChart
            {...chart}
            testId="usage-models"
            title={t("models")}
            group={t("model")}
            rows={models.rows.map((row) => ({
              name: names.model(row.key),
              values: valuesOf(row),
            }))}
          />
        )}
      </div>
      {people === null || query.person !== null ? null : (
        <PeopleTable base={base} query={query} rows={people.rows} credits={credits} />
      )}
    </div>
  );
}
