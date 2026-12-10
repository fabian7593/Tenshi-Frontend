"use client";

import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { TemplateState } from "../template-actions";

/**
 * The texts of a refused save: what goes under a field of the screen (`fields`), and what goes on top because it is about
 * the whole version (`version_exists`, `invalid_language`...) or about something the screen does not show.
 */
export function useTemplateErrors(state: TemplateState | null, shown: readonly string[]) {
  const t = useTranslations("notification");
  const codes = useTranslations("auth.fields");
  const errors = useErrorText();
  const failed = state === null || state.ok ? null : state;
  const view = failed !== null && "view" in failed ? failed.view : undefined;
  const reasons = t.raw("errors.reasons") as Record<string, string>;
  const reason =
    view === undefined
      ? undefined
      : view.reason !== undefined && Object.hasOwn(reasons, view.reason)
        ? reasons[view.reason]
        : view.kind === "notFound"
          ? t("errors.notFound")
          : errors.text(view);

  const errorOf = (name: string): string | undefined => {
    if (failed === null) return undefined;
    if ("fields" in failed) {
      const code = failed.fields[name];
      return code === undefined ? undefined : codes(code);
    }
    const issue = failed.view.issues?.find((item) => item.field === name);
    // A notice of the system says which data of the text it does not have: the list of the ones it has is on the screen
    if (issue?.params?.reason === "unknown_variable")
      return t("notice.unknownVariable", { variable: String(issue.params.variable) });
    if (issue !== undefined) return errors.issueText(issue, t(`fields.${name}`));
    return failed.view.field === name ? reason : undefined;
  };
  const top = view !== undefined && !shown.some((name) => errorOf(name) !== undefined);
  return { errorOf, top: top ? reason : undefined };
}
