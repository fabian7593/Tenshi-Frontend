"use client";

import { Trash2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Field, IconButton, Input } from "@/components/ui";
import type { ApiIssue } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { metricOf, type PlanDraft } from "../plan-draft";
import {
  isNamedLimit,
  limitFields,
  limitName,
  type LimitOption,
  type PlanOptions,
} from "../plan-options";
import { Folded } from "./folded";
import { AddOwnLimit } from "./plan-own";
import { useFieldHelp, type FieldHelp } from "./use-field-help";

type Change = (next: PlanDraft) => void;

/** A whole number with its name, its (i) and what an empty field means. */
function LimitField({
  label,
  help,
  hint,
  value,
  issue,
  testId,
  onChange,
}: {
  label: string;
  help?: FieldHelp;
  hint: string;
  value: string;
  issue: ApiIssue | undefined;
  testId: string;
  onChange: (value: string) => void;
}) {
  const errors = useErrorText();
  return (
    <Field
      label={label}
      {...help}
      hint={hint}
      error={issue === undefined ? undefined : errors.issueText(issue, label)}
    >
      {(control) => (
        <Input
          {...control}
          data-testid={testId}
          inputMode="numeric"
          autoComplete="off"
          value={value}
          invalid={issue !== undefined}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      )}
    </Field>
  );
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
  const help = useFieldHelp("plan");
  const fields = (
    [
      { field: "members", on: shows.people },
      { field: "clientWorkspaces", on: shows.agencies },
    ] as const
  ).filter(({ field, on }) => on || draft[field] !== "");
  return fields.map(({ field }) => (
    <LimitField
      key={field}
      testId={`plan-limit-${field}`}
      label={t(field)}
      help={help(field, t(field))}
      hint={t(`${field}Hint`)}
      value={draft[field]}
      issue={issues.find((item) => item.field === field)}
      onChange={(value) => {
        onChange({ ...draft, [field]: value });
      }}
    />
  ));
}

/** Which limits of a company this app uses: the people (`TENANCY.SEATS`) and the client workspaces (it has agencies). */
export interface CompanyLimitsShown {
  people: boolean;
  agencies: boolean;
}

/** [draft] with [value] in the limit [metric]; an empty value takes the limit out of the plan. */
function withLimit(draft: PlanDraft, option: LimitOption, value: string): PlanDraft {
  const at = draft.limits.findIndex((row) => metricOf(row) === option.metric);
  if (value.trim() === "")
    return { ...draft, limits: draft.limits.filter((_, index) => index !== at) };
  const suffix = option.period === "lifetime" ? "" : `_per_${option.period}`;
  const row = {
    name: option.metric.slice(0, option.metric.length - suffix.length),
    period: option.period,
    limit: value,
  };
  return {
    ...draft,
    limits:
      at < 0
        ? [...draft.limits, row]
        : draft.limits.map((item, index) => (index === at ? row : item)),
  };
}

/**
 * The limits of the plan: the ones the app knows by name (the backend says them, `GET /plan/options`), each one with its field;
 * the ones that already have a sensible value, folded; and the ones of the app that nobody declared, with their row.
 */
export function PlanLimits({
  draft,
  onChange,
  issues,
  shows,
  options,
}: {
  draft: PlanDraft;
  onChange: Change;
  issues: readonly ApiIssue[];
  shows: CompanyLimitsShown;
  options: PlanOptions;
}) {
  const t = useTranslations("billing.editor.limits");
  const words = useTranslations("billing.help");
  const errors = useErrorText();
  const format = useFormatter();
  const metrics = draft.limits.map(metricOf);
  const own = new Set(["members", "client_workspaces"]);
  const fields = limitFields(options, metrics);
  const main = fields.main.filter((item) => !own.has(item.metric));
  const unnamed = draft.limits.filter((row) => !isNamedLimit(options, metricOf(row)));
  const problem = issues.find((item) => item.field === "limits");
  const valueOf = (metric: string) =>
    draft.limits.find((row) => metricOf(row) === metric)?.limit ?? "";

  const field = (option: LimitOption) => {
    const label = t(`named.${option.period}`, { name: option.name });
    const empty =
      option.whenEmpty === "none"
        ? t("whenEmpty.none")
        : option.whenEmpty === "default" && option.defaultValue !== null
          ? t("whenEmpty.default", { value: format.number(option.defaultValue) })
          : t("whenEmpty.unlimited");
    return (
      <LimitField
        key={option.metric}
        testId={`plan-limit-${option.metric}`}
        label={label}
        help={
          option.description === null
            ? undefined
            : {
                help: option.description,
                helpLabel: words("label", { field: label }),
                exampleLabel: words("example"),
              }
        }
        hint={option.available ? empty : t("off")}
        value={valueOf(option.metric)}
        issue={issues.find((item) => item.field === `limits.${option.metric}`)}
        onChange={(value) => {
          onChange(withLimit(draft, option, value));
        }}
      />
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <CompanyLimits draft={draft} onChange={onChange} issues={issues} shows={shows} />
        {main.map(field)}
      </div>
      {fields.more.length === 0 ? null : (
        <Folded
          title={t("more")}
          open={fields.more.some(
            (item) =>
              valueOf(item.metric) !== "" ||
              issues.some((one) => one.field === `limits.${item.metric}`),
          )}
        >
          <div className="grid gap-4 sm:grid-cols-2">{fields.more.map(field)}</div>
        </Folded>
      )}
      {unnamed.length === 0 ? null : (
        <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
          <div className="flex flex-col gap-0.5">
            <span className="text-sm font-semibold">{t("own.title")}</span>
            <span className="text-[13px] text-muted">{t("own.kept")}</span>
          </div>
          {unnamed.map((row) => {
            const metric = metricOf(row);
            const label = t(`named.${row.period}`, { name: limitName(metric, row.period) });
            const option: LimitOption = {
              metric,
              period: row.period,
              whenEmpty: "unlimited",
              defaultValue: null,
              max: null,
              name: label,
              description: null,
              group: "app",
              declared: false,
              available: true,
            };
            return (
              <div
                key={metric}
                data-testid="limit-row"
                className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3"
              >
                <Field
                  label={label}
                  error={(() => {
                    const found = issues.find((item) => item.field === `limits.${metric}`);
                    return found === undefined ? undefined : errors.issueText(found, label);
                  })()}
                >
                  {(control) => (
                    <Input
                      {...control}
                      inputMode="numeric"
                      value={row.limit}
                      onChange={(event) => {
                        const value = event.target.value;
                        onChange({
                          ...draft,
                          limits: draft.limits.map((item) =>
                            metricOf(item) === metric ? { ...item, limit: value } : item,
                          ),
                        });
                      }}
                    />
                  )}
                </Field>
                <IconButton
                  label={t("removeNamed", { name: label })}
                  onClick={() => {
                    onChange(withLimit(draft, option, ""));
                  }}
                >
                  <Trash2 aria-hidden="true" />
                </IconButton>
              </div>
            );
          })}
        </div>
      )}
      {problem === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {errors.issueText(problem, t("title"))}
        </p>
      )}
      <AddOwnLimit draft={draft} onChange={onChange} />
    </div>
  );
}
