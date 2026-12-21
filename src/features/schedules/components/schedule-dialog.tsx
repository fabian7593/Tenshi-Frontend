"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState, useTransition } from "react";
import { Button, Dialog, Field, InlineAlert, Select, Switch, toast } from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { useHelp } from "@/lib/i18n/use-help";
import {
  askOf,
  blanksOf,
  effectiveChoice,
  readTaskValues,
  TaskFields,
  type TaskField,
  type TaskProblem,
} from "@/features/ai";
import { PeriodFields } from "@/features/reports";
import { runScheduleAction, saveScheduleAction, scheduleWrittenAction } from "../actions/schedules";
import {
  FILES,
  readDraft,
  targetOf,
  whenOf,
  WRITE,
  type DraftProblem,
  type FileFormat,
  type Kind,
  type ScheduleDraft,
  type When,
} from "../rules";
import { useScheduleError, useScheduleText } from "../use-schedule-text";
import { MoreOptions } from "./more-options";
import { WhatFields, type Writer } from "./what-fields";
import { WhenFields } from "./when-fields";

/** Something that may be scheduled: a task with its blanks, or a dashboard. */
export interface Target {
  kind: Kind;
  id: string;
  title: string;
  fields: readonly TaskField[];
  /** What a task of the person asks, to recognize it; null for the others. */
  mine: string | null;
}

const NO_FILE = "none";

/**
 * P23, the window of a schedule: what (written here or chosen), when and how it arrives; the clock and the most it may
 * spend wait under "More options". It says in words when it will run, and may run it once now, to see its result.
 */
export function ScheduleDialog({
  id,
  initial,
  targets,
  files,
  credits,
  writer,
  onClose,
  onSaved,
}: {
  /** null: a new one. */
  id: string | null;
  initial: ScheduleDraft;
  targets: readonly Target[];
  /** The files a dashboard may arrive with; none when the app sends none. */
  files: readonly FileFormat[];
  /** The most credits a task may spend each time, and the ones of an empty box; null: the app does not count credits. */
  credits: { max: number; whenEmpty: number } | null;
  /** null: this person may not write tasks, so they only choose one. */
  writer: Writer | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("schedules.form");
  const help = useHelp("schedules.help");
  const kinds = useTranslations("schedules.kind");
  const text = useScheduleText();
  const errorText = useScheduleError();
  const options = useMemo(() => {
    const several = new Set(targets.map((target) => target.kind)).size > 1;
    return targets.map((target) => ({
      value: `${target.kind}:${target.id}`,
      label: several ? `${kinds(target.kind)}: ${target.title}` : target.title,
    }));
  }, [targets, kinds]);
  const [draft, setDraft] = useState<ScheduleDraft>(() =>
    initial.target === WRITE || options.some((option) => option.value === initial.target)
      ? initial
      : { ...initial, target: "", values: {} },
  );
  const [problems, setProblems] = useState<readonly DraftProblem[]>([]);
  const [blanks, setBlanks] = useState<Record<string, TaskProblem>>({});
  const [failure, setFailure] = useState<ErrorView | null>(null);
  const [uses, setUses] = useState(() =>
    writer === null || writer.knowledge === null ? null : effectiveChoice(writer.knowledge, {}),
  );
  const [more, setMore] = useState(false);
  const [pending, start] = useTransition();
  const writing = draft.target === WRITE;
  const when = whenOf(draft);
  const said = (value: When) => `${text.when(value)} · ${text.zone(value.timeZone)}`;
  const chosen = targetOf(draft.target);
  const target = targets.find((item) => item.kind === chosen?.kind && item.id === chosen.id);
  const change = (next: Partial<ScheduleDraft>) => {
    setDraft((now) => ({ ...now, ...next }));
    setProblems([]);
    setFailure(null);
  };
  const save = (runNow: boolean) => {
    const values = readTaskValues(target?.fields ?? [], draft.values);
    const read = readDraft({ ...draft, values: values.values }, credits?.max ?? Infinity);
    // At that time nobody is there to fill a blank
    const open = writing && blanksOf(draft.written).length > 0;
    const wrong = [...(read.ok ? [] : read.problems), ...(open ? (["blanks"] as const) : [])];
    setBlanks(values.problems);
    setProblems(wrong);
    if (wrong.includes("credits")) setMore(true);
    if (!read.ok || wrong.length > 0 || Object.keys(values.problems).length > 0) return;
    start(async () => {
      const ask = askOf(writer?.knowledge ?? null, uses);
      const result = writing
        ? await scheduleWrittenAction(read.body, {
            text: draft.written,
            uses: Object.values(ask).includes(true) ? ask : null,
          })
        : await saveScheduleAction(id, read.body);
      if (result.ok !== true) {
        setFailure(result.view);
        return;
      }
      const ran = runNow ? await runScheduleAction(result.value) : null;
      if (ran !== null && ran.ok !== true) toast({ tone: "danger", title: errorText(ran.view) });
      else
        toast({
          tone: "success",
          title:
            ran === null
              ? t("saved", { when: when === null ? "" : text.when(when) })
              : t("savedAndRun"),
        });
      onSaved();
    });
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t(id === null ? "new" : "edit")}
      description={t(target?.kind === "dashboard" ? "dashboardHint" : "taskHint")}
      className="max-w-xl"
    >
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          save(false);
        }}
        data-testid="schedule-dialog"
      >
        <WhatFields
          draft={draft}
          target={target}
          options={options}
          writer={writer}
          free={id === null && initial.target === WRITE}
          uses={uses}
          problems={problems}
          onChange={(next) => {
            setBlanks({});
            change(next);
          }}
          onUses={setUses}
        />
        {target === undefined ? null : (
          <TaskFields
            fields={target.fields}
            values={draft.values}
            problems={blanks}
            onChange={(name, value) => {
              setBlanks(
                Object.fromEntries(Object.entries(blanks).filter(([field]) => field !== name)),
              );
              change({ values: { ...draft.values, [name]: value } });
            }}
          />
        )}
        {target?.kind === "dashboard" ? (
          <div className="flex flex-col gap-2">
            <div className="grid gap-4 sm:grid-cols-2">
              <PeriodFields
                label={t("period")}
                value={draft.period}
                each
                onChange={(period) => {
                  change({ period });
                }}
              />
            </div>
            {problems.includes("period") ? (
              <p role="alert" className="m-0 text-sm text-danger">
                {t("problem.period")}
              </p>
            ) : null}
          </div>
        ) : null}
        <WhenFields draft={draft} problems={problems} onChange={change} />
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="m-0 text-sm font-medium">{t("email")}</p>
            <p className="m-0 text-sm text-muted">{t("emailHint")}</p>
          </div>
          <Switch
            checked={draft.email}
            label={t("email")}
            onCheckedChange={(email) => {
              change({ email });
            }}
          />
        </div>
        {target?.kind === "dashboard" && draft.email && files.length > 0 ? (
          <Field label={t("file")} {...help("file", t("file"))}>
            {(control) => (
              <Select
                id={control.id}
                label={t("file")}
                value={draft.file ?? NO_FILE}
                onValueChange={(value) => {
                  change({ file: FILES.find((file) => file === value) ?? null });
                }}
                options={[
                  { value: NO_FILE, label: t("files.none") },
                  ...files.map((file) => ({ value: file, label: t(`files.${file}`) })),
                ]}
              />
            )}
          </Field>
        ) : null}
        <MoreOptions
          draft={draft}
          open={more}
          onOpen={setMore}
          credits={writing || target?.kind === "task" ? credits : null}
          wrong={problems.includes("credits")}
          onChange={change}
        />
        {when === null ? null : (
          <p
            className="m-0 rounded-md bg-accent-soft px-3 py-2 text-sm"
            aria-live="polite"
            data-testid="schedule-summary"
          >
            {t("summary", { when: said(when) })}
          </p>
        )}
        {failure === null ? null : <InlineAlert tone="danger">{errorText(failure)}</InlineAlert>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => {
              save(true);
            }}
            data-testid="schedule-save-run"
          >
            {t(id === null ? "saveAndRun" : "saveChangesAndRun")}
          </Button>
          <Button type="submit" variant="primary" loading={pending} data-testid="schedule-save">
            {t(id === null ? "save" : "saveChanges")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
