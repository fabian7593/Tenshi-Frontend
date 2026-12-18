"use client";

import { useTranslations } from "next-intl";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";

/** What the person was doing: the same refusal of the backend means something else in each place. */
export type Doing = "create" | "write" | "decide" | "preview";

/** What went wrong, in the words of what the person was doing. */
export function usePromptError(): (view: ErrorView, doing: Doing) => string {
  const t = useTranslations("aiPrompts.errors");
  const errors = useErrorText();
  return (view, doing) => {
    if (view.reason === "prompt_changed") return t("changed");
    if (view.reason === "prompt_conflict") return t(`conflict.${doing}`);
    if (view.reason === "prompt_invalid") return t(`invalid.${doing}`);
    if (view.kind === "notFound") return t("gone");
    return errors.text(view);
  };
}
