"use client";

import { Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type SyntheticEvent } from "react";
import { Button, Dialog, Field, InlineAlert, Input, Skeleton, cn } from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { useHelp } from "@/lib/i18n/use-help";
import { emptyQuery } from "../query-rules";
import { DASHBOARD_MAX, sizeOfAnswer, type ReportCatalog, type Widget } from "../rules";
import { useReportError } from "../use-report-error";
import { useReportTexts } from "../use-report-texts";
import { QueryForm } from "./query-form";
import { ReportFigure } from "./report-figure";
import { useChartQuery } from "./use-chart-query";
import { useExamples } from "./use-examples";

/**
 * P23, a chart: ask it in words (the AI writes the query) or change each part by hand; what is asked is drawn at once.
 * Asking again changes the one on the screen. Without the AI only the form is there.
 */
export function ChartDialog({
  catalog,
  widget,
  question: first = "",
  credits,
  onClose,
  onSave,
}: {
  catalog: ReportCatalog;
  /** The chart to change, or null for a new one. */
  widget: Widget | null;
  /** A question to ask at once (an example pressed on an empty dashboard). */
  question?: string;
  /** Asking in words spends AI credits: said under the box. */
  credits: boolean;
  onClose: () => void;
  onSave: (chart: Omit<Widget, "id">) => Promise<ErrorView | null>;
}) {
  const t = useTranslations("reports.chart");
  const errorText = useReportError();
  const help = useHelp("reports.help");
  const texts = useReportTexts();
  const examples = useExamples(catalog.datasets);
  const [question, setQuestion] = useState(first);
  /** The title somebody wrote; null: the one of the answer. */
  const [title, setTitle] = useState<string | null>(widget?.title ?? null);
  const [byHand, setByHand] = useState(!catalog.ai);
  const [saving, setSaving] = useState(false);
  const { query, result, fresh, busy, notice, setNotice, change, ask } = useChartQuery({
    initial: widget?.query ?? (catalog.ai ? null : emptyQuery(catalog.datasets[0]?.name ?? "")),
    question: first,
    onAsked: () => {
      setQuestion("");
      if (widget === null) setTitle(null);
    },
  });

  const shownTitle =
    title ?? (result === null ? "" : result.query.title || texts.answerTitle(result));
  const save = async () => {
    if (query === null || result === null) return;
    setSaving(true);
    const name = shownTitle.trim().slice(0, DASHBOARD_MAX.widgetTitle) || texts.answerTitle(result);
    const failure = await onSave({
      title: name,
      size: widget?.size ?? sizeOfAnswer(result),
      query: { ...query, title: name },
    });
    setSaving(false);
    if (failure !== null) setNotice(errorText(failure));
  };
  const dataset = catalog.datasets.find((item) => item.name === query?.dataset);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={widget === null ? t("newTitle") : t("editTitle")}
      className="max-w-3xl"
    >
      <div className="flex flex-col gap-5" data-testid="chart-dialog">
        {catalog.ai ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(event: SyntheticEvent) => {
              event.preventDefault();
              void ask(question);
            }}
          >
            <Field
              label={query === null ? t("ask") : t("askAgain")}
              {...help("question", query === null ? t("ask") : t("askAgain"))}
              {...(credits ? { hint: t("askHint") } : {})}
            >
              {(control) => (
                <div className="flex flex-wrap gap-2">
                  <Input
                    {...control}
                    className="min-w-0 flex-1 basis-60"
                    value={question}
                    maxLength={DASHBOARD_MAX.question}
                    placeholder={query === null ? t("askPlaceholder") : t("askAgainPlaceholder")}
                    onChange={(event) => {
                      setQuestion(event.target.value);
                    }}
                    data-testid="chart-question"
                  />
                  <Button
                    type="submit"
                    variant={query === null ? "primary" : "secondary"}
                    disabled={busy === "asking" || question.trim() === ""}
                    data-testid="chart-ask"
                  >
                    <Sparkles aria-hidden />
                    {busy === "asking" ? t("asking") : t("askButton")}
                  </Button>
                </div>
              )}
            </Field>
            {query === null && busy === null ? (
              <ul
                aria-label={t("examplesLabel")}
                className="m-0 flex list-none flex-wrap gap-2 p-0"
              >
                {examples.map((example) => (
                  <li key={example}>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="h-auto min-h-11 whitespace-normal text-start"
                      onClick={() => {
                        setQuestion(example);
                        void ask(example);
                      }}
                    >
                      {example}
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
          </form>
        ) : null}
        {notice === null ? null : <InlineAlert tone="warning">{notice}</InlineAlert>}
        <div aria-live="polite" aria-busy={busy !== null}>
          {result === null ? (
            busy !== null ? (
              <div className="flex flex-col gap-3" data-testid="chart-loading">
                <span className="text-sm text-muted">{t("drawing")}</span>
                <Skeleton className="h-48 w-full" />
              </div>
            ) : null
          ) : (
            <div
              className={cn(
                "flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 transition-opacity duration-[var(--duration)]",
                busy !== null && "opacity-60",
              )}
              data-testid="chart-preview"
            >
              <p className="m-0 text-[13px] text-muted">
                {dataset === undefined ? null : `${texts.queryLine(result.query, dataset)} · `}
                {texts.rangeText(result.range)}
              </p>
              <ReportFigure result={result} title={shownTitle} />
            </div>
          )}
        </div>
        {result === null ? null : (
          <Field label={t("title")} {...help("chartTitle", t("title"))}>
            {(control) => (
              <Input
                {...control}
                value={shownTitle}
                maxLength={DASHBOARD_MAX.widgetTitle}
                onChange={(event) => {
                  setTitle(event.target.value);
                }}
                data-testid="chart-title"
              />
            )}
          </Field>
        )}
        {query === null || dataset === undefined ? null : (
          <details
            open={byHand}
            onToggle={(event) => {
              setByHand(event.currentTarget.open);
            }}
          >
            <summary
              className="cursor-pointer text-sm font-semibold focus-visible:outline-2 focus-visible:outline-accent"
              data-testid="chart-by-hand"
            >
              {t("byHand")}
            </summary>
            <div className="mt-4">
              <QueryForm
                catalog={catalog}
                dataset={dataset}
                query={query}
                onChange={(next) => {
                  // The title the AI gave says what it asked, which is not this any more
                  change(widget === null ? { ...next, title: "" } : next);
                }}
              />
            </div>
          </details>
        )}
        {query === null && catalog.ai ? (
          <div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setByHand(true);
                change(emptyQuery(catalog.datasets[0]?.name ?? ""));
              }}
              data-testid="chart-start-by-hand"
            >
              {t("startByHand")}
            </Button>
          </div>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={!fresh || busy !== null || saving}
            onClick={() => void save()}
            data-testid="chart-save"
          >
            {saving ? t("saving") : widget === null ? t("add") : t("save")}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
