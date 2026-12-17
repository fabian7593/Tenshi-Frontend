"use client";

import { useTranslations } from "next-intl";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";

/** The text of a refusal of the reports: a query that took too long or is not valid any more, or the shared one. */
export function useReportError(): (view: ErrorView) => string {
  const t = useTranslations("reports.problem");
  const errors = useErrorText();
  return (view) => {
    if (view.reason === "report_too_slow") return t("too_slow");
    if (view.reason === "report_query") return t("invalid");
    if (view.reason === "too_many_dashboards")
      return t("tooMany", { max: Number(view.facts?.max ?? 0) });
    return errors.text(view);
  };
}
