"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Suspense, useOptimistic, useState, useTransition } from "react";
import { ConfirmDialog, PageHeader, cn, toast, type Crumbs } from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { deleteDashboardAction, saveDashboardAction } from "../actions/reports";
import {
  DASHBOARD_MAX,
  boardPeriodSearch,
  draftOfDashboard,
  movedWidget,
  newWidgetId,
  periodReady,
  type BoardPeriod,
  type DashboardDraft,
  type DashboardView,
  type ExportFormat,
  type ReportCatalog,
  type Widget,
} from "../rules";
import { scheduleHref } from "@/features/schedules";
import { useReportError } from "../use-report-error";
import { BoardActions, EmptyBoard } from "./board-actions";
import { BoardDialog, type BoardWriter } from "./board-dialog";
import { BoardGrid, BoardGridLoading, type BoardAnswers } from "./board-grid";
import { ChartDialog } from "./chart-dialog";
import { PeriodFields } from "./period-fields";
import { RunAgain } from "./run-again";
import { useDownload } from "./use-download";
import type { WidgetEditing } from "./widget-card";

/** The chart being made or changed, with the question it begins with. */
interface OpenChart {
  widget: Widget | null;
  question: string;
}

/**
 * P22, a dashboard: its charts run again each time it is opened, with the permissions of who looks. Who may change it adds,
 * changes, moves and removes charts right here (each change is saved); anybody may look at another period, download it and
 * make a copy of their own.
 */
export function BoardScreen({
  board,
  catalog,
  writer,
  crumbs,
  period,
  credits,
  canSchedule,
  answers,
}: {
  board: DashboardView;
  catalog: ReportCatalog;
  writer: BoardWriter;
  crumbs: Crumbs;
  /** The period of the whole dashboard (from the address); null: as each chart says. */
  period: BoardPeriod | null;
  credits: boolean;
  /** The dashboard may arrive by itself (step 6b). */
  canSchedule: boolean;
  answers: Promise<BoardAnswers>;
}) {
  const t = useTranslations("reports.screen");
  const router = useRouter();
  const errorText = useReportError();
  const { busy: downloading, download } = useDownload();
  const [pending, start] = useTransition();
  const [widgets, showWidgets] = useOptimistic(board.widgets);
  const [chosen, setChosen] = useState(period);
  const [chart, setChart] = useState<OpenChart | null>(null);
  const [details, setDetails] = useState<"edit" | "copy" | null>(null);
  const [removing, setRemoving] = useState<Widget | "board" | null>(null);
  const draft = draftOfDashboard(board);

  const saveWidgets = (next: readonly Widget[]): Promise<ErrorView | null> =>
    new Promise((done) => {
      start(async () => {
        showWidgets(next);
        const result = await saveDashboardAction(board.id, { ...draft, widgets: next });
        if (result.ok === true) router.refresh();
        done(result.ok === true ? null : result.view);
      });
    });
  const change = async (next: readonly Widget[]) => {
    const failure = await saveWidgets(next);
    if (failure !== null) toast({ tone: "danger", title: errorText(failure) });
  };
  const saveChart = async (made: Omit<Widget, "id">) => {
    const old = chart?.widget ?? null;
    const failure = await saveWidgets(
      old === null
        ? [...widgets, { id: newWidgetId(widgets), ...made }]
        : widgets.map((widget) => (widget.id === old.id ? { id: old.id, ...made } : widget)),
    );
    if (failure === null) {
      setChart(null);
      toast({ tone: "success", title: t(old === null ? "added" : "changed") });
    }
    return failure;
  };
  const remove = () => {
    if (removing === null) return;
    if (removing !== "board") {
      setRemoving(null);
      void change(widgets.filter((widget) => widget.id !== removing.id));
      return;
    }
    start(async () => {
      const result = await deleteDashboardAction(board.id);
      setRemoving(null);
      if (result.ok === true) {
        toast({ tone: "success", title: t("deleted") });
        router.push("/reports");
      } else toast({ tone: "danger", title: errorText(result.view) });
    });
  };
  const look = (next: BoardPeriod | null) => {
    setChosen(next);
    if (next !== null && !periodReady(next)) return;
    start(() => {
      router.push(`/reports/${encodeURIComponent(board.id)}${boardPeriodSearch(next)}`, {
        scroll: false,
      });
    });
  };
  const editingOf = (widget: Widget, index: number): WidgetEditing | null =>
    !board.canEdit
      ? null
      : {
          first: index === 0,
          last: index === widgets.length - 1,
          onEdit: () => {
            setChart({ widget, question: "" });
          },
          onMove: (by) => void change(movedWidget(widgets, widget.id, by)),
          onSize: (size) =>
            void change(widgets.map((item) => (item.id === widget.id ? { ...item, size } : item))),
          onRemove: () => {
            setRemoving(widget);
          },
        };
  const save = (items: readonly Widget[], title: string, format: ExportFormat) =>
    void download({ format, title: title.slice(0, DASHBOARD_MAX.widgetTitle), items, period });

  return (
    <>
      <PageHeader
        title={board.title}
        {...(board.description === "" ? {} : { description: board.description })}
        crumbs={crumbs}
        actions={
          <BoardActions
            canEdit={board.canEdit}
            canAdd={
              board.canEdit &&
              widgets.length < catalog.limits.widgets &&
              catalog.datasets.length > 0
            }
            hasCharts={widgets.length > 0}
            downloading={downloading}
            onAdd={() => {
              setChart({ widget: null, question: "" });
            }}
            onDownload={(format) => {
              save(widgets, board.title, format);
            }}
            onDetails={() => {
              setDetails("edit");
            }}
            onCopy={() => {
              setDetails("copy");
            }}
            onSchedule={
              canSchedule
                ? () => {
                    router.push(scheduleHref("dashboard", board.id, boardPeriodSearch(chosen)));
                  }
                : null
            }
            onDelete={() => {
              setRemoving("board");
            }}
          />
        }
      />
      {widgets.length === 0 ? (
        <EmptyBoard
          catalog={catalog}
          canEdit={board.canEdit}
          onAsk={(question) => {
            setChart({ widget: null, question });
          }}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
            <div className="grid w-full gap-4 sm:w-auto sm:min-w-64 sm:auto-cols-fr sm:grid-flow-col">
              <PeriodFields label={t("period")} value={chosen} each onChange={look} />
            </div>
            <RunAgain
              answers={answers}
              running={pending}
              onRun={() => {
                start(() => {
                  router.refresh();
                });
              }}
            />
          </div>
          <div
            aria-busy={pending}
            className={cn("transition-opacity duration-[var(--duration)]", pending && "opacity-60")}
          >
            <Suspense fallback={<BoardGridLoading widgets={widgets} />}>
              <BoardGrid
                widgets={widgets}
                answers={answers}
                editingOf={editingOf}
                onDownload={(widget, format) => {
                  save([widget], widget.title, format);
                }}
              />
            </Suspense>
          </div>
        </>
      )}
      {chart === null ? null : (
        <ChartDialog
          catalog={catalog}
          widget={chart.widget}
          question={chart.question}
          credits={credits}
          onClose={() => {
            setChart(null);
          }}
          onSave={saveChart}
        />
      )}
      {details === null ? null : (
        <BoardDialog
          id={details === "edit" ? board.id : null}
          {...(details === "edit" ? {} : { heading: t("copyTitle", { title: board.title }) })}
          initial={
            details === "edit"
              ? draft
              : copyOf(draft, t("copyOf", { title: board.title }).slice(0, DASHBOARD_MAX.title))
          }
          writer={writer}
          onClose={() => {
            setDetails(null);
          }}
          onSaved={(id) => {
            setDetails(null);
            toast({ tone: "success", title: t(details === "edit" ? "saved" : "copied") });
            if (details === "edit") router.refresh();
            else router.push(`/reports/${encodeURIComponent(id)}`);
          }}
        />
      )}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        title={
          removing === "board"
            ? t("deleteTitle", { title: board.title })
            : t("removeTitle", { title: removing?.title ?? "" })
        }
        description={
          removing !== "board"
            ? t("removeBody")
            : t(board.origin === "company" ? "deleteBodyCompany" : "deleteBody")
        }
        confirmLabel={t(removing === "board" ? "delete" : "remove")}
        cancelLabel={t("cancel")}
        confirmVariant="danger"
        pending={pending}
        onConfirm={remove}
      />
    </>
  );
}

/** A copy is of the person who makes it, whoever the original is of. */
const copyOf = (draft: DashboardDraft, title: string): DashboardDraft => ({
  ...draft,
  title,
  scope: "person",
  roles: null,
  sharedWithClients: null,
});
