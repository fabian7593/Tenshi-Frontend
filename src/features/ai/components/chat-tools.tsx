"use client";

import { AppWindow, Ban, Check, Loader2, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/components/ui/cn";
import type { ToolUse } from "../chat-rules";
import { useToolText } from "./run-texts";

/** 5b: the tools of the app a live answer is using, each with how it goes. */
export function LiveTools({ tools }: { tools: readonly ToolUse[] }) {
  const t = useTranslations("ai.chat.tools");
  const names = useToolText();
  return (
    <ul className="m-0 mb-1 flex list-none flex-col gap-1 p-0" data-testid="chat-live-tools">
      {tools.map((tool, index) => {
        const running = tool.status === "running";
        const Icon = running ? Loader2 : tool.status === "ok" ? Check : Ban;
        return (
          <li
            key={`${tool.name}-${String(index)}`}
            className="flex items-center gap-1.5 text-sm text-muted"
          >
            <Icon className={cn("size-4 shrink-0", running ? "animate-spin" : "")} aria-hidden />
            {t(running ? "using" : tool.status === "ok" ? "done" : "failed", {
              tool: names.tool(tool.name),
            })}
          </li>
        );
      })}
    </ul>
  );
}

/** 5b: under an answer, what it did in the app; a change the person rejected was not done, and it says so. */
export function UsedTools({ tools }: { tools: readonly ToolUse[] }) {
  const t = useTranslations("ai.chat.tools");
  const names = useToolText();
  const list = (keep: (tool: ToolUse) => boolean) =>
    [...new Set(tools.filter(keep).map((tool) => names.tool(tool.name)))].join(", ");
  const used = list((tool) => tool.status === "ok");
  const rejected = list((tool) => tool.status === "rejected");
  return (
    <>
      {used === "" ? null : (
        <p
          className="m-0 mt-2 flex items-start gap-1.5 text-xs text-muted"
          data-testid="chat-used-app"
        >
          <AppWindow className="mt-px size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 [overflow-wrap:anywhere]">{t("used", { tools: used })}</span>
        </p>
      )}
      {rejected === "" ? null : (
        <p
          className="m-0 mt-2 flex items-start gap-1.5 text-xs text-muted"
          data-testid="chat-rejected-app"
        >
          <Ban className="mt-px size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 [overflow-wrap:anywhere]">
            {t("rejected", { tools: rejected })}
          </span>
        </p>
      )}
    </>
  );
}

/** 5b: the answer says that it did something in the app and no tool changed anything: the app says so, not the model. */
export function NothingChanged() {
  const t = useTranslations("ai.chat.tools");
  return (
    <p
      className="m-0 mt-2 flex items-start gap-1.5 rounded-md border border-warning/40 bg-warning/10 px-2.5 py-2 text-sm"
      data-testid="chat-unconfirmed"
    >
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      <span className="min-w-0">{t("nothingChanged")}</span>
    </p>
  );
}
