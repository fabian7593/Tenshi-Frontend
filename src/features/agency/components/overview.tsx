import { getFormatter, getTranslations } from "next-intl/server";
import { StatCard } from "@/components/ui";
import type { ClientTotals } from "../schemas";

/**
 * Cards over every space of the agency, not only the page on screen: how many there are, how many are active, paused or
 * suspended, how many people work in them, and how many are on each plan. Each space is in exactly one number of the
 * backend's `by_status` (a paused one never counts as active), so the cards write the numbers as they come.
 */
export async function ClientsOverview({ totals }: { totals: ClientTotals }) {
  const [t, format] = await Promise.all([getTranslations("agency.overview"), getFormatter()]);
  const number = (value: number) => format.number(value);
  return (
    <section aria-label={t("title")} className="flex flex-col gap-3" data-testid="clients-overview">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatCard label={t("clients")} value={number(totals.clients)} />
        <StatCard label={t("active")} value={number(totals.byStatus.active ?? 0)} />
        <StatCard label={t("paused")} value={number(totals.byStatus.paused ?? 0)} />
        <StatCard label={t("suspended")} value={number(totals.byStatus.suspended ?? 0)} />
        <StatCard label={t("members")} value={number(totals.members)} />
      </div>
      {totals.byPlan.length === 0 ? null : (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
          <span className="font-medium text-text">{t("byPlan")}</span>
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {totals.byPlan.map((item) => (
              <li
                key={item.code ?? "none"}
                className="rounded-full border border-border bg-surface px-3 py-1"
              >
                {item.name ?? item.code ?? t("noPlan")}: {number(item.count)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
