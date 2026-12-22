"use client";

import { useState } from "react";
import Link from "@/components/ui/link";
import { useFormatter, useTranslations } from "next-intl";
import { Button, Card, CardContent, Field, Textarea } from "@/components/ui";
import { useHelp } from "@/lib/i18n/use-help";
import { closeRunAction, continueRunAction, type RunState as ActionState } from "../actions/agents";
import {
  ANSWER_MAX,
  nextCap,
  pendingCallOf,
  questionOf,
  runCapOf,
  type RunView,
} from "../agents-rules";
import { RunApproval } from "./run-approval";

/**
 * What a paused run waits for, with its buttons: an approval shows exactly what it will do (`RunApproval`); a question, a box to answer; the cap of the run, "Go on with N more" or
 * "Finish here"; any other pause (credits, a limit, a run that stopped working), "Go on" or "Finish here".
 */
export function RunDecision({
  run,
  maxCredits,
  pending,
  act,
}: {
  run: RunView;
  maxCredits: number;
  pending: boolean;
  act: (work: () => Promise<ActionState>, done?: () => void) => void;
}) {
  const t = useTranslations("ai.runs.live");
  const help = useHelp("ai.help");
  const format = useFormatter();
  const [answer, setAnswer] = useState("");
  const call = pendingCallOf(run.pause);
  const question = questionOf(run.pause);
  const atCap = runCapOf(run.pause);
  const more = atCap === null ? null : nextCap(atCap.used, atCap.cap, maxCredits, atCap.needed);
  // The next step holds more than what is left of the cap: it says so, so the pause before using anything makes sense
  const short = atCap !== null && atCap.needed !== null && atCap.used + atCap.needed > atCap.cap;

  return (
    <Card data-testid="ai-run-decision">
      <CardContent className="flex flex-col gap-3">
        {call !== null ? (
          <RunApproval runId={run.id} call={call} pending={pending} act={act} />
        ) : question !== null ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (answer.trim() === "") return;
              act(
                () => continueRunAction(run.id, { answer: answer.trim() }),
                () => {
                  setAnswer("");
                },
              );
            }}
          >
            <h2 className="m-0 text-base font-semibold">{t("question.title")}</h2>
            <p className="m-0 text-sm [overflow-wrap:anywhere]">{question}</p>
            <Field label={t("question.answer")} {...help("answer", t("question.answer"))} required>
              {(control) => (
                <Textarea
                  {...control}
                  rows={3}
                  maxLength={ANSWER_MAX}
                  value={answer}
                  onChange={(event) => {
                    setAnswer(event.target.value);
                  }}
                  data-testid="ai-run-answer"
                />
              )}
            </Field>
            <div>
              <Button type="submit" variant="primary" loading={pending} data-testid="ai-run-send">
                {t("question.send")}
              </Button>
            </div>
          </form>
        ) : (
          <>
            <h2 className="m-0 text-base font-semibold">
              {atCap !== null
                ? t("cap.title")
                : run.pause?.reason === "stalled"
                  ? t("stalled.title")
                  : run.pause?.reason === "limit"
                    ? t("limit.title")
                    : t("budget.title")}
            </h2>
            <p className="m-0 text-sm text-muted">
              {atCap !== null
                ? `${t("cap.text", { used: format.number(atCap.used), cap: format.number(atCap.cap) })}${
                    short && atCap.needed !== null
                      ? ` ${t("cap.needs", { needed: format.number(atCap.needed) })}`
                      : ""
                  }`
                : run.pause?.reason === "stalled"
                  ? t("stalled.text")
                  : run.pause?.reason === "limit"
                    ? t("limit.text")
                    : t("budget.text")}
            </p>
            <div className="flex flex-wrap gap-2">
              {atCap !== null ? (
                more === null ? null : (
                  <Button
                    variant="primary"
                    loading={pending}
                    onClick={() => {
                      act(() => continueRunAction(run.id, { max_credits: more.cap }));
                    }}
                    data-testid="ai-run-more"
                  >
                    {t("cap.more", { more: format.number(more.more) })}
                  </Button>
                )
              ) : (
                <Button
                  variant="primary"
                  loading={pending}
                  onClick={() => {
                    act(() => continueRunAction(run.id, {}));
                  }}
                  data-testid="ai-run-continue"
                >
                  {t("continue")}
                </Button>
              )}
              <Button
                variant="secondary"
                disabled={pending}
                onClick={() => {
                  act(() => closeRunAction(run.id));
                }}
                data-testid="ai-run-close"
              >
                {t("finish")}
              </Button>
              {run.pause?.reason === "budget" && atCap === null ? (
                <Link
                  href="/credits"
                  className="self-center text-sm text-accent underline"
                  data-testid="ai-run-buy"
                >
                  {t("budget.credits")}
                </Link>
              ) : null}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
