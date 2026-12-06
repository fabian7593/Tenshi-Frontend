"use client";

import { LifeBuoy } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge, EmptyState } from "@/components/ui";
import { visitMinutes } from "../console-rules";
import type { SupportVisitRow } from "../dal/console";

/**
 * The visits of the platform to this company: who (the name, never the email), when, how long, the mode and the
 * reason they gave. A short text says what a visit is, so an empty list still teaches something. Dates are written in
 * the browser, in its time zone.
 */
export function SupportVisits({
  rows,
  total,
  now,
}: {
  rows: readonly SupportVisitRow[];
  total: number;
  /** The time the page was made (epoch milliseconds), to tell a visit in progress from one that ran out. */
  now: number;
}) {
  const t = useTranslations("organizations.support.visits");
  const format = useFormatter();
  if (rows.length === 0)
    return <EmptyState icon={LifeBuoy} title={t("emptyTitle")} description={t("emptyBody")} />;
  return (
    <div className="flex flex-col gap-3">
      <ul className="m-0 flex list-none flex-col gap-3 p-0" data-testid="support-visits">
        {rows.map((visit) => (
          <li
            key={visit.id}
            data-testid="support-visit"
            className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <b className="min-w-0 break-words">{visit.userName ?? t("unnamed")}</b>
              <Badge tone={visit.mode === "write" ? "warning" : "neutral"}>
                {t(`mode.${visit.mode}`)}
              </Badge>
              <span className="text-[13px] text-muted" suppressHydrationWarning>
                {format.dateTime(new Date(visit.startedAt), {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
                {" · "}
                {visit.endedAt === null && Date.parse(visit.endsAt) > now
                  ? t("inProgress")
                  : t("minutes", {
                      count: visitMinutes(visit.startedAt, visit.endedAt, visit.endsAt),
                    })}
              </span>
            </div>
            <p className="m-0 break-words text-sm">{visit.reason}</p>
          </li>
        ))}
      </ul>
      {total > rows.length ? (
        <p className="m-0 text-xs text-muted">{t("latest", { count: rows.length })}</p>
      ) : null}
    </div>
  );
}
