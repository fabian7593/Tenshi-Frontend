"use client";

import { Download } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui";
import { useFileAddress } from "@/lib/drawn-for/use-file-address";
import type { TaskView } from "../dal/jobs";
import { TONES } from "../rules";

/**
 * One task in words: what it is, its state, what it gave ("120 added, 3 with errors") or why it failed, and when. The
 * rows with errors of an import download from here. [children]: more of the line (who started it, the actions).
 */
export function TaskLine({ task, children }: { task: TaskView; children?: ReactNode }) {
  const t = useTranslations("jobs");
  const fileOf = useFileAddress();
  const format = useFormatter();
  const when = task.finishedAt ?? task.createdAt;
  const added = task.result?.added ?? null;
  const failed = task.result?.failed ?? null;
  return (
    <li className="flex flex-col gap-2 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0 truncate font-medium" title={task.title ?? undefined}>
          {task.title === null
            ? t(`kind.${task.kind}`)
            : t("titled", { kind: t(`kind.${task.kind}`), title: task.title })}
        </span>
        <Badge tone={TONES[task.state]}>{t(`state.${task.state}`)}</Badge>
      </div>
      {task.state === "waiting" && task.retrying ? (
        <p className="text-[13px] text-muted">{t("retrying")}</p>
      ) : null}
      {task.state === "done" && added !== null ? (
        <p className="text-sm">{t("result", { added, failed: failed ?? 0 })}</p>
      ) : null}
      {task.state === "failed" ? (
        <p className="text-sm text-danger">{task.reason ?? t("failedNoReason")}</p>
      ) : null}
      {task.importId !== null && (failed ?? 0) > 0 ? (
        <a
          href={fileOf(`/imports/${String(task.importId)}/errors`)}
          download
          className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-semibold text-accent underline-offset-2 hover:underline"
        >
          <Download className="size-4" aria-hidden />
          {t("downloadErrors")}
        </a>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-muted">
        <span>
          {when === null
            ? null
            : format.dateTime(new Date(when), { dateStyle: "medium", timeStyle: "short" })}
        </span>
        {children}
      </div>
    </li>
  );
}
