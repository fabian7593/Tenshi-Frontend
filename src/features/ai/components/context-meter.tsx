"use client";

import { Layers } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { Accordion, Button, cn, Dialog, InlineAlert, Progress } from "@/components/ui";
import { contextNear, contextTone, type ChatContext, type ChatSummary } from "../chat-rules";
import { AnswerText } from "./answer-text";

const TONE_TEXT = {
  accent: "text-accent",
  warning: "text-warning",
  danger: "text-danger",
} as const;

/**
 * What "Summarize and go on" costs, in words: alone ("About 2 credits", "Free") or [inline] in a sentence ("about 2
 * credits", "free").
 */
function useCostText(inline = false) {
  const t = useTranslations("ai.chat.context");
  return (credits: number) => {
    if (credits > 0) return t(inline ? "costInline" : "cost", { count: credits });
    return t(inline ? "freeInline" : "free");
  };
}

/** A small ring that fills with the context used. */
function Ring({ percent }: { percent: number }) {
  const size = 18;
  const stroke = 3;
  const radius = (size - stroke) / 2;
  const around = 2 * Math.PI * radius;
  const filled = (Math.min(100, Math.max(0, percent)) / 100) * around;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${String(size)} ${String(size)}`} aria-hidden>
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeOpacity={0.2}
        strokeWidth={stroke}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={`${String(filled)} ${String(around)}`}
        transform={`rotate(-90 ${String(size / 2)} ${String(size / 2)})`}
      />
    </svg>
  );
}

/**
 * 4b, the meter of the context in the header of a conversation: how full the room of the model is. It opens a window
 * with what fills it, when the AI summarizes by itself, and "Summarize and go on" with its cost.
 */
export function ContextMeter({
  context,
  working,
  nothing,
  onSummarize,
}: {
  context: ChatContext;
  working: boolean;
  /** The backend said there is nothing to summarize yet. */
  nothing: boolean;
  onSummarize: () => Promise<boolean>;
}) {
  const t = useTranslations("ai.chat.context");
  const format = useFormatter();
  const costText = useCostText();
  const [open, setOpen] = useState(false);
  const tone = contextTone(context);
  const percent = format.number(context.percent / 100, { style: "percent" });
  const parts = (["instructions", "summary", "messages"] as const).filter(
    (part) => context.parts[part] > 0,
  );
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      title={t("title")}
      trigger={
        <Button
          variant="ghost"
          size="sm"
          className={cn("gap-1.5 tabular-nums", TONE_TEXT[tone])}
          aria-label={t("label", { short: t("short"), percent })}
          data-testid="chat-context-meter"
        >
          <Ring percent={context.percent} />
          <span className="max-sm:sr-only">{t("short")}</span> {percent}
        </Button>
      }
      footer={
        <div className="flex flex-wrap items-center justify-end gap-3">
          {context.summarizable > 0 && !nothing ? (
            <span className="text-sm text-muted">{costText(context.summaryCredits)}</span>
          ) : null}
          <Button
            disabled={context.summarizable === 0 || nothing || working}
            onClick={() => {
              void onSummarize().then((done) => {
                if (done) setOpen(false);
              });
            }}
            data-testid="chat-context-summarize"
          >
            <Layers aria-hidden />
            {t("summarize")}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3" data-testid="chat-context-detail">
        <Progress label={t("title")} value={context.percent} tone={tone} showValue />
        <p className="m-0 text-sm">{t("body", { percent })}</p>
        <p className="m-0 text-sm">
          {context.autoSummary ? t("auto", { at: context.summaryAt }) : t("manual")}
        </p>
        {context.summarizable === 0 || nothing ? (
          <p className="m-0 text-sm text-muted" data-testid="chat-context-nothing">
            {t("nothing")}
          </p>
        ) : null}
        <Accordion
          headingLevel={3}
          items={[
            {
              value: "technical",
              title: t("technical"),
              content: (
                <div className="flex flex-col gap-3 text-sm">
                  <p className="m-0">
                    {t("tokensRead", {
                      used: format.number(context.used),
                      room: format.number(context.room),
                    })}
                  </p>
                  {parts.length === 0 ? null : (
                    <ul className="m-0 flex list-none flex-col gap-1 p-0">
                      {parts.map((part) => (
                        <li key={part} className="flex justify-between gap-4">
                          <span className="text-muted">{t(`parts.${part}`)}</span>
                          <span className="tabular-nums">
                            {t("tokens", { count: context.parts[part] })}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="m-0 text-muted">
                    {t("reserved", { reserved: format.number(context.reserved) })}
                  </p>
                </div>
              ),
            },
          ]}
        />
      </div>
    </Dialog>
  );
}

/**
 * 4b, over the box: the conversation is near the point where the next question summarizes (or, without it, near full),
 * with "Summarize now". [full]: a question did not fit.
 */
export function ContextNote({
  context,
  full,
  working,
  onSummarize,
}: {
  context: ChatContext | null;
  full: boolean;
  working: boolean;
  onSummarize: () => Promise<boolean>;
}) {
  const t = useTranslations("ai.chat.context");
  const costText = useCostText(true);
  const near = context !== null && contextNear(context);
  if (!full && !near) return null;
  const canSummarize = context !== null && context.summarizable > 0;
  const text = (() => {
    // Without a conversation yet (or its context) there is nothing to summarize: the question is what does not fit
    if (context === null) return t("tooLong");
    if (full) return t("full");
    return context.autoSummary
      ? t("near", { cost: costText(context.summaryCredits) })
      : t("nearManual");
  })();
  return (
    <InlineAlert tone={full ? "danger" : "warning"}>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1" data-testid="chat-context-note">
        <span>{text}</span>
        {canSummarize ? (
          <Button
            variant="secondary"
            size="sm"
            disabled={working}
            onClick={() => {
              void onSummarize();
            }}
            data-testid="chat-context-now"
          >
            {t("now")}
          </Button>
        ) : null}
      </span>
    </InlineAlert>
  );
}

/** 4b, in the conversation: the line after the last message the summary covers, with the summary to read. */
export function SummaryDivider({ summary }: { summary: ChatSummary }) {
  const t = useTranslations("ai.chat.context");
  return (
    <details className="group text-sm" data-testid="chat-summary">
      <summary className="flex cursor-pointer list-none items-center gap-3 text-muted [&::-webkit-details-marker]:hidden">
        <span className="h-px flex-1 bg-border" aria-hidden />
        <span className="flex items-center gap-1.5">
          <Layers className="size-4" aria-hidden />
          {t("divider")}
          {summary.credits > 0 ? ` · ${t("dividerCost", { count: summary.credits })}` : ""}
          <span className="text-accent underline-offset-2 group-open:hidden">· {t("show")}</span>
          <span className="hidden text-accent group-open:inline">· {t("hide")}</span>
        </span>
        <span className="h-px flex-1 bg-border" aria-hidden />
      </summary>
      <div
        className="mt-2 max-h-80 overflow-y-auto rounded-md border border-border bg-surface-2 p-3"
        data-testid="chat-summary-text"
      >
        <AnswerText text={summary.text} />
      </div>
    </details>
  );
}
