"use client";

import { Check, Copy, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button, IconButton, InfoTip } from "@/components/ui";
import { useCopy } from "@/components/ui/use-copy";
import { cn } from "@/components/ui/cn";
import type { ChatMessage as Message } from "../chat-rules";
import { AnswerText } from "./answer-text";
import { FeedbackButtons, type FeedbackOptions } from "./feedback-buttons";

/** Copy an answer as it was written. */
function CopyAnswer({ text }: { text: string }) {
  const t = useTranslations("ai.chat");
  const { copied, copy } = useCopy(text);
  return (
    <IconButton
      label={copied ? t("copied") : t("copy")}
      variant="ghost"
      onClick={copy}
      data-testid="chat-copy"
    >
      {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
    </IconButton>
  );
}

/** A question of the person: on the end side, in a soft bubble. */
export function QuestionBubble({ text }: { text: string }) {
  return (
    <div className="flex justify-end" data-testid="chat-question">
      <div className="max-w-[85%] rounded-lg bg-accent-soft px-3 py-2 text-text">
        <AnswerText text={text} plain />
      </div>
    </div>
  );
}

/** The answer that is being written now, with "Stop" under it. */
export function LiveAnswer({ text, onStop }: { text: string; onStop: () => void }) {
  const t = useTranslations("ai.chat");
  return (
    <div className="flex flex-col gap-2" data-testid="chat-live" aria-busy>
      <div className="rounded-lg border border-border bg-surface px-3 py-2">
        {text === "" ? (
          <p className="m-0 text-muted">{t("thinking")}</p>
        ) : (
          <AnswerText text={text} cursor />
        )}
      </div>
      <div>
        <Button variant="secondary" size="sm" onClick={onStop} data-testid="chat-stop">
          {t("stop")}
        </Button>
      </div>
    </div>
  );
}

/**
 * An answer of the AI: its text with its citations, and under it what it cost, "Copy", "Another answer" (only the last
 * one, in a conversation of mine) and "Useful / Not useful" (when the piece is on). A stopped answer says so.
 */
export function AnswerMessage({
  message,
  conversationId,
  feedback,
  onAgain,
}: {
  message: Message;
  conversationId: string | null;
  feedback: FeedbackOptions | null;
  /** "Another answer": only for the last answer, while nothing else is being written. */
  onAgain: (() => void) | null;
}) {
  const t = useTranslations("ai.chat");
  const sources = message.citations.filter((citation) => citation.title ?? citation.source);
  return (
    <div className="flex flex-col gap-1" data-testid="chat-answer">
      <div className="rounded-lg border border-border bg-surface px-3 py-2">
        <AnswerText text={message.content} citations={message.citations} />
        {sources.length > 0 ? (
          <ol className="m-0 mt-2 flex flex-col gap-0.5 border-t border-border ps-0 pt-2 text-xs text-muted">
            {sources.map((citation) => (
              <li key={citation.n} className="list-none">
                <span className="font-semibold">[{citation.n}]</span>{" "}
                {citation.title ?? citation.source}
              </li>
            ))}
          </ol>
        ) : null}
      </div>
      <div
        className={cn("flex flex-wrap items-center gap-1 text-xs text-muted")}
        data-testid="chat-answer-row"
      >
        {message.kind === "stopped" ? <span data-testid="chat-stopped">{t("stopped")}</span> : null}
        {message.kind === "stopped" && message.credits > 0 ? <span aria-hidden>·</span> : null}
        {message.credits > 0 ? (
          <span data-testid="chat-cost">{t("credits", { count: message.credits })}</span>
        ) : null}
        {message.credits > 0 && message.tokens !== null ? (
          <InfoTip
            label={t("costWhy")}
            help={
              <span className="flex flex-col gap-1" data-testid="chat-cost-why">
                <span>
                  {t("costHelp", { input: message.tokens.input, output: message.tokens.output })}
                </span>
                <Link href="/credits#ai-cost" className="text-accent underline">
                  {t("costLink")}
                </Link>
              </span>
            }
          />
        ) : null}
        {message.content === "" ? null : <CopyAnswer text={message.content} />}
        {onAgain === null ? null : (
          <IconButton
            label={t("another")}
            variant="ghost"
            onClick={onAgain}
            data-testid="chat-again"
          >
            <RefreshCw aria-hidden />
          </IconButton>
        )}
        {feedback !== null && message.id !== null && conversationId !== null ? (
          <FeedbackButtons
            key={message.id}
            conversationId={conversationId}
            messageId={message.id}
            initial={message.feedback}
            options={feedback}
          />
        ) : null}
      </div>
    </div>
  );
}
