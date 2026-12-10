import { getFormatter, getTranslations } from "next-intl/server";
import { StatCard } from "@/components/ui";
import { workingClients } from "../rules";
import type { ClientTotals } from "../schemas";

/**
 * Cards over every space of the agency, not only the page on screen: how many there are, how many are active, paused or
 * suspended, how many people work in them, and how many are on each plan.
 */
export async function ClientsOverview({ totals }: { totals: ClientTotals }) {
  const [t, format] = await Promise.all([getTranslations("agency.overview"), getFormatter()]);
  const number = (value: number) => format.number(value);
  return (
    <section aria-label={t("title")} className="flex flex-col gap-3" data-testid="clients-overview">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatCard label={t("clients")} value={number(totals.clients)} />
        <StatCard label={t("active")} value={number(workingClients(totals))} />
        <StatCard label={t("paused")} value={number(totals.paused)} />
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
