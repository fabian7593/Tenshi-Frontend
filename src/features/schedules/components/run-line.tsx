"use client";

import Link from "@/components/ui/link";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui";
import type { RunStatus, RunView } from "../rules";
import { useMoment } from "@/lib/i18n/use-moment";

const TONES: Record<RunStatus, "neutral" | "accent" | "success" | "warning" | "danger"> = {
  queued: "neutral",
  running: "accent",
  done: "success",
  waiting: "warning",
  failed: "danger",
  skipped: "neutral",
};

/**
 * One time of a schedule: how it went, when (on the clock of the person, who lived it: the hour of a schedule written for
 * another city is said beside its next time), why not when it did not go well, and what it left to open.
 */
export function RunLine({
  run,
  kind,
  credits,
}: {
  run: RunView;
  kind: string;
  /** Says what it spent. */
  credits: boolean;
}) {
  const t = useTranslations("schedules.run");
  const moment = useMoment();
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <Badge tone={TONES[run.status]} data-testid="schedule-run-status">
        {t(`status.${run.status}`)}
      </Badge>
      <span className="text-muted tabular-nums">
        {moment(run.at, { dateStyle: "medium", timeStyle: "short" })}
      </span>
      {credits && run.credits > 0 ? (
        <span className="text-muted tabular-nums">{t("credits", { count: run.credits })}</span>
      ) : null}
      {run.byHand ? <span className="text-muted">{t("byHand")}</span> : null}
      {run.link === null ? null : (
        <Link href={run.link} className="font-medium">
          {run.status === "waiting"
            ? t("review")
            : t(kind === "dashboard" ? "openDashboard" : kind === "task" ? "openChat" : "open")}
        </Link>
      )}
      {run.reason === null ? null : (
        <p className="m-0 w-full text-muted">{t(`reason.${run.reason}`)}</p>
      )}
    </div>
  );
}
