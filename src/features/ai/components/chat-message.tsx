"use client";

import { Check, Copy, ExternalLink, Info, RefreshCw, SearchX, ShieldAlert } from "lucide-react";
import Link from "@/components/ui/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, IconButton, InfoTip } from "@/components/ui";
import { useCopy } from "@/components/ui/use-copy";
import { cn } from "@/components/ui/cn";
import { ReportCard } from "@/features/reports";
import { citationName, notInFiles, type ChatMessage as Message } from "../chat-rules";
import { drewChart } from "../sharing-rules";
import { AnswerText } from "./answer-text";
import { NothingChanged, UsedTools } from "./chat-tools";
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

/** 3.1.27: a question without an answer (the server stopped, or it could not be answered), and "Ask it again". */
export function Unanswered({ note, onAgain }: { note: string | null; onAgain: () => void }) {
  const t = useTranslations("ai.chat");
  return (
    <div
      className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-sm text-muted"
      data-testid="chat-unanswered"
    >
      <Info className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">{note ?? t("unanswered")}</span>
      <Button variant="secondary" size="sm" onClick={onAgain} data-testid="chat-ask-again">
        <RefreshCw aria-hidden />
        {t("askAgain")}
      </Button>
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
  readOnly = false,
}: {
  message: Message;
  conversationId: string | null;
  feedback: FeedbackOptions | null;
  /** "Another answer": only for the last answer, while nothing else is being written. */
  onAgain: (() => void) | null;
  /** The page of the sources, offered from a citation opened (null: the person may not open it). */
  sourcesHref?: string | null;
  /** The conversation is of another person: nothing to ask again, and its charts are not here. */
  readOnly?: boolean;
}) {
  const t = useTranslations("ai.chat");
  const share = useTranslations("ai.share");
  const [opened, setOpened] = useState<number | null>(null);
  const sources = message.citations.filter((citation) => citationName(citation) !== "");
  const open = message.citations.find((citation) => citation.n === opened) ?? null;
  // A small model may end without a word: the chat says so instead of an empty box
  const empty =
    message.kind === "message" && message.content.trim() === "" && message.cards.length === 0;
  return (
    <div className="flex flex-col gap-1" data-testid="chat-answer">
      <div className="rounded-lg border border-border bg-surface px-3 py-2">
        {empty ? (
          <p className="m-0 text-sm text-muted" data-testid="chat-empty-answer">
            {readOnly ? share("emptyAnswer") : t("emptyAnswer")}
          </p>
        ) : (
          <AnswerText
            text={message.content}
            citations={message.citations}
            numbered={message.knowledge.includes("sources") || message.knowledge.includes("web")}
            onCite={setOpened}
          />
        )}
        {message.outOfBounds === null ? null : (
          <p
            className="m-0 mt-2 flex items-start gap-1.5 text-xs text-muted"
            data-testid="chat-out-of-bounds"
          >
            <ShieldAlert className="mt-px size-3.5 shrink-0" aria-hidden />
            {t(message.outOfBounds === "question" ? "outOfBoundsQuestion" : "outOfBoundsAnswer")}
          </p>
        )}
        {!empty &&
        message.kind === "message" &&
        message.outOfBounds === null &&
        notInFiles(message) ? (
          <p
            className="m-0 mt-2 flex items-start gap-1.5 text-xs text-muted"
            data-testid="chat-not-in-files"
          >
            <Info className="mt-px size-3.5 shrink-0" aria-hidden />
            {t("notInFiles")}
          </p>
        ) : null}
        {message.tools.length === 0 ? null : <UsedTools tools={message.tools} />}
        {message.unconfirmed ? <NothingChanged /> : null}
        {readOnly && drewChart(message) ? (
          <p className="m-0 mt-2 text-xs text-muted" data-testid="chat-no-chart">
            {share("noChart")}
          </p>
        ) : null}
        {sources.length > 0 ? (
          <ol
            className="m-0 mt-2 flex flex-col gap-0.5 border-t border-border ps-0 pt-2 text-xs text-muted"
            aria-label={t("cite.list")}
          >
            {sources.map((citation) => (
              <li key={citation.n} className="list-none">
                {citation.web && citation.url !== null ? (
                  <a
                    href={citation.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 hover:text-text hover:underline focus-visible:outline-2 focus-visible:outline-accent [overflow-wrap:anywhere]"
                    data-testid="chat-source-web"
                  >
                    <span className="font-semibold">[{citation.n}]</span> {citationName(citation)}
                    {citation.source !== null && citation.source !== citationName(citation)
                      ? ` · ${citation.source}`
                      : ""}
                    <ExternalLink className="size-3 shrink-0" aria-hidden />
                    <span className="sr-only">{t("cite.newTab")}</span>
                  </a>
                ) : (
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
                )}
              </li>
            ))}
          </ol>
        ) : null}
      </div>
      {message.cards.map((card, index) => (
        <ReportCard key={index} query={card.query} />
      ))}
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
        {message.credits > 0 && (message.tokens !== null || message.rulesCredits > 0) ? (
          <InfoTip
            label={t("costWhy")}
            help={
              <span className="flex flex-col gap-1" data-testid="chat-cost-why">
                {message.tokens === null ? null : (
                  <span>
                    {t("costHelp", { input: message.tokens.input, output: message.tokens.output })}
                  </span>
                )}
                {message.webCredits > 0 ? (
                  <span data-testid="chat-cost-web">
                    {t("costWeb", { count: message.webCredits })}
                  </span>
                ) : null}
                {message.rulesCredits > 0 ? (
                  <span data-testid="chat-cost-rules">
                    {t("costRules", { count: message.rulesCredits })}
                  </span>
                ) : null}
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
 * P9, the sources had nothing about the question ("Only the files"): the model was not called and nothing was charged
 * nor stored. The way out: let the AI answer with what it knows (4c; when the company leaves it to choose), or add the
 * file that has the answer.
 */
/**
 * 3.2.5: the company has no files and the question would read them: the AI cannot answer with its data. Who may add a
 * file gets the way to the sources; the rest, who to ask.
 */
export function NoFilesNote({ sourcesHref }: { sourcesHref: string | null }) {
  const t = useTranslations("ai.chat.noFiles");
  const missed = useTranslations("ai.chat.missed");
  return (
    <div
      className="flex flex-col gap-2 rounded-lg border border-border bg-surface px-3 py-3"
      role="status"
      data-testid="chat-no-files"
    >
      <p className="m-0 flex items-start gap-2 font-semibold">
        <SearchX className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
        {t("title")}
      </p>
      <p className="m-0 text-sm text-muted">
        {t("body")} {sourcesHref === null ? t("askAdmin") : null}
      </p>
      {sourcesHref === null ? null : (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" asChild>
            <Link href={sourcesHref}>{missed("addFile")}</Link>
          </Button>
        </div>
      )}
    </div>
  );
}

export function NoSourcesNote({
  sources,
  busy,
  onGeneral,
  sourcesHref,
}: {
  /** Whether the question read the sources (else only the attachments of the conversation). */
  sources: boolean;
  busy: boolean;
  /** "Answer with what it knows": null when the general knowledge is locked off. */
  onGeneral: (() => void) | null;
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
      <p className="m-0 text-sm text-muted">
        {!sources ? t("bodyFiles") : onGeneral === null ? t("bodyLocked") : t("body")}
      </p>
      <div className="flex flex-wrap gap-2">
        {onGeneral === null ? null : (
          <Button
            variant="primary"
            size="sm"
            disabled={busy}
            onClick={onGeneral}
            data-testid="chat-ask-general"
          >
            {t("general")}
          </Button>
        )}
        {sourcesHref === null ? null : (
          <Button variant="secondary" size="sm" asChild>
            <Link href={sourcesHref}>{t("addFile")}</Link>
          </Button>
        )}
      </div>
    </div>
  );
}
