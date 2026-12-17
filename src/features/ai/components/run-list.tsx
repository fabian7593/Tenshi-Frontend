"use client";

import { useState, useTransition } from "react";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { Badge, Button, Card, CardContent, toast } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { retryRunAction } from "../actions/agents";
import { CHAT_RUN, titleOf, type AgentView, type RunView } from "../agents-rules";
import { useRunErrorText } from "./run-texts";

type Tone = "neutral" | "accent" | "success" | "warning" | "danger";

/** The state of a run in words, with its tone: a finished one says how it ended, a paused one what it waits for. */
export function useRunState() {
  const t = useTranslations("ai.runs");
  return (
    run: Pick<RunView, "status" | "closeReason" | "pause">,
  ): { label: string; tone: Tone } => {
    if (run.status === "failed") return { label: t("state.failed"), tone: "danger" };
    if (run.status === "paused")
      return {
        label: run.pause === null ? t("state.waiting") : t(`waiting.${run.pause.reason}`),
        tone: "warning",
      };
    if (run.status === "completed") {
      if (run.closeReason === "canceled") return { label: t("state.canceled"), tone: "neutral" };
      if (run.closeReason === "out_of_bounds")
        return { label: t("state.outOfBounds"), tone: "neutral" };
      if (run.closeReason === "closed") return { label: t("state.closed"), tone: "neutral" };
      return { label: t("state.done"), tone: "success" };
    }
    return { label: t("state.working"), tone: "accent" };
  };
}

/**
 * P13: the runs of the person, the ones that wait for them first. Each says its agent, its state, its credits and when
 * it started; a failed one says why and offers "Retry", which does not charge again what was done.
 */
export function RunList({
  rows,
  agents,
  canRetry,
}: {
  rows: readonly RunView[];
  agents: readonly AgentView[];
  canRetry: boolean;
}) {
  const t = useTranslations("ai.runs");
  const format = useFormatter();
  const stateOf = useRunState();
  const runErrors = useRunErrorText();
  const errors = useErrorText();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const retry = (id: string) => {
    setBusy(id);
    start(async () => {
      const result = await retryRunAction(id);
      setBusy(null);
      if (result.ok === true) {
        router.push(`/ai/runs/${encodeURIComponent(id)}`);
        return;
      }
      toast({ title: runErrors(result.view) ?? errors.text(result.view), tone: "danger" });
    });
  };

  return (
    <Card>
      <CardContent>
        <ol
          className="m-0 flex list-none flex-col divide-y divide-border p-0"
          aria-label={t("caption")}
          data-testid="ai-runs"
        >
          {rows.map((run) => {
            const title =
              run.name === CHAT_RUN ? t("fromChat") : (titleOf(run.name, agents) ?? t("gone"));
            const state = stateOf(run);
            return (
              <li
                key={run.id}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 text-sm"
                data-testid={`ai-run-${run.id}`}
              >
                <Link
                  href={`/ai/runs/${encodeURIComponent(run.id)}`}
                  className="min-w-0 font-medium [overflow-wrap:anywhere]"
                  aria-label={t("open", { title })}
                >
                  {title}
                </Link>
                <Badge tone={state.tone}>{state.label}</Badge>
                <span className="text-muted tabular-nums">
                  <span className="sr-only">{t("columns.credits")}: </span>
                  {t("live.creditsUsed", { credits: run.credits })}
                </span>
                <span className="text-muted tabular-nums">
                  <span className="sr-only">{t("columns.started")}: </span>
                  {format.dateTime(new Date(run.createdDate), {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </span>
                {run.status === "failed" ? (
                  <span className="flex w-full flex-wrap items-center gap-2">
                    <span className="text-danger [overflow-wrap:anywhere]">
                      {run.error === null
                        ? t("failedPlain")
                        : t("failedBecause", { error: run.error })}
                    </span>
                    {canRetry ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={pending && busy === run.id}
                        disabled={pending}
                        onClick={() => {
                          retry(run.id);
                        }}
                        title={t("retryHint")}
                        data-testid={`ai-run-retry-${run.id}`}
                      >
                        {t("retry")}
                      </Button>
                    ) : null}
                  </span>
                ) : null}
              </li>
            );
          })}
        </ol>
      </CardContent>
    </Card>
  );
}
