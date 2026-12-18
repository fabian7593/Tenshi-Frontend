"use client";

import { useTranslations } from "next-intl";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";

/** The plan of the company does not include sharing (`data.reason` of a 403). */
const NOT_IN_PLAN = "not_in_plan";
/** The field of the people chosen: one of them is not an active member any more. */
const PEOPLE_FIELD = "user_ids";

/** The text of a refusal of sharing, in plain words; anything else is the shared one. */
export function useShareError(): (view: ErrorView) => string {
  const t = useTranslations("ai.share.error");
  const errors = useErrorText();
  return (view) => {
    if (view.reason === NOT_IN_PLAN) return t("plan");
    if (view.issues?.some((issue) => issue.field === PEOPLE_FIELD) === true) return t("people");
    return view.kind === "notFound" ? t("gone") : errors.text(view);
  };
}
