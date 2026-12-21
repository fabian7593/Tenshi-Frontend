"use client";

import Link from "@/components/ui/link";
import { useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { Button, Dialog, Field, InlineAlert, Input, Select, Skeleton } from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { useHelp } from "@/lib/i18n/use-help";
import { addChartAction, editableDashboardsAction } from "../actions/reports";
import { DASHBOARD_MAX, sizeOfAnswer, type DashboardRow, type ReportResult } from "../rules";
import { useReportError } from "../use-report-error";

const NEW = "new";

/** P24, "Save in a dashboard": one of those this person may change, or a new one of theirs. */
export function SaveChartDialog({
  result,
  title: given,
  onClose,
}: {
  result: ReportResult;
  title: string;
  onClose: () => void;
}) {
  const t = useTranslations("reports.save");
  const errorText = useReportError();
  const help = useHelp("reports.help");
  const [boards, setBoards] = useState<readonly DashboardRow[] | null>(null);
  const [board, setBoard] = useState(NEW);
  const [name, setName] = useState("");
  const [title, setTitle] = useState(given);
  const [failure, setFailure] = useState<ErrorView | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => {
    let here = true;
    void editableDashboardsAction().then((answer) => {
      if (!here) return;
      if (answer.ok !== true) {
        setFailure(answer.view);
        setBoards([]);
        return;
      }
      const room = answer.value.dashboards.filter((item) => item.charts < answer.value.widgets);
      setBoards(room);
      setBoard(room[0]?.id ?? NEW);
    });
    return () => {
      here = false;
    };
  }, []);
  const missing = title.trim() === "" || (board === NEW && name.trim() === "");
  const save = () => {
    setFailure(null);
    start(async () => {
      const chart = title.trim();
      const answer = await addChartAction(board === NEW ? null : board, name, {
        title: chart,
        size: sizeOfAnswer(result),
        query: { ...result.query, title: chart },
      });
      if (answer.ok === true) setSaved(answer.value);
      else setFailure(answer.view);
    });
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("title")}
    >
      {saved !== null ? (
        <div className="flex flex-col gap-4" data-testid="save-chart-done">
          <InlineAlert tone="success">{t("saved")}</InlineAlert>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              {t("close")}
            </Button>
            <Button asChild variant="primary">
              <Link href={`/reports/${encodeURIComponent(saved)}`}>{t("open")}</Link>
            </Button>
          </div>
        </div>
      ) : boards === null ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (!missing) save();
          }}
          data-testid="save-chart"
        >
          <Field label={t("chartTitle")} required {...help("chartTitle", t("chartTitle"))}>
            {(control) => (
              <Input
                {...control}
                value={title}
                maxLength={DASHBOARD_MAX.widgetTitle}
                onChange={(event) => {
                  setTitle(event.target.value);
                }}
              />
            )}
          </Field>
          {boards.length === 0 ? null : (
            <Field label={t("where")} {...help("where", t("where"))}>
              {(control) => (
                <Select
                  id={control.id}
                  label={t("where")}
                  value={board}
                  onValueChange={setBoard}
                  options={[
                    ...boards.map((item) => ({ value: item.id, label: item.title })),
                    { value: NEW, label: t("new") },
                  ]}
                />
              )}
            </Field>
          )}
          {board === NEW ? (
            <Field label={t("newName")} required {...help("name", t("newName"))}>
              {(control) => (
                <Input
                  {...control}
                  value={name}
                  maxLength={DASHBOARD_MAX.title}
                  placeholder={t("newPlaceholder")}
                  onChange={(event) => {
                    setName(event.target.value);
                  }}
                  data-testid="save-chart-name"
                />
              )}
            </Field>
          ) : null}
          {failure === null ? null : <InlineAlert tone="danger">{errorText(failure)}</InlineAlert>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              {t("cancel")}
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={missing}
              loading={pending}
              data-testid="save-chart-save"
            >
              {t("save")}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
