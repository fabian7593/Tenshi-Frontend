import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { EmptyState, InlineAlert, LoadError, PageHeader } from "@/components/ui";
import { ChartColumn } from "lucide-react";
import { fileAddress, markOf } from "@/lib/drawn-for";
import { hasModule } from "@/lib/session";
import { PlatformAiTabs } from "@/features/ai/server";
import { requireContext } from "@/features/auth/server";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { CustomersTable } from "./components/customers-table";
import { ModelsTable } from "./components/models-table";
import { PlatformCards } from "./components/platform-cards";
import { UsageChart } from "./components/usage-chart";
import { UsageControls } from "./components/usage-controls";
import { getMargins, getUsage } from "./dal/usage";
import { usageNames } from "./names";
import { PLATFORM_USAGE_HREF } from "./nav";
import { formatUsd } from "@/lib/i18n/currency";
import { byArea, everyDay, parseUsageQuery, usageHref, type UsageTotals } from "./rules";

/**
 * `/platform/ai/usage` (P17), only for the super admin: what the AI charged in credits, what the providers cost and what is
 * left, by customer and by model. Without the credits nothing is charged for the AI, so it shows the cost alone.
 */
export async function PlatformUsagePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { context } = await requireContext();
  if (!hasModule(context, "ai")) notFound();
  const access = await openPage(PLATFORM_USAGE_HREF);
  if (access === null) return <NoAccess />;
  const session = access.session;
  const credits = hasModule(context, "credits");
  // Nobody is chosen here: the use of one person is of their company
  const query = { ...parseUsageQuery(await searchParams, new Date()), person: null };
  const customer = context.tenancy === "multi" ? "organization" : "user";
  const [t, locale, names, days, purposes, customers, models, margins] = await Promise.all([
    getTranslations("aiUsage.platform"),
    getLocale(),
    usageNames(),
    getUsage(session, "platform", "day", query),
    getUsage(session, "platform", "purpose", query),
    getUsage(session, "platform", customer, query),
    getUsage(session, "platform", "model", query),
    credits ? getMargins(session) : null,
  ]);
  const price = margins?.ok === true ? margins.value.usdPerCredit : null;
  const range = { from: query.from, to: query.to };
  const measures = [t("cost"), ...(credits ? [t("credits")] : []), t("tokens")];
  // The charts count cents of a dollar with decimals: a local model costs 0 and a small use less than one
  const valuesOf = (totals: UsageTotals) => [
    Math.round((totals.costUsd ?? 0) * 10_000) / 10_000,
    ...(credits ? [totals.credits] : []),
    totals.tokens,
  ];
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        crumbs={await pageCrumbs(PLATFORM_USAGE_HREF)}
      />
      <PlatformAiTabs />
      <div className="flex flex-col gap-5">
        <UsageControls
          base={PLATFORM_USAGE_HREF}
          query={query}
          person={null}
          csvHref={fileAddress(usageHref(`${PLATFORM_USAGE_HREF}/csv`, query), markOf(session))}
        />
        {!days.ok || !purposes.ok || !customers.ok || !models.ok ? (
          <LoadError />
        ) : (
          <>
            {credits && margins?.ok === true && price === null ? (
              <InlineAlert tone="info">{t("noPrice")}</InlineAlert>
            ) : null}
            {days.value.totals.requests === 0 ? (
              <EmptyState icon={ChartColumn} title={t("emptyTitle")} description={t("emptyBody")} />
            ) : (
              <>
                <PlatformCards totals={days.value.totals} price={price} credits={credits} />
                <div className="grid gap-4 lg:grid-cols-2">
                  <UsageChart
                    testId="platform-days"
                    title={t("daysChart")}
                    group={t("day")}
                    measures={measures}
                    range={range}
                    byDay
                    rows={everyDay(days.value.rows, query.from, query.to).map((day) => ({
                      name: day.day,
                      values: valuesOf(day),
                    }))}
                  />
                  <UsageChart
                    testId="platform-areas"
                    title={t("areasChart")}
                    group={t("area")}
                    measures={[...measures].reverse()}
                    range={range}
                    rows={byArea(purposes.value.rows, "tokens").map((row) => ({
                      name: names.area(row.area),
                      values: valuesOf(row).reverse(),
                    }))}
                  />
                </div>
                <CustomersTable
                  rows={customers.value.rows}
                  companies={customer === "organization"}
                  price={price}
                  credits={credits}
                />
              </>
            )}
            <ModelsTable
              used={models.value.rows}
              margins={margins?.ok === true ? margins.value : null}
              minText={
                margins?.ok === true
                  ? t("models.hint", {
                      percent: margins.value.minPercent,
                      price: price === null ? "—" : formatUsd(price, locale),
                    })
                  : t("models.hintPlain")
              }
            />
          </>
        )}
      </div>
    </>
  );
}
