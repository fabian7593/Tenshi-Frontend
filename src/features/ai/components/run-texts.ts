"use client";

import { useTranslations } from "next-intl";
import type { ErrorView } from "@/lib/api-error";
import type { WebSource } from "../knowledge-rules";

/** The text of a refusal of a run the web knows (`not_failed`, `not_paused`, no credits...), else `null`. */
export function useRunErrorText() {
  const t = useTranslations("ai.runs.errors");
  return (view: ErrorView): string | null =>
    view.reason !== undefined && t.has(view.reason) ? t(view.reason) : null;
}

/**
 * The name of a tool of the app and of its arguments in words. One the app gave no words to (`ai.runs.tools` and
 * `ai.runs.args` of the messages) reads as "An action of this app": its technical name is never shown. `webSource`: where
 * the search of the web of this app looks.
 */
export function useToolText(webSource: WebSource = "web") {
  const t = useTranslations("ai.runs");
  const tools = useTranslations("ai.runs.tools");
  const args = useTranslations("ai.runs.args");
  return {
    tool: (name: string) => {
      if (name === "search_web" && webSource === "wikipedia") return t("searchWikipedia");
      return tools.has(name) ? tools(name) : t("unknownTool");
    },
    argument: (name: string) => (args.has(name) ? args(name) : t("unknownArgument")),
  };
}
