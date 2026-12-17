"use client";

import { Download, LayoutDashboard } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  Skeleton,
} from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { runQueryAction } from "../actions/reports";
import { DASHBOARD_MAX, type ReportResult } from "../rules";
import { useReportError } from "../use-report-error";
import { useReportTexts } from "../use-report-texts";
import { FormatItems } from "./download-menu";
import { ReportFigure } from "./report-figure";
import { SaveChartDialog } from "./save-chart-dialog";
import { useDownload } from "./use-download";

type Read = { result: ReportResult } | { failure: ErrorView };

/**
 * P24, an answer of the chat that asked the data: the chart, live (the conversation keeps the question, never the data), to
 * download it or save it in a dashboard.
 */
export function ReportCard({ query }: { query: unknown }) {
  const t = useTranslations("reports.card");
  const widget = useTranslations("reports.widget");
  const files = useTranslations("reports.download");
  const errorText = useReportError();
  const texts = useReportTexts();
  const { busy, download } = useDownload();
  const [read, setRead] = useState<Read | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  // The conversation may be drawn again with an equal query: it is asked once
  const asked = JSON.stringify(query);
  useEffect(() => {
    let here = true;
    void runQueryAction(JSON.parse(asked)).then((answer) => {
      if (here) setRead(answer.ok === true ? { result: answer.value } : { failure: answer.view });
    });
    return () => {
      here = false;
    };
  }, [asked, attempt]);
  const result = read !== null && "result" in read ? read.result : null;
  const title = result === null ? "" : result.query.title || texts.answerTitle(result);
  const name = title.slice(0, DASHBOARD_MAX.widgetTitle);
  return (
    <section
      aria-label={title === "" ? t("label") : title}
      className="flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-surface p-4"
      data-testid="report-card"
    >
      {read === null ? (
        <Skeleton className="h-40 w-full" />
      ) : result === null ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="m-0 text-sm text-muted">
            {"failure" in read ? errorText(read.failure) : null}
          </p>
          <Button
            size="sm"
            onClick={() => {
              setRead(null);
              setAttempt(attempt + 1);
            }}
          >
            {t("again")}
          </Button>
        </div>
      ) : (
        <>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h3 className="m-0 text-[15px] font-semibold [overflow-wrap:anywhere]">{title}</h3>
            <p className="m-0 flex flex-wrap items-center gap-2 text-[13px] text-muted">
              {texts.rangeText(result.range)}
              {result.reach === "own" ? <Badge>{widget("onlyMine")}</Badge> : null}
            </p>
          </div>
          <ReportFigure result={result} title={title} />
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              onClick={() => {
                setSaving(true);
              }}
              data-testid="report-card-save"
            >
              <LayoutDashboard aria-hidden />
              {t("save")}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="ghost" loading={busy}>
                  <Download aria-hidden />
                  {files("title")}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <FormatItems
                  several={false}
                  onPick={(format) => {
                    void download({
                      format,
                      title: name,
                      items: [{ id: "w1", title: name, query: result.query }],
                      period: null,
                    });
                  }}
                />
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </>
      )}
      {saving && result !== null ? (
        <SaveChartDialog
          result={result}
          title={name}
          onClose={() => {
            setSaving(false);
          }}
        />
      ) : null}
    </section>
  );
}
