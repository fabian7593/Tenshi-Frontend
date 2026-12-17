"use client";

import Link from "@/components/ui/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Badge, Button, Card, CardContent, InlineAlert } from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { retryRunAction, type RunState as ActionState } from "../actions/agents";
import { CAP_LIMIT, hasEnded, type RunView } from "../agents-rules";
import { RunDecision } from "./run-decision";
import { useRunState } from "./run-list";
import { RunSteps } from "./run-steps";
import { useRunErrorText } from "./run-texts";
import { useRunStream } from "./use-run-stream";

/**
 * P16, a run inside the conversation (5b): a change the AI wants to make in the app waits here with exactly what it will
 * do, "Approve", "Ask for changes" and "Reject". It is the same run as in the page of the runs, so it may be decided in either place. After
 * the decision its steps come live, and [onEnded] reads its answer into the conversation. One that ended is one line.
 */
export function ChatRun({
  initial,
  canDecide,
  onEnded,
}: {
  initial: RunView;
  canDecide: boolean;
  onEnded: () => void;
}) {
  const t = useTranslations("ai.chat.run");
  const tr = useTranslations("ai.runs");
  const errors = useErrorText();
  const runErrors = useRunErrorText();
  const stateOf = useRunState();
  const { run, take, steps, reconnecting } = useRunStream(initial);
  const [pending, start] = useTransition();
  const [failure, setFailure] = useState<ErrorView | null>(null);
  const ended = hasEnded(run);

  // The answer of a run that ends while it is on screen is in the conversation: it is read once
  const told = useRef(hasEnded(initial));
  const tell = useRef(onEnded);
  useEffect(() => {
    tell.current = onEnded;
  }, [onEnded]);
  useEffect(() => {
    if (!ended) told.current = false;
    else if (!told.current) {
      told.current = true;
      tell.current();
    }
  }, [ended]);

  const act = (work: () => Promise<ActionState>, done?: () => void) => {
    setFailure(null);
    start(async () => {
      const result = await work();
      if (result.ok === true) {
        take(result.run);
        done?.();
      } else setFailure(result.view);
    });
  };
  const state = stateOf(run);
  const link = (
    <Link
      href={`/ai/runs/${encodeURIComponent(run.id)}`}
      className="text-sm text-accent underline"
      data-testid="chat-run-open"
    >
      {t("open")}
    </Link>
  );
  const line = (
    <div className="flex flex-wrap items-center gap-2">
      <Badge tone={state.tone} data-testid="chat-run-state">
        {state.label}
      </Badge>
      {link}
    </div>
  );

  return (
    <div className="flex flex-col gap-2" data-testid="chat-run">
      {run.status === "paused" && canDecide ? (
        <>
          <RunDecision run={run} maxCredits={CAP_LIMIT} pending={pending} act={act} />
          <div>{link}</div>
        </>
      ) : ended || run.status === "paused" ? (
        line
      ) : (
        <Card>
          <CardContent className="flex flex-col gap-2">
            {line}
            {reconnecting ? (
              <p className="m-0 text-sm text-muted" role="status">
                {tr("live.reconnecting")}
              </p>
            ) : null}
            {steps.length === 0 ? null : <RunSteps steps={steps} />}
          </CardContent>
        </Card>
      )}
      {run.status === "failed" ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="m-0 text-sm text-danger [overflow-wrap:anywhere]">
            {run.error ?? tr("failedPlain")}
          </p>
          {canDecide ? (
            <Button
              variant="secondary"
              size="sm"
              loading={pending}
              title={tr("retryHint")}
              onClick={() => {
                act(() => retryRunAction(run.id));
              }}
              data-testid="chat-run-retry"
            >
              {tr("retry")}
            </Button>
          ) : null}
        </div>
      ) : null}
      {failure === null ? null : (
        <InlineAlert tone="danger">{runErrors(failure) ?? errors.text(failure)}</InlineAlert>
      )}
    </div>
  );
}

/** The card of a run in a conversation of another person: only that it asked to do something in the app. */
export function ChatRunOfAnother() {
  const t = useTranslations("ai.chat.run");
  return (
    <p className="m-0 text-sm text-muted" data-testid="chat-run-other">
      {t("ofAnother")}
    </p>
  );
}
