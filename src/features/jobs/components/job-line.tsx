"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, ConfirmDialog, DescriptionList, toast } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { changeJobAction } from "../actions/jobs";
import type { JobView } from "../dal/jobs";
import { canCancel, canRetry, knownType, typeTitle } from "../rules";
import { TaskLine } from "./task-line";

/** A job of the platform for the super admin: the task in words, who started it and where, Retry or Cancel. */
export function JobLine({ job, mayChange }: { job: JobView; mayChange: boolean }) {
  const t = useTranslations("jobs.admin");
  const typeWords = useTranslations("jobs.type");
  const errors = useErrorText();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [canceling, setCanceling] = useState(false);

  const change = (action: "retry" | "cancel") => {
    startTransition(async () => {
      const answer = await changeJobAction(job.id, action);
      setCanceling(false);
      if (answer.ok === true) {
        toast({ tone: "success", title: t(action === "retry" ? "retried" : "canceled") });
        router.refresh();
      } else
        toast({ tone: "danger", title: t("changeFailed"), description: errors.text(answer.view) });
    });
  };

  const known = knownType(job.type);
  const title = known === null ? typeTitle(job.type) : typeWords(known);

  const who =
    job.startedBy === null
      ? t("bySystem")
      : job.organization === null
        ? t("by", { name: job.startedBy })
        : t("byIn", { name: job.startedBy, company: job.organization });

  // The person who may run it again reads what to do, not "ask for help"
  const reason = job.reason ?? t(known === "webhook_deliver" ? "failedWebhook" : "failed");
  const task = job.title === null && job.kind === "task" ? { ...job, title } : job;
  return (
    <TaskLine task={{ ...task, reason }}>
      <span>{who}</span>
      <div className="flex w-full flex-col gap-2">
        {mayChange && (canRetry(job.status) || canCancel(job.status)) ? (
          <div className="flex flex-wrap gap-2">
            {canRetry(job.status) ? (
              <Button
                size="sm"
                variant="secondary"
                loading={pending}
                onClick={() => {
                  change("retry");
                }}
              >
                {t("retry")}
              </Button>
            ) : null}
            {canCancel(job.status) ? (
              <Button
                size="sm"
                variant="ghost"
                disabled={pending}
                onClick={() => {
                  setCanceling(true);
                }}
              >
                {t("cancel")}
              </Button>
            ) : null}
          </div>
        ) : null}
        {/* Folded as a line of text, like the other technical details: a box on every task made the list heavy */}
        <details className="text-[13px]" data-testid="job-technical">
          <summary className="cursor-pointer font-medium text-muted">{t("technical")}</summary>
          <DescriptionList
            className="mt-2"
            items={[
              { label: t("type"), value: job.type },
              { label: t("queue"), value: job.queue },
              {
                label: t("attempts"),
                value: t("attemptsOf", { done: job.attempts, max: job.maxAttempts }),
              },
              { label: t("lastError"), value: job.lastError ?? t("noError") },
            ]}
          />
        </details>
      </div>
      <ConfirmDialog
        open={canceling}
        onOpenChange={setCanceling}
        title={t("cancelTitle")}
        description={t("cancelBody")}
        confirmLabel={t("cancelConfirm")}
        cancelLabel={t("cancelKeep")}
        confirmVariant="danger"
        pending={pending}
        onConfirm={() => {
          change("cancel");
        }}
      />
    </TaskLine>
  );
}
