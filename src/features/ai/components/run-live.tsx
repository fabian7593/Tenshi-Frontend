"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CopyButton,
  InlineAlert,
  Progress,
  toast,
} from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { cancelRunAction, retryRunAction, type RunState as ActionState } from "../actions/agents";
import { capShare, hasEnded, liveCredits, type RunView } from "../agents-rules";
import type { WebSource } from "../knowledge-rules";
import { AnswerText } from "./answer-text";
import { NothingChanged } from "./chat-tools";
import { RunDecision } from "./run-decision";
import { useRunState } from "./run-list";
import { RunSteps } from "./run-steps";
import { useRunErrorText } from "./run-texts";
import { useRunStream } from "./use-run-stream";

/**
 * P12: one run live. The title, its state and the credits of its cap; each step with what it did and its credits. When
 * it waits: an approval shows exactly what it will do (the tool and its arguments) with "Approve", "Ask for
 * changes" and "Reject"; a question, a box to answer; the cap, "Go on with N more" or "Finish here". "Cancel run" ends it with what
 * it did. At the end, the result with "Copy"; a failed run says why and offers "Retry".
 */
export function RunLive({
  initial,
  maxCredits,
  webSource,
  canDecide,
}: {
  initial: RunView;
  maxCredits: number;
  /** Where the search of the web of this app looks: the whole web, or only Wikipedia. */
  webSource: WebSource;
  canDecide: boolean;
}) {
  const t = useTranslations("ai.runs.live");
  const tr = useTranslations("ai.runs");
  const kinds = useTranslations("ai.chat.knowledge.kind");
  const format = useFormatter();
  const errors = useErrorText();
  const runErrors = useRunErrorText();
  const stateOf = useRunState();
  const { run, take, steps, reconnecting } = useRunStream(initial);
  const [pending, start] = useTransition();
  const [failure, setFailure] = useState<ErrorView | null>(null);

  const credits = liveCredits(run, steps);
  const share = capShare(credits, run.maxCredits);
  const state = stateOf(run);
  const ended = hasEnded(run);

  const act = (work: () => Promise<ActionState>, done?: () => void) => {
    setFailure(null);
    start(async () => {
      const result = await work();
      if (result.ok === true) {
        take(result.run);
        done?.();
        return;
      }
      setFailure(result.view);
      toast({ title: runErrors(result.view) ?? errors.text(result.view), tone: "danger" });
    });
  };

  return (
    <div className="flex flex-col gap-4" data-testid="ai-run">
      <Card>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={state.tone} data-testid="ai-run-state">
              {state.label}
            </Badge>
            <span className="text-sm text-muted tabular-nums" data-testid="ai-run-credits">
              {run.maxCredits === null
                ? t("creditsUsed", { credits })
                : t("capUsed", {
                    credits: format.number(credits),
                    cap: format.number(run.maxCredits),
                  })}
            </span>
          </div>
          {share === null ? null : (
            <Progress
              label={t("capLabel")}
              value={Math.round(share * 100)}
              tone={share >= 1 ? "danger" : share >= 0.8 ? "warning" : "accent"}
            />
          )}
          {run.knowledge === null || run.knowledge.length === 0 ? null : (
            <p className="m-0 text-sm text-muted" data-testid="ai-run-uses">
              {t("uses", {
                kinds: format.list(
                  run.knowledge.map((kind) =>
                    kind === "web" && webSource === "wikipedia"
                      ? kinds("web.titleWikipedia")
                      : kinds(`${kind}.title`),
                  ),
                ),
              })}
            </p>
          )}
          {reconnecting ? (
            <p className="m-0 text-sm text-muted" role="status">
              {t("reconnecting")}
            </p>
          ) : null}
          {run.cancelRequested && !ended ? (
            <p className="m-0 text-sm text-muted">{t("cancelRequested")}</p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-2">
          <h2 className="m-0 text-base font-semibold">{t("steps")}</h2>
          {steps.length === 0 ? (
            <p className="m-0 text-sm text-muted">{t("starting")}</p>
          ) : (
            <RunSteps steps={steps} webSource={webSource} />
          )}
        </CardContent>
      </Card>

      {run.status === "paused" && canDecide ? (
        <RunDecision run={run} maxCredits={maxCredits} pending={pending} act={act} />
      ) : null}

      {failure === null ? null : (
        <InlineAlert tone="danger">{runErrors(failure) ?? errors.text(failure)}</InlineAlert>
      )}

      {run.status === "completed" && run.output !== null ? (
        <Card data-testid="ai-run-result">
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="m-0 text-base font-semibold">
                {run.isPartial ? t("partial") : t("result")}
              </h2>
              {run.closeReason === "canceled" ? <Badge>{t("canceled")}</Badge> : null}
              {run.closeReason === "out_of_bounds" ? <Badge>{t("outOfBounds")}</Badge> : null}
              {run.closeReason === "closed" ? <Badge>{t("closed")}</Badge> : null}
              <CopyButton
                value={run.output}
                label={t("copy")}
                copiedLabel={t("copied")}
                className="ms-auto"
              />
            </div>
            {/* The Markdown a model writes (lists, bold), drawn as the chat draws it: never as HTML */}
            <div className="text-sm [overflow-wrap:anywhere]" data-testid="ai-run-output">
              <AnswerText text={run.output} />
            </div>
            {run.closeReason === "unconfirmed" ? <NothingChanged /> : null}
          </CardContent>
        </Card>
      ) : null}

      {run.status === "failed" ? (
        <Card data-testid="ai-run-failed">
          <CardContent className="flex flex-col gap-3">
            <h2 className="m-0 text-base font-semibold">{t("failed")}</h2>
            <p className="m-0 text-sm text-danger [overflow-wrap:anywhere]">
              {run.error === null ? tr("failedPlain") : run.error}
            </p>
            {canDecide ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="primary"
                  loading={pending}
                  onClick={() => {
                    act(() => retryRunAction(run.id));
                  }}
                  data-testid="ai-run-retry"
                >
                  {tr("retry")}
                </Button>
                <span className="text-sm text-muted">{tr("retryHint")}</span>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {!ended && canDecide && !run.cancelRequested ? (
        <div>
          <Button
            variant="ghost"
            disabled={pending}
            onClick={() => {
              act(() => cancelRunAction(run.id));
            }}
            data-testid="ai-run-cancel"
          >
            {t("cancel")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
