"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui";
import type { ToolUse } from "../chat-rules";
import { AnswerText } from "./answer-text";
import { LiveTools } from "./chat-tools";

/** The answer that is being written now (5b: with what it is doing in the app), and "Stop" under it. */
export function LiveAnswer({
  text,
  tools = [],
  stopping = false,
  onStop,
}: {
  text: string;
  tools?: readonly ToolUse[];
  /** "Stop" was pressed: the answer is about to end. */
  stopping?: boolean;
  /** `null`: the answer of another person, in a conversation only read. */
  onStop: (() => void) | null;
}) {
  const t = useTranslations("ai.chat");
  return (
    <div className="flex flex-col gap-2" data-testid="chat-live" aria-busy>
      <div className="rounded-lg border border-border bg-surface px-3 py-2">
        {tools.length === 0 ? null : <LiveTools tools={tools} />}
        {text === "" ? (
          <p className="m-0 text-muted">{t("thinking")}</p>
        ) : (
          <AnswerText text={text} cursor />
        )}
      </div>
      {onStop === null ? null : (
        <div>
          <Button
            variant="secondary"
            size="sm"
            disabled={stopping}
            onClick={onStop}
            data-testid="chat-stop"
          >
            {t(stopping ? "stopping" : "stop")}
          </Button>
        </div>
      )}
    </div>
  );
}
