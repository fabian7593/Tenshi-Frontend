"use client";

import {
  CalendarClock,
  Copy,
  Download,
  LayoutDashboard,
  MoreVertical,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  EmptyState,
  IconButton,
} from "@/components/ui";
import type { ExportFormat, ReportCatalog } from "../rules";
import { FormatItems } from "./download-menu";
import { useExamples } from "./use-examples";

/** The buttons of a report: add a chart, make it run by itself, download it, and a menu with its details, a copy and delete. */
export function BoardActions({
  canEdit,
  canAdd,
  hasCharts,
  downloading,
  onAdd,
  onDownload,
  onDetails,
  onCopy,
  onSchedule,
  onDelete,
}: {
  canEdit: boolean;
  canAdd: boolean;
  hasCharts: boolean;
  downloading: boolean;
  onAdd: () => void;
  onDownload: (format: ExportFormat) => void;
  onDetails: () => void;
  onCopy: () => void;
  /** null: the person may not schedule here. */
  onSchedule: (() => void) | null;
  onDelete: () => void;
}) {
  const t = useTranslations("reports.screen");
  const files = useTranslations("reports.download");
  return (
    <>
      {canAdd ? (
        <Button variant="primary" onClick={onAdd} data-testid="chart-add">
          <Plus aria-hidden />
          {t("addChart")}
        </Button>
      ) : null}
      {hasCharts && onSchedule !== null ? (
        <Button onClick={onSchedule} data-testid="board-schedule">
          <CalendarClock aria-hidden />
          {t("schedule")}
        </Button>
      ) : null}
      {hasCharts ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button loading={downloading} data-testid="board-download">
              <Download aria-hidden />
              {files("title")}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <FormatItems several onPick={onDownload} />
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <IconButton label={t("more")} data-testid="board-more">
            <MoreVertical aria-hidden />
          </IconButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {canEdit ? (
            <DropdownMenuItem onSelect={onDetails}>
              <Pencil aria-hidden />
              {t("edit")}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onSelect={onCopy}>
            <Copy aria-hidden />
            {t("copy")}
          </DropdownMenuItem>
          {canEdit ? (
            <DropdownMenuItem onSelect={onDelete}>
              <Trash2 aria-hidden />
              {t("delete")}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

/** A dashboard without charts: questions to begin with one click (with the AI), or what to do. */
export function EmptyBoard({
  catalog,
  canEdit,
  onAsk,
}: {
  catalog: ReportCatalog;
  canEdit: boolean;
  onAsk: (question: string) => void;
}) {
  const t = useTranslations("reports.screen.empty");
  const examples = useExamples(catalog.datasets, 3);
  const asks = canEdit && catalog.ai && examples.length > 0;
  return (
    <EmptyState
      icon={LayoutDashboard}
      title={t("title")}
      description={t(asks ? "ask" : canEdit ? "description" : "other")}
      {...(asks
        ? {
            action: (
              <ul
                aria-label={t("ask")}
                className="m-0 flex max-w-xl list-none flex-wrap justify-center gap-2 p-0"
                data-testid="board-examples"
              >
                {examples.map((example) => (
                  <li key={example}>
                    <Button
                      onClick={() => {
                        onAsk(example);
                      }}
                    >
                      {example}
                    </Button>
                  </li>
                ))}
              </ul>
            ),
          }
        : {})}
    />
  );
}
