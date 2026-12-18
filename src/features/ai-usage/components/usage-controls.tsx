import { Download, X } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Button, InlineAlert } from "@/components/ui";
import { cn } from "@/components/ui/cn";
import Link from "@/components/ui/link";
import { USAGE_PERIODS, usageHref, type UsageQuery } from "../rules";

const DATE_INPUT =
  "min-h-10 rounded-md border border-border bg-surface px-3 text-sm text-text focus-visible:outline-2 focus-visible:outline-accent";

/** The period of a page of the use (its address keeps it), whose use it is, and the file to open in a spreadsheet. */
export async function UsageControls({
  base,
  query,
  person,
  csvHref,
}: {
  base: string;
  query: UsageQuery;
  /** The name of the only person shown; `null`: everybody. */
  person: string | null;
  csvHref: string;
}) {
  const t = await getTranslations("aiUsage.controls");
  return (
    <section aria-label={t("label")} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {USAGE_PERIODS.map((period) => (
          <Link
            key={period}
            href={usageHref(base, { ...query, period })}
            aria-current={query.period === period ? "true" : undefined}
            className={cn(
              "inline-flex min-h-10 items-center rounded-full border px-3.5 text-[13px] font-medium",
              query.period === period
                ? "border-accent bg-accent-soft text-text"
                : "border-border bg-surface text-muted hover:bg-surface-hover",
            )}
          >
            {t(`period.${period}`)}
          </Link>
        ))}
        <Button asChild variant="secondary" size="sm" className="sm:ms-auto">
          <a href={csvHref} data-testid="usage-csv">
            <Download aria-hidden="true" />
            {t("export")}
          </a>
        </Button>
      </div>
      {query.period === "custom" ? (
        <form action={base} method="get" className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="period" value="custom" />
          {query.person === null ? null : (
            <input type="hidden" name="person" value={query.person} />
          )}
          {(["from", "to"] as const).map((end) => (
            <label key={end} className="flex flex-col gap-1 text-[13px] text-muted">
              {t(end)}
              <input
                type="date"
                name={end}
                defaultValue={query[end]}
                required
                className={DATE_INPUT}
              />
            </label>
          ))}
          <Button type="submit" variant="secondary">
            {t("apply")}
          </Button>
        </form>
      ) : null}
      {query.invalid ? <InlineAlert tone="warning">{t("invalid")}</InlineAlert> : null}
      {person === null ? null : (
        <p className="m-0 flex flex-wrap items-center gap-2 text-sm">
          {t("onlyPerson", { name: person })}
          <Link
            href={usageHref(base, { ...query, person: null })}
            className="inline-flex min-h-10 items-center gap-1 text-accent hover:underline"
          >
            <X aria-hidden="true" className="size-4" />
            {t("everybody")}
          </Link>
        </p>
      )}
    </section>
  );
}
