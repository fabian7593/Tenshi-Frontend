"use client";

import { use } from "react";
import { InlineAlert, Skeleton, cn } from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import type { ExportFormat, Widget, WidgetAnswer, WidgetSize } from "../rules";
import { useReportError } from "../use-report-error";
import { WidgetCard, type WidgetEditing } from "./widget-card";

/** The answers of the charts and when they were read, or why none came. */
export type BoardAnswers =
  { ok: true; answers: readonly WidgetAnswer[]; at: string } | { ok: false; view: ErrorView };

/** A third of the row, half of it or all of it; on a small screen they go one under the other. */
const spans: Record<WidgetSize, string> = {
  small: "md:col-span-3 xl:col-span-2",
  medium: "md:col-span-3",
  wide: "md:col-span-6",
};
const grid = "m-0 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-6";

/** The charts of a dashboard, in its order. It waits for [answers], which the server asks once the page is already there. */
export function BoardGrid({
  widgets,
  answers,
  editingOf,
  onDownload,
}: {
  widgets: readonly Widget[];
  answers: Promise<BoardAnswers>;
  editingOf: (widget: Widget, index: number) => WidgetEditing | null;
  onDownload: (widget: Widget, format: ExportFormat) => void;
}) {
  const errorText = useReportError();
  const read = use(answers);
  if (!read.ok) return <InlineAlert tone="danger">{errorText(read.view)}</InlineAlert>;
  return (
    <ul className={grid} data-testid="board-grid">
      {widgets.map((widget, index) => (
        <li key={widget.id} className={cn("flex min-w-0", spans[widget.size])}>
          <WidgetCard
            widget={widget}
            answer={read.answers.find((answer) => answer.id === widget.id)}
            editing={editingOf(widget, index)}
            onDownload={(format) => {
              onDownload(widget, format);
            }}
          />
        </li>
      ))}
    </ul>
  );
}

/** The same places, empty, while the answers come. */
export function BoardGridLoading({ widgets }: { widgets: readonly Widget[] }) {
  return (
    <ul aria-hidden="true" className={grid} data-testid="board-loading">
      {widgets.map((widget) => (
        <li key={widget.id} className={cn("flex min-w-0", spans[widget.size])}>
          <Skeleton className="h-52 w-full rounded-lg" />
        </li>
      ))}
    </ul>
  );
}
