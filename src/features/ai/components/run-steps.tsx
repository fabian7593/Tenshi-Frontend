"use client";

import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui";
import type { RunStepView } from "../agents-rules";
import type { WebSource } from "../knowledge-rules";
import { useToolText } from "./run-texts";

/** The steps of a run as they come: what each one did, how it is and its credits (the page of the run and the chat). */
export function RunSteps({
  steps,
  webSource = "web",
}: {
  steps: readonly RunStepView[];
  /** Where the search of the web of this app looks. */
  webSource?: WebSource;
}) {
  const t = useTranslations("ai.runs.live");
  const toolText = useToolText(webSource);

  const stepText = (step: RunStepView): string => {
    if (step.kind === "user") return t("step.asked");
    if (step.kind === "limit") return t("step.limit");
    if (step.kind === "verifier" || step.kind === "critic") return t("step.checked");
    if (step.kind === "router") return t("step.routed");
    // A step that waits for the person or still works has no tool result yet
    if (step.status === "awaiting_approval") return t("step.waiting");
    if (step.status === "running" && step.tools.length === 0) return t("step.working");
    const names = (tools: RunStepView["tools"]) =>
      [...new Set(tools.map((item) => toolText.tool(item.name)))].join(", ");
    // A call the person rejected was not done: it never reads as used
    const used = step.tools.filter(
      (item) => item.status !== "rejected" && item.status !== "changes",
    );
    if (used.length > 0) return t("step.used", { tools: names(used) });
    const changed = step.tools.filter((item) => item.status === "changes");
    if (changed.length > 0) return t("step.changes", { tools: names(changed) });
    if (step.tools.length > 0) return t("step.rejected", { tools: names(step.tools) });
    return t("step.thought");
  };

  return (
    <ol
      className="m-0 flex list-none flex-col divide-y divide-border p-0"
      aria-live="polite"
      data-testid="ai-run-steps"
    >
      {steps.map((step) => (
        <li key={step.index} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{stepText(step)}</span>
          {/* A state this web does not know yet has no words: no badge rather than its code */}
          {t.has(`stepState.${step.status}`) ? (
            <Badge
              tone={
                step.status === "failed" || step.status === "rejected"
                  ? "danger"
                  : step.status === "ok"
                    ? "success"
                    : "warning"
              }
            >
              {t(`stepState.${step.status}`)}
            </Badge>
          ) : null}
          <span className="text-muted tabular-nums">
            {t("step.credits", { credits: step.credits })}
          </span>
        </li>
      ))}
    </ol>
  );
}
