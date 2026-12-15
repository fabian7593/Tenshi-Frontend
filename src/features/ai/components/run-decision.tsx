"use client";

import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Button, Card, CardContent, Field, Textarea } from "@/components/ui";
import { closeRunAction, continueRunAction, type RunState as ActionState } from "../actions/agents";
import {
  ANSWER_MAX,
  nextCap,
  pendingCallOf,
  questionOf,
  runCapOf,
  type RunView,
} from "../agents-rules";
import { useToolText } from "./run-texts";

/**
 * What a paused run waits for, with its buttons: an approval shows exactly what it will do (the tool, its arguments and
 * its route) with "Reject" and "Approve"; a question, a box to answer; the cap of the run, "Go on with N more" or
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
  const format = useFormatter();
  const toolText = useToolText();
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
          <>
            <h2 className="m-0 text-base font-semibold">{t("approval.title")}</h2>
            <p className="m-0 text-sm text-muted">{t("approval.text")}</p>
            <dl
              className="m-0 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]"
              data-testid="ai-run-call"
            >
              <dt className="text-muted">{t("approval.action")}</dt>
              <dd className="m-0 font-medium">{toolText.tool(call.tool)}</dd>
              {call.lines.map((line) => (
                <div key={line.name} className="contents">
                  <dt className="text-muted">{toolText.argument(line.name)}</dt>
                  <dd className="m-0 [overflow-wrap:anywhere]">{line.value}</dd>
                </div>
              ))}
              {call.operation === null ? null : (
                <>
                  <dt className="text-muted">{t("approval.route")}</dt>
                  <dd className="m-0 font-mono text-xs [overflow-wrap:anywhere]">
                    {call.operation}
                  </dd>
                </>
              )}
            </dl>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                disabled={pending}
                onClick={() => {
                  act(() => continueRunAction(run.id, { approve: false }));
                }}
                data-testid="ai-run-reject"
              >
                {t("approval.reject")}
              </Button>
              <Button
                variant="primary"
                loading={pending}
                onClick={() => {
                  act(() => continueRunAction(run.id, { approve: true }));
                }}
                data-testid="ai-run-approve"
              >
                {t("approval.approve")}
              </Button>
            </div>
          </>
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
            <Field label={t("question.answer")} required>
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
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
