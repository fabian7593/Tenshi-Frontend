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

/** The data of a chart as a table: the same numbers, for who cannot see the colors or prefers to read them. */
function ChartTable({ caption, children }: { caption: string; children: ReactNode }) {
  const t = useTranslations("metrics.charts");
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-medium">{t("showTable")}</summary>
      <div className="mt-2 overflow-x-auto">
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
  const max = Math.max(1, ...series.flatMap((month) => [month.new, month.churned]));
  const width = 720;
  const height = 200;
  const slot = width / Math.max(1, series.length);
  const bar = Math.min(18, slot / 2 - 3);
  const y = (value: number) => height - 24 - (value / max) * (height - 40);
  const label = (month: string) =>
    format.dateTime(new Date(`${month}-01T00:00:00Z`), { month: "short", timeZone: "UTC" });
  return (
    <Card data-testid="chart-months">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <svg
          viewBox={`0 0 ${String(width)} ${String(height)}`}
          role="img"
          aria-label={t("alt")}
          className="h-auto w-full"
        >
          <line x1="0" x2={width} y1={height - 24} y2={height - 24} className="stroke-border" />
          {series.map((month, index) => {
            const x = index * slot + slot / 2;
            return (
              <g key={month.month}>
                <rect
                  x={x - bar - 1}
                  y={y(month.new)}
                  width={bar}
                  height={height - 24 - y(month.new)}
                  rx="2"
                  className="fill-accent"
                />
                <rect
                  x={x + 1}
                  y={y(month.churned)}
                  width={bar}
                  height={height - 24 - y(month.churned)}
                  rx="2"
                  className="fill-danger"
                />
                <text x={x} y={height - 6} textAnchor="middle" fontSize="11" className="fill-muted">
                  {label(month.month)}
                </text>
              </g>
            );
          })}
        </svg>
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

/** A horizontal bar whose length is a share of the largest value. */
function Bar({ value, max, tone }: { value: number; max: number; tone: string }) {
  return (
    <span aria-hidden="true" className="block h-3 w-full rounded-full bg-border">
      <span
        className={`block h-3 rounded-full ${tone}`}
        style={{
          width: `${String(max <= 0 ? 0 : Math.max(value > 0 ? 3 : 0, (value / max) * 100))}%`,
        }}
      />
    </span>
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
  const max = Math.max(0, ...rows.map((row) => row.count));
  return (
    <Card data-testid="chart-reasons">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {view.churned === 0 ? (
          <p className="m-0 text-sm text-muted">{t("empty")}</p>
        ) : (
          <div role="img" aria-label={t("alt")}>
            <ul className="m-0 grid list-none gap-2 p-0">
              {rows.map((row) => (
                <li
                  key={row.reason}
                  className="grid grid-cols-[minmax(0,11rem)_1fr_2.5rem] items-center gap-3 text-sm"
                >
                  <span className="truncate">{reasons(row.reason)}</span>
                  <Bar value={row.count} max={max} tone="bg-danger" />
                  <span
                    className="text-right font-semibold tabular-nums"
                    data-testid={`reason-${row.reason}`}
                  >
                    {format.number(row.count)}
                  </span>
                </li>
              ))}
            </ul>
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
  const max = Math.max(0, ...view.plans.map((plan) => plan.subscribers));
  const name = (plan: MetricsView["plans"][number]) =>
    plan.planName ?? `${t("removed")} (${plan.planCode})`;
  const mrr = (plan: MetricsView["plans"][number]) =>
    currencyLines(plan.mrr).map((line) => formatMinor(line.minor, line.currency, locale));
  return (
    <Card data-testid="chart-plans">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {view.plans.length === 0 ? (
          <p className="m-0 text-sm text-muted">{t("empty")}</p>
        ) : (
          <div role="img" aria-label={t("alt")}>
            <ul className="m-0 grid list-none gap-2 p-0">
              {view.plans.map((plan) => (
                <li
                  key={plan.planCode}
                  className="grid grid-cols-[minmax(0,9rem)_1fr_2.5rem] items-center gap-3 text-sm"
                >
                  <span className="truncate">{name(plan)}</span>
                  <Bar value={plan.subscribers} max={max} tone="bg-accent" />
                  <span className="text-right font-semibold tabular-nums">
                    {format.number(plan.subscribers)}
                  </span>
                </li>
              ))}
            </ul>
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
