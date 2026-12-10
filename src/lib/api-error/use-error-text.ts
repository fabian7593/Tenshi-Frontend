"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import { joinSentences } from "../i18n/format";
import { FIELD_ERROR_CODES, type ApiIssue, type ErrorView, type FieldErrorCode } from "./read";

const NEEDS: Partial<Record<FieldErrorCode, readonly string[]>> = {
  too_long: ["max"],
  too_short: ["min"],
  out_of_range: ["min", "max"],
};

const isFieldCode = (code: string): code is FieldErrorCode =>
  (FIELD_ERROR_CODES as readonly string[]).includes(code);

const hasNumbers = (issue: ApiIssue, names: readonly string[]): boolean =>
  names.every((name) => typeof issue.params?.[name] === "number");

/**
 * The texts of the errors of the backend, from `errors` of the messages (specs/110, section 11). Never the `info` of
 * the API: a code the web does not know shows the generic, friendly error, and a field name is never shown (the label
 * comes from `errors.labels`, and without one the text has no label).
 */
export function useErrorText() {
  const t = useTranslations("errors");
  const format = useFormatter();
  const locale = useLocale();

  /** Text under a field for one issue. `label` overrides the shared label of the field. */
  const issueText = (issue: ApiIssue, label?: string): string => {
    const code: FieldErrorCode = isFieldCode(issue.code) ? issue.code : "invalid";
    const needs = NEEDS[code];
    const usable: FieldErrorCode =
      needs === undefined || hasNumbers(issue, needs) ? code : "invalid";
    const known =
      label ?? (t.has(`labels.${issue.field}`) ? t(`labels.${issue.field}`) : undefined);
    const params = { min: 0, max: 0, ...issue.params };
    return known === undefined
      ? t(`fieldBare.${usable}`, params)
      : t(`field.${usable}`, { ...params, label: known });
  };

  const reasonText = (view: ErrorView): string | null => {
    if (view.reason === undefined || !t.has(`reason.${view.reason}`)) return null;
    // The backend sends a moment as an ISO date: the person reads it as a day in their language
    const free = new Date(String(view.facts?.available_at));
    const available_at = Number.isNaN(free.getTime())
      ? ""
      : format.dateTime(free, { dateStyle: "long" });
    return t(`reason.${view.reason}`, { limit: 0, used: 0, ...view.facts, available_at });
  };

  /** The text of a whole failed call: the reason, else the wrong fields, else what the kind of failure says. */
  const text = (view: ErrorView | undefined): string => {
    if (view === undefined) return t("generic");
    const byReason = reasonText(view);
    if (byReason !== null) return byReason;
    if (view.issues !== undefined && view.issues.length > 0)
      return joinSentences(
        view.issues.map((issue) => issueText(issue)),
        locale,
      );
    if (view.kind === "tooMany") return t("tooManyRequests");
    if (view.kind === "unavailable") return t("backendUnavailable");
    if (view.kind === "forbidden") return t("noPermission");
    return t("generic");
  };

  /** The text of a failed call when there is one, else `fallback` (the text of the form's own error key). */
  const orElse = (view: ErrorView | undefined, fallback: string): string =>
    view === undefined ? fallback : text(view);

  return { text, orElse, issueText, reasonText };
}
