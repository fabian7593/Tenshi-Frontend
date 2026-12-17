"use client";

import { AlertTriangle, ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { cn } from "@/components/ui";
import { excessOf, fixHref, type PlanOver } from "../plan-fit-rules";
import { useMetricName } from "./use-metric-name";

/**
 * "This plan does not fit what you have now", one sentence per thing that is over, each with a link to the page where it
 * is fixed (Members, Invitations or Clients). Like Vercel and Atlassian: the move to a smaller plan waits until it fits.
 * `live`: it came back from an action (a `409 plan_over_limit`), so a screen reader hears it at once.
 */
export function OverNotice({
  planName,
  over,
  seats = null,
  live = false,
  className,
}: {
  planName: string;
  over: readonly PlanOver[];
  /** What does not fit is a number of SEATS the person chose: the words speak of seats, not of another plan. */
  seats?: number | null;
  live?: boolean;
  className?: string;
}) {
  const t = useTranslations("billing.over");
  const seatText = useTranslations("billing.seats.dialog");
  const metricName = useMetricName();
  const sentence = (item: PlanOver): string => {
    const values = {
      plan: planName,
      used: item.used,
      limit: item.limit,
      excess: excessOf(item),
    };
    if (item.metric === "members" && seats !== null) return seatText("over", { ...values, seats });
    if (item.metric === "members")
      return (item.invitations ?? 0) > 0
        ? t("membersInvited", { ...values, invitations: item.invitations ?? 0 })
        : t("members", values);
    if (item.metric === "client_workspaces") return t("clientWorkspaces", values);
    return t("other", { ...values, name: metricName(item.metric) });
  };
  return (
    <div
      role={live ? "alert" : undefined}
      data-testid="plan-over"
      className={cn(
        "flex items-start gap-3 rounded-md border border-warning/40 bg-warning/10 px-3.5 py-3 text-left text-sm",
        className,
      )}
    >
      <AlertTriangle className="mt-0.5 size-[18px] shrink-0 text-warning" aria-hidden="true" />
      <div className="flex min-w-0 flex-col gap-2 text-text">
        <p className="m-0 font-semibold">
          {seats === null ? t("title", { plan: planName }) : seatText("overTitle")}
        </p>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {over.map((item) => {
            const href = fixHref(item.metric);
            return (
              <li key={item.metric} data-metric={item.metric} className="flex flex-col gap-1">
                <span>{sentence(item)}</span>
                <span className="flex flex-wrap gap-x-4 gap-y-1">
                  {href === null ? null : (
                    <FixLink href={href}>
                      {item.metric === "members" ? t("toMembers") : t("toClients")}
                    </FixLink>
                  )}
                  {item.metric === "members" && (item.invitations ?? 0) > 0 ? (
                    <FixLink href="/org/invitations">{t("toInvitations")}</FixLink>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function FixLink({ href, children }: { href: string; children: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 font-medium text-text underline underline-offset-4 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {children}
      <ArrowRight className="size-3.5" aria-hidden="true" />
    </Link>
  );
}
