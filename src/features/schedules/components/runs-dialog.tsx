"use client";

import { useTranslations } from "next-intl";
import { use, Suspense } from "react";
import { Dialog, InlineAlert, Skeleton } from "@/components/ui";
import type { Answer } from "../actions/schedules";
import type { RunView, ScheduleView } from "../rules";
import { useScheduleError } from "../use-schedule-text";
import { RunLine } from "./run-line";

/** The last times of a schedule, the newest first. */
export function RunsDialog({
  schedule,
  runs,
  credits,
  onClose,
}: {
  schedule: ScheduleView;
  runs: Promise<Answer<RunView[]>>;
  credits: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("schedules.history");
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("title")}
      description={schedule.title}
      className="max-w-xl"
    >
      <Suspense
        fallback={
          <div className="flex flex-col gap-3" aria-busy="true">
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-6 w-3/4" />
          </div>
        }
      >
        <Runs schedule={schedule} runs={runs} credits={credits} />
      </Suspense>
    </Dialog>
  );
}

function Runs({
  schedule,
  runs,
  credits,
}: {
  schedule: ScheduleView;
  runs: Promise<Answer<RunView[]>>;
  credits: boolean;
}) {
  const t = useTranslations("schedules.history");
  const errorText = useScheduleError();
  const answer = use(runs);
  if (answer.ok !== true) return <InlineAlert tone="danger">{errorText(answer.view)}</InlineAlert>;
  if (answer.value.length === 0) return <p className="m-0 text-sm text-muted">{t("empty")}</p>;
  return (
    <ol
      className="m-0 flex list-none flex-col divide-y divide-border p-0"
      data-testid="schedule-runs"
    >
      {answer.value.map((run) => (
        <li key={run.id} className="py-3">
          <RunLine run={run} kind={schedule.kind} timeZone={schedule.timeZone} credits={credits} />
        </li>
      ))}
    </ol>
  );
}
