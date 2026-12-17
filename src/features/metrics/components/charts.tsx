import { useFormatter, useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui";
import {
  CHURN_REASONS,
  churnReasonKey,
  currencyLines,
  formatMinor,
  type MetricsView,
} from "../rules";
import { BarRows, MonthBars } from "./chart-parts";

/** The data of a chart as a table: the same numbers, for who cannot see the colors or prefers to read them. */
function ChartTable({ caption, children }: { caption: string; children: ReactNode }) {
  const t = useTranslations("metrics.charts");
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-medium">{t("showTable")}</summary>
      <div className="relative mt-2 overflow-x-auto">
        <table className="w-full min-w-[20rem] border-collapse text-sm">
          <caption className="sr-only">{caption}</caption>
          {children}
        </table>
      </div>
    </details>
  );
}

const th = "px-3 py-1.5 text-left text-[13px] font-medium text-muted";
const td = "border-t border-border px-3 py-1.5 tabular-nums";

/** The last 12 months: new and ended subscriptions as bars (design-system colors), and the revenue by currency in the table. */
export function MonthsChart({ view }: { view: MetricsView }) {
  const t = useTranslations("metrics.charts.months");
  const format = useFormatter();
  const locale = useLocale();
  const series = view.series;
  const when = (month: string, style: "short" | "long") =>
    format.dateTime(new Date(`${month}-01T00:00:00Z`), {
      month: style,
      ...(style === "long" ? { year: "numeric" } : {}),
      timeZone: "UTC",
    });
  const months = series.map((month) => {
    const title = when(month.month, "long");
    const lines = [
      `${t("new")}: ${format.number(month.new)}`,
      `${t("churned")}: ${format.number(month.churned)}`,
      ...currencyLines(month.revenue).map(
        (line) => `${t("revenue")}: ${formatMinor(line.minor, line.currency, locale)}`,
      ),
    ];
    return {
      key: month.month,
      label: when(month.month, "short"),
      aria: `${title}. ${lines.join(". ")}`,
      tip: { title, lines },
      created: month.new,
      ended: month.churned,
    };
  });
  return (
    <Card data-testid="chart-months">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <MonthBars alt={t("alt")} months={months} />
        <p className="m-0 flex flex-wrap gap-4 text-[13px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="size-3 rounded-sm bg-accent" />
            {t("new")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="size-3 rounded-sm bg-danger" />
            {t("churned")}
          </span>
        </p>
        <ChartTable caption={t("title")}>
          <thead>
            <tr>
              <th scope="col" className={th}>
                {t("month")}
              </th>
              <th scope="col" className={th}>
                {t("new")}
              </th>
              <th scope="col" className={th}>
                {t("churned")}
              </th>
              <th scope="col" className={th}>
                {t("revenue")}
              </th>
            </tr>
          </thead>
          <tbody>
            {series.map((month) => (
              <tr key={month.month}>
                <th scope="row" className={`${td} text-left font-medium`}>
                  {month.month}
                </th>
                <td className={td}>{format.number(month.new)}</td>
                <td className={td}>{format.number(month.churned)}</td>
                <td className={td}>
                  {currencyLines(month.revenue).map((line) => (
                    <div key={line.currency}>{formatMinor(line.minor, line.currency, locale)}</div>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </ChartTable>
      </CardContent>
    </Card>
  );
}

/** Why subscriptions ended in the range: one horizontal bar per reason, with the number beside it. */
export function ReasonsChart({ view }: { view: MetricsView }) {
  const t = useTranslations("metrics.charts.reasons");
  const reasons = useTranslations("metrics.reasons");
  const format = useFormatter();
  const rows = CHURN_REASONS.map((reason) => ({
    reason,
    count: view.churnedByReason[reason] ?? 0,
  }));
  // A reason this web does not know yet (a new backend one) is written under "no reason", so nothing is lost
  const extra = Object.entries(view.churnedByReason)
    .filter(([key]) => !(CHURN_REASONS as readonly string[]).includes(key))
    .reduce((sum, [, count]) => sum + count, 0);
  const unknown = rows.find((row) => row.reason === churnReasonKey("unknown"));
  if (unknown !== undefined) unknown.count += extra;
  const bars = rows.map((row) => ({
    key: row.reason,
    label: reasons(row.reason),
    value: row.count,
    valueText: format.number(row.count),
    aria: `${reasons(row.reason)}: ${format.number(row.count)}`,
    tip: { title: reasons(row.reason), lines: [`${t("count")}: ${format.number(row.count)}`] },
    testId: `reason-${row.reason}`,
  }));
  return (
    <Card data-testid="chart-reasons">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {view.churned === 0 ? (
          <p className="m-0 text-sm text-muted">{t("empty")}</p>
        ) : (
          <div role="group" aria-label={t("alt")}>
            <BarRows rows={bars} tone="bg-danger" labelWidth="11rem" />
          </div>
        )}
        <ChartTable caption={t("title")}>
          <thead>
            <tr>
              <th scope="col" className={th}>
                {t("reason")}
              </th>
              <th scope="col" className={th}>
                {t("count")}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.reason}>
                <th scope="row" className={`${td} text-left font-medium`}>
                  {reasons(row.reason)}
                </th>
                <td className={td}>{format.number(row.count)}</td>
              </tr>
            ))}
          </tbody>
        </ChartTable>
      </CardContent>
    </Card>
  );
}

/** Subscribers and MRR by plan: bars for the subscribers; the MRR (by currency) is in the list and the table. */
export function PlansChart({ view }: { view: MetricsView }) {
  const t = useTranslations("metrics.charts.plans");
  const format = useFormatter();
  const locale = useLocale();
  /** Somebody pays some plan per person: the seats have a column. */
  const perSeat = view.paidSeats > 0;
  const name = (plan: MetricsView["plans"][number]) =>
    plan.planName ?? `${t("removed")} (${plan.planCode})`;
  const mrr = (plan: MetricsView["plans"][number]) =>
    currencyLines(plan.mrr).map((line) => formatMinor(line.minor, line.currency, locale));
  const bars = view.plans.map((plan) => {
    const lines = [
      `${t("subscribers")}: ${format.number(plan.subscribers)}`,
      ...(plan.paidSeats === 0 ? [] : [`${t("seats")}: ${format.number(plan.paidSeats)}`]),
      ...mrr(plan).map((line) => `${t("mrr")}: ${line}`),
    ];
    return {
      key: plan.planCode,
      label: name(plan),
      value: plan.subscribers,
      valueText: format.number(plan.subscribers),
      aria: `${name(plan)}. ${lines.join(". ")}`,
      tip: { title: name(plan), lines },
    };
  });
  return (
    <Card data-testid="chart-plans">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {view.plans.length === 0 ? (
          <p className="m-0 text-sm text-muted">{t("empty")}</p>
        ) : (
          <div role="group" aria-label={t("alt")}>
            <BarRows rows={bars} tone="bg-accent" labelWidth="9rem" />
          </div>
        )}
        <ChartTable caption={t("title")}>
          <thead>
            <tr>
              <th scope="col" className={th}>
                {t("plan")}
              </th>
              <th scope="col" className={th}>
                {t("subscribers")}
              </th>
              {perSeat ? (
                <th scope="col" className={th}>
                  {t("seats")}
                </th>
              ) : null}
              <th scope="col" className={th}>
                {t("mrr")}
              </th>
            </tr>
          </thead>
          <tbody>
            {view.plans.map((plan) => (
              <tr key={plan.planCode}>
                <th scope="row" className={`${td} text-left font-medium`}>
                  {name(plan)}
                </th>
                <td className={td}>{format.number(plan.subscribers)}</td>
                {perSeat ? <td className={td}>{format.number(plan.paidSeats)}</td> : null}
                <td className={td}>
                  {mrr(plan).map((line) => (
                    <div key={line}>{line}</div>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </ChartTable>
      </CardContent>
    </Card>
  );
}
