"use client";

import { ArrowDown, MessagesSquare } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Button, cn, IconButton, InlineAlert, Select, Sheet } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { frontendConfig } from "../../../../tenshi-web.config";
import {
  CONTEXT_FULL,
  lastAnswerIndex,
  summaryIndex,
  type ChatContext,
  type ConversationRow,
  type ConversationView,
} from "../chat-rules";
import {
  KNOWLEDGE_LOCKED,
  NOTHING_TO_USE,
  WEB_FAILED,
  askOf,
  isOpen,
  type KnowledgeView,
} from "../knowledge-rules";
import { ChatContextBar, NO_SOURCES, type ChatSources } from "./chat-context-bar";
import { ContextMeter, ContextNote, SummaryDivider } from "./context-meter";
import { AnswerMessage, LiveAnswer, NoSourcesNote, QuestionBubble } from "./chat-message";
import { Composer } from "./composer";
import { ConversationList, type ListRights } from "./conversation-list";
import type { FeedbackOptions } from "./feedback-buttons";
import { useChatAttachments } from "./use-chat-attachments";
import { useChatContext } from "./use-chat-context";
import { useChatThread } from "./use-chat-thread";
import { useKnowledgeChoice } from "./use-knowledge-choice";
import { useStickToBottom } from "./use-stick-to-bottom";

export type { ChatSources } from "./chat-context-bar";

/**
 * On a phone the tab bar is fixed at the bottom: the box of the question stays over it (with the menu as tabs), and the
 * strip under the box hides the text that scrolls behind.
 */
/** 4c: the refusals about what the chat uses, written by the chat (the shared errors do not know them). */
const KNOWLEDGE_REASONS: readonly string[] = [KNOWLEDGE_LOCKED, NOTHING_TO_USE, WEB_FAILED];

const OVER_TABS =
  frontendConfig.LAYOUT.MOBILE_NAVIGATION === "tabs"
    ? "max-md:bottom-[4.75rem] max-md:after:absolute max-md:after:inset-x-0 max-md:after:top-full max-md:after:h-8 max-md:after:bg-bg"
    : "";

/**
 * P3, the chat of the AI: my conversations on one side (a panel on a phone) and the conversation on the other, with the
 * level of AI, the live answer with "Stop", what each answer cost, "Another answer", "Copy" and "Useful / Not useful".
 * The credits left are under the box. A conversation shared with me is read only (step 5). Over the box, what the chat
 * uses (4c: the files, the general knowledge, the web) and the files attached to the conversation (step 4); a citation
 * opens the passage it read.
 */
export function ChatScreen({
  conversation,
  rows: firstRows,
  tiers,
  available: firstAvailable,
  feedback,
  rights,
  sources = NO_SOURCES,
  context: firstContext = null,
  knowledge = null,
}: {
  conversation: ConversationView | null;
  rows: readonly ConversationRow[];
  /** The levels of AI the person may use now (`standard` first). */
  tiers: readonly string[];
  available: number | null;
  feedback: FeedbackOptions | null;
  rights: ListRights;
  sources?: ChatSources;
  /** 4b: how full the conversation opened is (read with the page). */
  context?: ChatContext | null;
  /** 4c: what the AI may use for me (null: not read; the backend uses its defaults). */
  knowledge?: KnowledgeView | null;
}) {
  const t = useTranslations("ai.chat");
  const errors = useErrorText();
  const router = useRouter();
  const thread = useChatThread({ conversation, rows: firstRows, available: firstAvailable });
  const [choice, choose] = useKnowledgeChoice(knowledge);
  const use = askOf(knowledge, choice);
  const errorText = (view: NonNullable<typeof thread.error>) =>
    view.reason !== undefined && KNOWLEDGE_REASONS.includes(view.reason)
      ? t(`knowledge.error.${view.reason}`)
      : errors.text(view);
  const attachments = useChatAttachments({
    conversationId: thread.conversationId,
    initial: sources.attached,
    onConversation: thread.adopt,
  });
  const [tier, setTier] = useState(tiers[0] ?? "standard");
  const [panel, setPanel] = useState(false);
  const readOnlyChat = conversation?.readOnly === true;
  const meter = useChatContext({
    conversationId: thread.conversationId,
    tier,
    version: thread.version,
    initial: firstContext,
    enabled: !readOnlyChat,
    onSummarized: thread.reload,
  });
  const full = thread.error?.reason === CONTEXT_FULL;
  const summarize = async () => {
    const done = await meter.summarize();
    if (done && full) thread.clearError();
    return done;
  };
  const divider = summaryIndex(thread.messages, thread.summary);
  const threadRef = useRef<HTMLDivElement>(null);
  const stick = useStickToBottom(threadRef);
  const readOnly = conversation?.readOnly === true;
  const title =
    thread.rows.find((row) => row.id === thread.conversationId)?.title ??
    (thread.conversationId === null ? t("new") : "");
  const last = lastAnswerIndex(thread.messages);

  // A conversation opens at its end; while an answer comes the page follows it (useStickToBottom)
  const { follow } = stick;
  useEffect(() => {
    follow();
  }, [follow, thread.conversationId]);

  const list = (
    <ConversationList
      rows={thread.rows}
      currentId={thread.conversationId}
      rights={rights}
      onRenamed={(id, name) => {
        thread.setRows((items) =>
          items.map((row) => (row.id === id ? { ...row, title: name } : row)),
        );
      }}
      onDeleted={(id) => {
        thread.setRows((items) => items.filter((row) => row.id !== id));
        if (id === thread.conversationId) router.push("/ai/chat");
      }}
      onOpen={() => {
        setPanel(false);
      }}
    />
  );
  const tierLabel = (key: string) => (t.has(`tier.${key}`) ? t(`tier.${key}`) : key);

  return (
    <div className="flex min-h-[calc(100dvh-10rem)] gap-6" data-testid="chat">
      <div className="hidden w-64 shrink-0 md:block">{list}</div>
      <Sheet open={panel} onOpenChange={setPanel} side="left" title={t("listLabel")}>
        {list}
      </Sheet>
      <section className="flex min-w-0 flex-1 flex-col gap-4" aria-label={title}>
        <header className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
          <Button
            variant="secondary"
            size="sm"
            className="md:hidden"
            onClick={() => {
              setPanel(true);
            }}
            data-testid="chat-open-list"
          >
            <MessagesSquare aria-hidden />
            {t("listLabel")}
          </Button>
          <h2
            className="m-0 min-w-0 flex-1 truncate text-base font-semibold"
            data-testid="chat-title"
          >
            {title}
          </h2>
          {meter.context === null || readOnly ? null : (
            <ContextMeter
              context={meter.context}
              working={meter.working}
              nothing={meter.error?.reason === "nothing_to_summarize"}
              onSummarize={summarize}
            />
          )}
          {tiers.length > 1 && !readOnly ? (
            <Select
              label={t("tierLabel")}
              value={tier}
              onValueChange={setTier}
              options={tiers.map((key) => ({ value: key, label: tierLabel(key) }))}
              disabled={thread.busy}
              className="w-auto"
            />
          ) : (
            <span className="text-sm text-muted" data-testid="chat-tier">
              {tierLabel(tier)}
            </span>
          )}
        </header>
        <div
          ref={threadRef}
          className="flex flex-1 flex-col gap-4"
          aria-live="polite"
          data-testid="chat-thread"
        >
          {thread.messages.length === 0 && thread.live === null ? (
            <div className="m-auto flex max-w-md flex-col items-center gap-2 py-10 text-center">
              <MessagesSquare className="size-8 text-accent" aria-hidden />
              <p className="m-0 font-semibold">{t("startTitle")}</p>
              <p className="m-0 text-sm text-muted">{t("startBody")}</p>
            </div>
          ) : null}
          {divider === -1 && thread.summary !== null ? (
            <SummaryDivider summary={thread.summary} />
          ) : null}
          {thread.messages.map((message, index) => {
            if (index === thread.replacing) return null;
            const key = message.id ?? `new-${String(index)}`;
            const line =
              index === divider && thread.summary !== null ? (
                <SummaryDivider key={`summary-${key}`} summary={thread.summary} />
              ) : null;
            if (message.role === "user")
              return line === null ? (
                <QuestionBubble key={key} text={message.content} />
              ) : (
                [<QuestionBubble key={key} text={message.content} />, line]
              );
            const answer = (
              <AnswerMessage
                key={key}
                message={message}
                conversationId={thread.conversationId}
                feedback={readOnly ? null : feedback}
                sourcesHref={sources.href}
                onAgain={
                  index === last && message.id !== null && !readOnly && !thread.busy
                    ? () => {
                        stick.follow(true);
                        void thread.again(tier, use);
                      }
                    : null
                }
              />
            );
            return line === null ? answer : [answer, line];
          })}
          {thread.missed === null || thread.live !== null ? null : (
            <NoSourcesNote
              sources={thread.missed.sources}
              busy={thread.busy}
              sourcesHref={sources.href}
              onGeneral={
                knowledge === null || isOpen(knowledge.rules.general)
                  ? () => {
                      stick.follow(true);
                      void thread.withGeneral(tier);
                    }
                  : null
              }
            />
          )}
          {thread.live === null ? null : <LiveAnswer text={thread.live} onStop={thread.stop} />}
        </div>
        {thread.error === null || full ? null : (
          <InlineAlert tone="danger">{errorText(thread.error)}</InlineAlert>
        )}
        {meter.error === null || meter.error.reason === "nothing_to_summarize" ? null : (
          <InlineAlert tone="danger">{errors.text(meter.error)}</InlineAlert>
        )}
        {readOnly ? (
          <p className="m-0 text-sm text-muted">{t("readOnly")}</p>
        ) : (
          <div className={cn("sticky bottom-0 flex flex-col gap-1 bg-bg pb-2 pt-1", OVER_TABS)}>
            {stick.away ? (
              <IconButton
                label={t("toEnd")}
                variant="filled"
                className="absolute -top-12 left-1/2 -translate-x-1/2 rounded-full shadow-md"
                onClick={() => {
                  stick.follow(true);
                }}
                data-testid="chat-to-end"
              >
                <ArrowDown aria-hidden />
              </IconButton>
            ) : null}
            <ContextNote
              context={meter.context}
              full={full}
              working={meter.working}
              onSummarize={summarize}
            />
            <ChatContextBar
              knowledge={knowledge}
              choice={choice}
              onChoose={choose}
              attachmentsOn={sources.attachments}
              attachments={attachments}
              canSave={sources.canSave}
              busy={thread.busy}
            />
            <Composer
              busy={thread.busy}
              disabled={false}
              draft={thread.draft}
              onSend={(message) => {
                stick.follow(true);
                void thread.send(message, tier, use);
              }}
            />
            {thread.available === null ? null : (
              <p className="m-0 text-end text-xs text-muted" data-testid="chat-available">
                {t("available", { count: thread.available })}
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
