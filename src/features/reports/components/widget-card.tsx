"use client";

import { MoreVertical } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  Badge,
  Card,
  CardContent,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  IconButton,
  Skeleton,
} from "@/components/ui";
import { WIDGET_SIZES, type ExportFormat, type Widget, type WidgetAnswer } from "../rules";
import { useReportTexts } from "../use-report-texts";
import { FormatItems } from "./download-menu";
import { ReportFigure } from "./report-figure";

/** What may be done to a chart of a dashboard somebody may change. */
export interface WidgetEditing {
  first: boolean;
  last: boolean;
  onEdit: () => void;
  onMove: (by: -1 | 1) => void;
  onSize: (size: Widget["size"]) => void;
  onRemove: () => void;
}

/** P22, one chart of a dashboard: its title, the days it covers, the drawing and its menu. One that fails says why. */
export function WidgetCard({
  widget,
  answer,
  editing,
  onDownload,
}: {
  widget: Widget;
  /** Undefined while it is being asked. */
  answer: WidgetAnswer | undefined;
  editing: WidgetEditing | null;
  onDownload: (format: ExportFormat) => void;
}) {
  const t = useTranslations("reports.widget");
  const problem = useTranslations("reports.problem");
  const download = useTranslations("reports.download");
  const texts = useReportTexts();
  const result = answer?.result ?? null;
  return (
    <Card className="flex w-full min-w-0 flex-col" data-testid={`widget-${widget.id}`}>
      <CardContent className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="m-0 text-[15px] font-semibold [overflow-wrap:anywhere]">
              {widget.title}
            </h2>
            {result === null ? null : (
              <p className="m-0 flex flex-wrap items-center gap-2 text-[13px] text-muted">
                {texts.rangeText(result.range)}
                {result.reach === "own" ? <Badge>{t("onlyMine")}</Badge> : null}
              </p>
            )}
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <IconButton label={t("menu", { title: widget.title })} variant="ghost">
                <MoreVertical aria-hidden />
              </IconButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {editing === null ? null : (
                <>
                  <DropdownMenuItem onSelect={editing.onEdit}>{t("edit")}</DropdownMenuItem>
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>{t("size")}</DropdownMenuSubTrigger>
                    <DropdownMenuSubContent>
                      <DropdownMenuRadioGroup
                        value={widget.size}
                        onValueChange={(name) => {
                          const size = WIDGET_SIZES.find((item) => item === name);
                          if (size !== undefined) editing.onSize(size);
                        }}
                      >
                        {WIDGET_SIZES.map((size) => (
                          <DropdownMenuRadioItem key={size} value={size}>
                            {t(`sizes.${size}`)}
                          </DropdownMenuRadioItem>
                        ))}
                      </DropdownMenuRadioGroup>
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                  {editing.first ? null : (
                    <DropdownMenuItem
                      onSelect={() => {
                        editing.onMove(-1);
                      }}
                    >
                      {t("before")}
                    </DropdownMenuItem>
                  )}
                  {editing.last ? null : (
                    <DropdownMenuItem
                      onSelect={() => {
                        editing.onMove(1);
                      }}
                    >
                      {t("after")}
                    </DropdownMenuItem>
                  )}
                </>
              )}
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>{download("title")}</DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <FormatItems several={false} onPick={onDownload} />
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              {editing === null ? null : (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={editing.onRemove}>{t("remove")}</DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {answer === undefined ? (
          <Skeleton className="h-40 w-full" />
        ) : result === null ? (
          <p className="m-0 text-sm text-muted" data-testid={`widget-${widget.id}-problem`}>
            {problem(answer.problem ?? "failed")}
          </p>
        ) : (
          <ReportFigure result={result} title={widget.title} />
        )}
      </CardContent>
    </Card>
  );
}
