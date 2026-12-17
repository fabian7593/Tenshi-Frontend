"use client";

import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, ChipsInput, Field, IconButton, Input, Select } from "@/components/ui";
import type { ApiIssue } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { METRIC_PERIODS, type CreditRow, type LimitRow, type PlanDraft } from "../plan-draft";
import { useFieldHelp } from "./use-field-help";

type Change = (next: PlanDraft) => void;

/** What a person can do with each row of a list: change it, remove it. */
function replaceAt<T>(list: readonly T[], index: number, value: T): T[] {
  return list.map((item, at) => (at === index ? value : item));
}

/**
 * The limits every company has, with a field of their own: the people, and the client workspaces where the app has agencies.
 * One the app does not use shows only when the plan already has it.
 */
function CompanyLimits({
  draft,
  onChange,
  issues,
  shows,
}: {
  draft: PlanDraft;
  onChange: Change;
  issues: readonly ApiIssue[];
  shows: CompanyLimitsShown;
}) {
  const t = useTranslations("billing.editor.limits");
  const errors = useErrorText();
  const help = useFieldHelp("plan");
  const fields = (
    [
      { field: "members", on: shows.people },
      { field: "clientWorkspaces", on: shows.agencies },
    ] as const
  ).filter(({ field, on }) => on || draft[field] !== "");
  if (fields.length === 0) return null;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map(({ field }) => {
        const label = t(field);
        const problem = issues.find((item) => item.field === field);
        return (
          <Field
            key={field}
            label={label}
            {...help(field, label)}
            hint={t(`${field}Hint`)}
            error={problem === undefined ? undefined : errors.issueText(problem, label)}
          >
            {(control) => (
              <Input
                {...control}
                data-testid={`plan-limit-${field}`}
                inputMode="numeric"
                autoComplete="off"
                value={draft[field]}
                invalid={problem !== undefined}
                onChange={(event) => {
                  onChange({ ...draft, [field]: event.target.value });
                }}
              />
            )}
          </Field>
        );
      })}
    </div>
  );
}

/** Which limits of a company this app uses: the people (`TENANCY.SEATS`) and the client workspaces (it has agencies). */
export interface CompanyLimitsShown {
  people: boolean;
  agencies: boolean;
}

/** The limits of the plan: the ones of a company, and any other metric, how much of it, and over what period (the web writes `exports_per_month`). */
export function PlanLimits({
  draft,
  onChange,
  issues,
  shows,
}: {
  draft: PlanDraft;
  onChange: Change;
  issues: readonly ApiIssue[];
  shows: CompanyLimitsShown;
}) {
  const t = useTranslations("billing.editor.limits");
  const errors = useErrorText();
  const help = useFieldHelp("plan");
  const problem = issues.find((item) => item.field === "limits");
  const setRow = (index: number, row: LimitRow) => {
    onChange({ ...draft, limits: replaceAt(draft.limits, index, row) });
  };
  return (
    <div className="flex flex-col gap-3">
      <CompanyLimits draft={draft} onChange={onChange} issues={issues} shows={shows} />
      {draft.limits.length === 0 ? <p className="text-sm text-muted">{t("empty")}</p> : null}
      {draft.limits.map((row, index) => (
        <div
          key={index}
          data-testid="limit-row"
          className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 sm:grid-cols-[minmax(0,1fr)_7rem_9rem_auto]"
        >
          <Field
            label={t("name")}
            {...(index === 0 ? help("limitName", t("name")) : {})}
            className="col-span-2 sm:col-span-1"
          >
            {(control) => (
              <Input
                {...control}
                autoComplete="off"
                spellCheck={false}
                placeholder="exports"
                value={row.name}
                onChange={(event) => {
                  setRow(index, { ...row, name: event.target.value });
                }}
              />
            )}
          </Field>
          <Field label={t("amount")} {...(index === 0 ? help("limitAmount", t("amount")) : {})}>
            {(control) => (
              <Input
                {...control}
                inputMode="numeric"
                value={row.limit}
                onChange={(event) => {
                  setRow(index, { ...row, limit: event.target.value });
                }}
              />
            )}
          </Field>
          <Field label={t("period")} {...(index === 0 ? help("limitPeriod", t("period")) : {})}>
            {(control) => (
              <Select
                id={control.id}
                label={t("period")}
                value={row.period}
                onValueChange={(value) => {
                  setRow(index, { ...row, period: value as LimitRow["period"] });
                }}
                options={METRIC_PERIODS.map((value) => ({ value, label: t(`periods.${value}`) }))}
              />
            )}
          </Field>
          <IconButton
            label={t("remove")}
            onClick={() => {
              onChange({ ...draft, limits: draft.limits.filter((_, at) => at !== index) });
            }}
          >
            <Trash2 aria-hidden="true" />
          </IconButton>
        </div>
      ))}
      {problem === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {errors.issueText(problem, t("title"))}
        </p>
      )}
      <div>
        <Button
          variant="secondary"
          onClick={() => {
            onChange({
              ...draft,
              limits: [...draft.limits, { name: "", period: "month", limit: "" }],
            });
          }}
        >
          <Plus aria-hidden="true" />
          {t("add")}
        </Button>
      </div>
    </div>
  );
}

/** The features of the plan, as chips (each one is a name the app checks: `priority_matching`). */
export function PlanFeatures({
  draft,
  onChange,
  issues,
}: {
  draft: PlanDraft;
  onChange: Change;
  issues: readonly ApiIssue[];
}) {
  const t = useTranslations("billing.editor.features");
  const errors = useErrorText();
  const help = useFieldHelp("plan");
  const problem = issues.find((item) => item.field === "features");
  return (
    <Field
      label={t("title")}
      {...help("features", t("title"))}
      hint={t("hint")}
      error={problem === undefined ? undefined : errors.issueText(problem, t("title"))}
    >
      {(control) => (
        <ChipsInput
          {...control}
          label={t("title")}
          placeholder={t("placeholder")}
          value={draft.features}
          removeLabel={(item) => t("remove", { name: item })}
          onChange={(features) => {
            onChange({ ...draft, features });
          }}
        />
      )}
    </Field>
  );
}

/** Credits the plan gives at the start of each period (only where the module credits is on). */
export function PlanCredits({
  draft,
  onChange,
  issues,
}: {
  draft: PlanDraft;
  onChange: Change;
  issues: readonly ApiIssue[];
}) {
  const t = useTranslations("billing.editor.credits");
  const errors = useErrorText();
  const help = useFieldHelp("plan");
  const problem = issues.find((item) => item.field === "credits");
  const setRow = (index: number, row: CreditRow) => {
    onChange({ ...draft, credits: replaceAt(draft.credits, index, row) });
  };
  return (
    <div className="flex flex-col gap-3">
      {draft.credits.length === 0 ? <p className="text-sm text-muted">{t("empty")}</p> : null}
      {draft.credits.map((row, index) => (
        <div
          key={index}
          data-testid="credit-row"
          className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-3"
        >
          <Field label={t("type")} {...(index === 0 ? help("creditType", t("type")) : {})}>
            {(control) => (
              <Input
                {...control}
                autoComplete="off"
                spellCheck={false}
                placeholder="ai"
                value={row.type}
                onChange={(event) => {
                  setRow(index, { ...row, type: event.target.value });
                }}
              />
            )}
          </Field>
          <Field label={t("amount")} {...(index === 0 ? help("creditAmount", t("amount")) : {})}>
            {(control) => (
              <Input
                {...control}
                inputMode="numeric"
                value={row.credits}
                onChange={(event) => {
                  setRow(index, { ...row, credits: event.target.value });
                }}
              />
            )}
          </Field>
          <IconButton
            label={t("remove")}
            onClick={() => {
              onChange({ ...draft, credits: draft.credits.filter((_, at) => at !== index) });
            }}
          >
            <Trash2 aria-hidden="true" />
          </IconButton>
        </div>
      ))}
      {problem === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {errors.issueText(problem, t("title"))}
        </p>
      )}
      <div>
        <Button
          variant="secondary"
          onClick={() => {
            onChange({ ...draft, credits: [...draft.credits, { type: "", credits: "" }] });
          }}
        >
          <Plus aria-hidden="true" />
          {t("add")}
        </Button>
      </div>
    </div>
  );
}
