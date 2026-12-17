import Link from "@/components/ui/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { Button, InlineAlert, LoadError, PageHeader } from "@/components/ui";
import { cn } from "@/components/ui/cn";
import { fileAddress, markOf } from "@/lib/drawn-for";
import { joinSentences } from "@/lib/i18n/format";
import { hasModule } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { MonthsChart, PlansChart, ReasonsChart } from "./components/charts";
import { MetricCard } from "./components/metric-card";
import { getMetrics } from "./dal/metrics";
import {
  backendQueryOf,
  currencyLines,
  formatMinor,
  formatRate,
  metricsHref,
  newPayingCustomers,
  parseMetricsQuery,
  RANGE_PRESETS,
  type MetricsView,
  type MoneyByCurrency,
} from "./rules";

const HREF = "/platform/metrics";
type Params = Record<string, string | string[] | undefined>;

/** `/platform/metrics`: the business panel. Only where billing is on; then the permission `subscription.metrics_read` decides. */
export async function MetricsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { context } = await requireContext();
  if (!hasModule(context, "billing")) notFound();
  const access = await openPage(HREF);
  if (access === null) return <NoAccess />;
  const [t, locale, format, params] = await Promise.all([
    getTranslations("metrics"),
    getLocale(),
    getFormatter(),
    searchParams,
  ]);
  const query = parseMetricsQuery(params, new Date());
  const result = await getMetrics(access.session, backendQueryOf(query));
  const money = (amounts: MoneyByCurrency) =>
    currencyLines(amounts).map((line) => formatMinor(line.minor, line.currency, locale));
  const count = (value: number) => [format.number(value)];
  const helpLabel = (name: string) => t("cards.helpLabel", { name });
  const chip = (active: boolean) =>
    cn(
      "inline-flex min-h-9 items-center rounded-full border px-3.5 text-[13px] font-medium",
      active
        ? "border-accent bg-accent-soft text-text"
        : "border-border bg-surface text-muted hover:bg-surface-hover",
    );
  const day = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: "medium", timeZone: "UTC" });
  const csvHref = fileAddress(metricsHref(query, `${HREF}/csv`), markOf(access.session));

  const cards = (view: MetricsView) => {
    const rate = formatRate(view.churnRate, locale);
    const conversion = formatRate(view.conversionRate, locale);
    return (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" data-testid="metric-cards">
        <MetricCard
          id="mrr"
          label={t("cards.mrr.label")}
          help={t("cards.mrr.help")}
          helpLabel={helpLabel(t("cards.mrr.label"))}
          lines={money(view.mrr)}
          empty={t("cards.noMoney")}
        />
        <MetricCard
          id="arr"
          label={t("cards.arr.label")}
          help={t("cards.arr.help")}
          helpLabel={helpLabel(t("cards.arr.label"))}
          lines={money(view.arr)}
          empty={t("cards.noMoney")}
        />
        <MetricCard
          id="active"
          label={t("cards.active.label")}
          help={t("cards.active.help")}
          helpLabel={helpLabel(t("cards.active.label"))}
          lines={count(view.counts.active)}
          empty=""
        />
        <MetricCard
          id="trialing"
          label={t("cards.trialing.label")}
          help={t("cards.trialing.help")}
          helpLabel={helpLabel(t("cards.trialing.label"))}
          lines={count(view.counts.trialing)}
          empty=""
        />
        <MetricCard
          id="complimentary"
          label={t("cards.complimentary.label")}
          help={t("cards.complimentary.help")}
          helpLabel={helpLabel(t("cards.complimentary.label"))}
          lines={count(view.complimentaryActive)}
          empty=""
        />
        {/* Only where somebody pays per person: in any other business it is a 0 that says nothing */}
        {view.paidSeats === 0 ? null : (
          <MetricCard
            id="paid-seats"
            label={t("cards.paidSeats.label")}
            help={t("cards.paidSeats.help")}
            helpLabel={helpLabel(t("cards.paidSeats.label"))}
            lines={count(view.paidSeats)}
            empty=""
          />
        )}
        <MetricCard
          id="past-due"
          label={t("cards.pastDue.label")}
          help={t("cards.pastDue.help")}
          helpLabel={helpLabel(t("cards.pastDue.label"))}
          lines={count(view.counts.pastDue)}
          empty=""
        />
        <MetricCard
          id="cancel-scheduled"
          label={t("cards.cancelScheduled.label")}
          help={t("cards.cancelScheduled.help")}
          helpLabel={helpLabel(t("cards.cancelScheduled.label"))}
          lines={count(view.counts.cancelScheduled)}
          empty=""
        />
        <MetricCard
          id="new-paying"
          label={t("cards.newPaying.label")}
          help={t("cards.newPaying.help")}
          helpLabel={helpLabel(t("cards.newPaying.label"))}
          lines={count(newPayingCustomers(view))}
          empty=""
        />
        <MetricCard
          id="revenue"
          label={t("cards.revenue.label")}
          help={t("cards.revenue.help")}
          helpLabel={helpLabel(t("cards.revenue.label"))}
          lines={money(view.revenue)}
          empty={t("cards.noMoney")}
        />
        <MetricCard
          id="churn"
          label={t("cards.churn.label")}
          help={t("cards.churn.help")}
          helpLabel={helpLabel(t("cards.churn.label"))}
          lines={rate === null ? [] : [rate]}
          empty={t("cards.noData")}
          detail={
            rate === null
              ? t("cards.churn.count", { count: format.number(view.churned) })
              : t("cards.churn.rate", {
                  count: format.number(view.churned),
                  base: format.number(view.activeAtStart),
                })
          }
        />
        <MetricCard
          id="conversion"
          label={t("cards.conversion.label")}
          help={t("cards.conversion.help")}
          helpLabel={helpLabel(t("cards.conversion.label"))}
          lines={conversion === null ? [] : [conversion]}
          empty={t("cards.noData")}
          detail={t("cards.conversion.detail", {
            converted: format.number(view.trialsConverted),
            started: format.number(view.trialsStarted),
          })}
        />
      </div>
    );
  };

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs(HREF)}
      />
      <div className="flex w-full flex-col gap-6">
        <section aria-label={t("controls.rangeLabel")} className="flex flex-col gap-3">
          <nav aria-label={t("controls.rangeLabel")} className="flex flex-wrap items-center gap-2">
            {RANGE_PRESETS.filter((preset) => preset !== "custom").map((preset) => (
              <Link
                key={preset}
                href={metricsHref({ ...query, preset, invalidCustom: false })}
                className={chip(query.preset === preset)}
                aria-current={query.preset === preset ? "page" : undefined}
                data-testid={`range-${preset}`}
              >
                {t(`controls.preset.${preset}`)}
              </Link>
            ))}
            <span className={chip(query.preset === "custom")} data-testid="range-custom-label">
              {t("controls.preset.custom")}
            </span>
          </nav>
          <form
            method="get"
            action={HREF}
            className="flex flex-wrap items-end gap-3"
            data-testid="range-form"
          >
            <input type="hidden" name="range" value="custom" />
            {query.mrrPastDue === "exclude" ? (
              <input type="hidden" name="mrr" value="exclude" />
            ) : null}
            <label className="flex flex-col gap-1 text-[13px] text-muted">
              {t("controls.from")}
              <input
                type="date"
                name="from"
                defaultValue={query.from}
                required
                className="min-h-10 rounded-md border border-border bg-surface px-3 text-sm text-text"
              />
            </label>
            <label className="flex flex-col gap-1 text-[13px] text-muted">
              {t("controls.to")}
              <input
                type="date"
                name="to"
                defaultValue={query.to}
                required
                className="min-h-10 rounded-md border border-border bg-surface px-3 text-sm text-text"
              />
            </label>
            <Button type="submit" variant="secondary" data-testid="range-apply">
              {t("controls.apply")}
            </Button>
          </form>
          {query.invalidCustom ? (
            <InlineAlert tone="warning">
              <p className="m-0" data-testid="range-invalid">
                {t("controls.invalidCustom")}
              </p>
            </InlineAlert>
          ) : null}
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="text-muted">{t("controls.mrrToggle")}:</span>
            <Link
              href={metricsHref({
                ...query,
                mrrPastDue: query.mrrPastDue === "include" ? "exclude" : "include",
              })}
              className={chip(query.mrrPastDue === "include")}
              role="switch"
              aria-checked={query.mrrPastDue === "include"}
              data-testid="mrr-toggle"
            >
              {query.mrrPastDue === "include" ? t("controls.mrrOn") : t("controls.mrrOff")}
            </Link>
            <Button asChild variant="secondary" size="sm" className="ms-auto">
              <a href={csvHref} data-testid="metrics-csv">
                <Download aria-hidden="true" />
                {t("controls.export")}
              </a>
            </Button>
          </div>
        </section>
        {result.ok ? (
          <>
            <p className="m-0 text-[13px] text-muted" data-testid="metrics-range">
              {joinSentences(
                [
                  t("controls.rangeText", {
                    from: day(result.value.range.from),
                    to: day(new Date(Date.parse(result.value.range.to) - 1).toISOString()),
                  }),
                  t(`controls.countedBy.${result.value.countedBy}`),
                  t("controls.generated", {
                    date: format.dateTime(new Date(result.value.generatedAt), {
                      dateStyle: "medium",
                      timeStyle: "short",
                    }),
                  }),
                ],
                locale,
              )}
            </p>
            {cards(result.value)}
            <div className="grid gap-4 lg:grid-cols-2">
              <MonthsChart view={result.value} />
              <ReasonsChart view={result.value} />
            </div>
            <PlansChart view={result.value} />
          </>
        ) : (
          <LoadError />
        )}
      </div>
    </>
  );
}
