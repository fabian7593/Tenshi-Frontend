"use client";

import { Check, Copy, RefreshCw, SearchX } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, IconButton, InfoTip } from "@/components/ui";
import { useCopy } from "@/components/ui/use-copy";
import { cn } from "@/components/ui/cn";
import { citationName, type ChatMessage as Message } from "../chat-rules";
import { AnswerText } from "./answer-text";
import { CitationDialog } from "./citation-dialog";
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
  sourcesHref = null,
}: {
  message: Message;
  conversationId: string | null;
  feedback: FeedbackOptions | null;
  /** "Another answer": only for the last answer, while nothing else is being written. */
  onAgain: (() => void) | null;
  /** The page of the sources, offered from a citation opened (null: the person may not open it). */
  sourcesHref?: string | null;
}) {
  const t = useTranslations("ai.chat");
  const [opened, setOpened] = useState<number | null>(null);
  const sources = message.citations.filter((citation) => citationName(citation) !== "");
  const open = message.citations.find((citation) => citation.n === opened) ?? null;
  return (
    <div className="flex flex-col gap-1" data-testid="chat-answer">
      <div className="rounded-lg border border-border bg-surface px-3 py-2">
        <AnswerText text={message.content} citations={message.citations} onCite={setOpened} />
        {sources.length > 0 ? (
          <ol
            className="m-0 mt-2 flex flex-col gap-0.5 border-t border-border ps-0 pt-2 text-xs text-muted"
            aria-label={t("cite.list")}
          >
            {sources.map((citation) => (
              <li key={citation.n} className="list-none">
                <button
                  type="button"
                  onClick={() => {
                    setOpened(citation.n);
                  }}
                  className="text-start hover:text-text hover:underline focus-visible:outline-2 focus-visible:outline-accent [overflow-wrap:anywhere]"
                  data-testid="chat-source"
                >
                  <span className="font-semibold">[{citation.n}]</span> {citationName(citation)}
                  {citation.attachment ? ` · ${t("cite.attachment")}` : ""}
                  {citation.fromAgency ? ` · ${t("cite.agency")}` : ""}
                </button>
              </li>
            ))}
          </ol>
        ) : null}
      </div>
      {open === null ? null : (
        <CitationDialog
          citation={open}
          sourcesHref={sourcesHref}
          onClose={() => {
            setOpened(null);
          }}
        />
      )}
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

/**
 * P9, the sources had nothing about the question: the model was not called and nothing was charged nor stored. The way
 * out: ask it again without the sources (only when they were read), or add the file that has the answer.
 */
export function NoSourcesNote({
  sources,
  busy,
  onWithout,
  sourcesHref,
}: {
  /** Whether the question read the sources (else only the attachments of the conversation). */
  sources: boolean;
  busy: boolean;
  onWithout: () => void;
  /** The page of the sources, when the person may add a file there. */
  sourcesHref: string | null;
}) {
  const t = useTranslations("ai.chat.missed");
  return (
    <div
      className="flex flex-col gap-2 rounded-lg border border-border bg-surface px-3 py-3"
      role="status"
      data-testid="chat-no-sources"
    >
      <p className="m-0 flex items-start gap-2 font-semibold">
        <SearchX className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
        {sources ? t("title") : t("titleFiles")}
      </p>
      <p className="m-0 text-sm text-muted">{sources ? t("body") : t("bodyFiles")}</p>
      <div className="flex flex-wrap gap-2">
        {sources ? (
          <Button
            variant="primary"
            size="sm"
            disabled={busy}
            onClick={onWithout}
            data-testid="chat-ask-without"
          >
            {t("without")}
          </Button>
        ) : null}
        {sourcesHref === null ? null : (
          <Button variant="secondary" size="sm" asChild>
            <Link href={sourcesHref}>{t("addFile")}</Link>
          </Button>
        )}
      </div>
    </div>
  );
}
