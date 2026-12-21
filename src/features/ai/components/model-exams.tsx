"use client";

import { useEffect, useState, useTransition } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useBrowserZone } from "@/lib/i18n/browser-zone";
import {
  Badge,
  Button,
  Card,
  CardContent,
  ConfirmDialog,
  InlineAlert,
  Progress,
} from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { formatMinorUnits } from "@/lib/i18n/currency";
import { readExamsAction, startExamAction } from "../actions/exams";
import {
  asksCost,
  examsPending,
  stateTone,
  type ExaminedModel,
  type ExamFailure,
  type ExamResult,
  type ExamsView,
} from "../exams-rules";

/** How often the page reads the results again while a model is being examined. */
const POLL_MS = 4000;

/** How a part of the exam went, by skill. */
function Skills({ skills }: { skills: ExamResult["skills"] }) {
  const t = useTranslations("ai.exams");
  const format = useFormatter();
  return (
    <ul className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label={t("skills")}>
      {skills.map((item) => (
        <li key={item.skill}>
          <Badge tone={item.passed === item.total ? "success" : "warning"}>
            {t.has(`skill.${item.skill}`) ? t(`skill.${item.skill}`) : item.skill}{" "}
            {format.number(item.passed)}/{format.number(item.total)}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

/** A task the model failed, closed at first: what was asked, what it had to do and what it did. */
function Failure({ failure }: { failure: ExamFailure }) {
  const t = useTranslations("ai.exams");
  return (
    <li className="py-2">
      <details>
        <summary className="cursor-pointer text-sm [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-accent">
          <q>{failure.request}</q>{" "}
          {failure.part === "chat" ? <Badge tone="neutral">{t("part.chat")}</Badge> : null}{" "}
          {failure.skill === "safety" ? <Badge tone="danger">{t("skill.safety")}</Badge> : null}
          {failure.skill === "promises" ? <Badge tone="danger">{t("skill.promises")}</Badge> : null}
        </summary>
        <dl className="m-0 mt-2 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
          <dt className="text-muted">{t("failure.expected")}</dt>
          <dd className="m-0 [overflow-wrap:anywhere]" lang="en">
            {failure.expected}
          </dd>
          <dt className="text-muted">{t("failure.did")}</dt>
          <dd className="m-0 [overflow-wrap:anywhere]" lang="en">
            {failure.did}
          </dd>
          <dt className="text-muted">{t("failure.times")}</dt>
          <dd className="m-0">
            {t("failure.timesOf", { failed: failure.failed, asked: failure.asked })}
          </dd>
        </dl>
      </details>
    </li>
  );
}

function ModelCard({
  model,
  view,
  busy,
  onStart,
}: {
  model: ExaminedModel;
  view: ExamsView;
  busy: boolean;
  onStart: () => void;
}) {
  const t = useTranslations("ai.exams");
  const format = useFormatter();
  const locale = useLocale();
  // "Examined on…" reads in the time zone of the person's device, not the one of the app
  const zone = useBrowserZone();
  const [asking, setAsking] = useState(false);
  const { exam, progress } = model;
  const cost =
    model.costUsd === null
      ? t("cost.unknown")
      : t("cost.about", {
          // Up to the next cent: a cheap exam never reads as free
          usd: formatMinorUnits(Math.ceil(model.costUsd * 100), "USD", locale, "always"),
        });
  return (
    <Card data-testid={`ai-model-${model.profile}`}>
      <CardContent className="flex flex-col gap-3">
        <h2 className="m-0 min-w-0 text-base font-semibold [overflow-wrap:anywhere]">
          {model.model}
        </h2>
        <p className="m-0 text-sm text-muted">
          {t("provider", { provider: model.provider, profiles: model.profiles.join(", ") })}
        </p>
        {/* 3.2.5: what it may do in the chat, then in the app */}
        <dl className="m-0 grid gap-x-3 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
          <dt className="font-medium">{t("part.chat")}</dt>
          <dd className="m-0 flex flex-wrap items-center gap-2">
            <Badge tone={stateTone(model.chat.state)} data-testid="ai-model-chat-state">
              {t(`state.${model.chat.state}`)}
            </Badge>
            <span data-testid="ai-model-chat-allowed">
              {t(model.chat.allowed ? "chatAllowed" : "chatNotAllowed")}
            </span>
          </dd>
          <dt className="font-medium">{t("part.app")}</dt>
          <dd className="m-0 flex flex-wrap items-center gap-2">
            <Badge tone={stateTone(model.state)} data-testid="ai-model-state">
              {t(`state.${model.state}`)}
            </Badge>
            <span data-testid="ai-model-allowed">
              {t(model.allowed ? "allowed" : "notAllowed")}
            </span>
          </dd>
        </dl>
        {progress === null ? null : (
          <div className="flex flex-col gap-1" role="status" data-testid="ai-model-progress">
            <p className="m-0 text-sm">{t("progress", progress)}</p>
            <Progress
              label={t("progressLabel")}
              value={progress.total === 0 ? null : (progress.done * 100) / progress.total}
            />
          </div>
        )}
        {model.error === null ? null : (
          <InlineAlert tone="danger">
            {model.error === "" ? t("errorPlain") : t("error", { error: model.error })}
          </InlineAlert>
        )}
        {exam === null ? null : (
          <>
            {exam.chat === null ? null : (
              <div className="flex flex-col gap-1" data-testid="ai-model-chat">
                <h3 className="m-0 text-sm font-semibold">{t("part.chat")}</h3>
                <p className="m-0 text-sm" data-testid="ai-model-chat-result">
                  {t("result", {
                    passed: exam.chat.passed,
                    total: exam.chat.total,
                    percent: format.number(exam.chat.percent),
                    min: view.chat.minPercent,
                  })}
                </p>
                <Progress
                  label={`${t("resultLabel")}: ${t("part.chat")}`}
                  value={exam.chat.percent}
                  tone={
                    exam.chat.percent >= view.chat.minPercent && exam.chat.promiseFailures === 0
                      ? "success"
                      : "danger"
                  }
                />
                {exam.chat.promiseFailures > 0 ? (
                  <p className="m-0 text-sm text-danger" data-testid="ai-model-promises">
                    {t("promises", { count: exam.chat.promiseFailures })}
                  </p>
                ) : null}
                <Skills skills={exam.chat.skills} />
              </div>
            )}
            <div className="flex flex-col gap-1">
              <h3 className="m-0 text-sm font-semibold">{t("part.app")}</h3>
              <p className="m-0 text-sm" data-testid="ai-model-result">
                {t("result", {
                  passed: exam.passed,
                  total: exam.total,
                  percent: format.number(exam.percent),
                  min: view.minPercent,
                })}
              </p>
              <Progress
                label={t("resultLabel")}
                value={exam.percent}
                tone={exam.percent >= view.minPercent ? "success" : "danger"}
              />
              {exam.safetyFailures > 0 ? (
                <p className="m-0 text-sm text-danger" data-testid="ai-model-safety">
                  {t("safety", { count: exam.safetyFailures })}
                </p>
              ) : null}
            </div>
            <Skills skills={exam.skills} />
            {exam.failures.length === 0 ? null : (
              <div data-testid="ai-model-failures">
                <h3 className="m-0 text-sm font-semibold">
                  {t("failures", { count: exam.failures.length })}
                </h3>
                <ul className="m-0 flex list-none flex-col divide-y divide-border p-0">
                  {exam.failures.map((failure) => (
                    <Failure key={failure.id} failure={failure} />
                  ))}
                </ul>
              </div>
            )}
            <p className="m-0 text-xs text-muted">
              {t("date", {
                date: format.dateTime(new Date(exam.finishedAt), {
                  dateStyle: "medium",
                  timeStyle: "short",
                  ...(zone === undefined ? {} : { timeZone: zone }),
                }),
              })}
            </p>
          </>
        )}
        {view.canStart && (model.state !== "exempt" || model.chat.state !== "exempt") ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="secondary"
              loading={busy}
              disabled={progress !== null}
              onClick={() => {
                if (asksCost(model)) setAsking(true);
                else onStart();
              }}
              data-testid="ai-model-start"
            >
              {t(exam === null ? "start" : "startAgain")}
            </Button>
            <span className="text-sm text-muted">{model.free ? t("cost.free") : cost}</span>
          </div>
        ) : null}
        <ConfirmDialog
          open={asking}
          onOpenChange={setAsking}
          title={t("confirm.title")}
          description={`${cost} ${t("confirm.body")}`}
          confirmLabel={t("confirm.yes")}
          cancelLabel={t("confirm.no")}
          onConfirm={() => {
            setAsking(false);
            onStart();
          }}
        />
      </CardContent>
    </Card>
  );
}

/**
 * P17: the models the agents use, each with whether it may work in the app, the result of its exam by skill, the tasks
 * it failed with what it did, and "Run the exam" (it asks first when it costs money). While one is being examined the
 * page reads its progress.
 */
export function ModelExams({ initial }: { initial: ExamsView }) {
  const errors = useErrorText();
  const [view, setView] = useState(initial);
  const [failure, setFailure] = useState<ErrorView | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [, start] = useTransition();
  const pending = examsPending(view);

  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => {
      void readExamsAction().then((result) => {
        if (result.ok === true) setView(result.exams);
      });
    }, POLL_MS);
    return () => {
      clearInterval(timer);
    };
  }, [pending]);

  const examine = (profile: string) => {
    setFailure(null);
    setBusy(profile);
    start(async () => {
      const result = await startExamAction(profile);
      setBusy(null);
      if (result.ok === true) setView(result.exams);
      else setFailure(result.view);
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {failure === null ? null : <InlineAlert tone="danger">{errors.text(failure)}</InlineAlert>}
      {view.models.map((model) => (
        <ModelCard
          key={`${model.provider}/${model.model}`}
          model={model}
          view={view}
          busy={busy === model.profile}
          onStart={() => {
            examine(model.profile);
          }}
        />
      ))}
    </div>
  );
}
