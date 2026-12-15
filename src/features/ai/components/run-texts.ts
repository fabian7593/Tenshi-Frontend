"use client";

import { useTranslations } from "next-intl";
import type { ErrorView } from "@/lib/api-error";

/** The text of a refusal of a run the web knows (`not_failed`, `not_paused`, no credits...), else `null`. */
export function useRunErrorText() {
  const t = useTranslations("ai.runs.errors");
  return (view: ErrorView): string | null =>
    view.reason !== undefined && t.has(view.reason) ? t(view.reason) : null;
}

/** The name of a tool of the app and of its arguments in words (a tool the web does not know keeps its own name). */
export function useToolText() {
  const tools = useTranslations("ai.runs.tools");
  const args = useTranslations("ai.runs.args");
  return {
    tool: (name: string) => (tools.has(name) ? tools(name) : name),
    argument: (name: string) => (args.has(name) ? args(name) : name),
  };
}
