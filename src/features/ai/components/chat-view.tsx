"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { InlineAlert, toast } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import {
  CONTEXT_FULL,
  type ChatContext,
  type ConversationRow,
  type ConversationView,
} from "../chat-rules";
import { SAME_QUESTION, unanswered } from "../answering-rules";
import { askOf, isOpen, viewForTier, type KnowledgeView } from "../knowledge-rules";
import type { PickOption } from "../pick-rules";
import type { ChatSharing } from "../sharing-rules";
import { ChatContextBar, NO_SOURCES, type ChatSources } from "./chat-context-bar";
import { ChatFoot } from "./chat-foot";
import { ChatHeader } from "./chat-header";
import { UnderTheBox } from "./credits-left";
import { ContextMeter, ContextNote } from "./context-meter";
import { NoFilesNote, NoSourcesNote } from "./chat-message";
import { ChatSide } from "./chat-side";
import {
  ChatStart,
  NO_TASKS,
  TasksButton,
  TaskWindows,
  useChatTasks,
  type ChatTasksView,
} from "./chat-tasks";
import { ChatThread } from "./chat-thread";
import { Composer } from "./composer";
import type { ListRights } from "./conversation-list";
import type { FeedbackOptions } from "./feedback-buttons";
import { LiveAnswer } from "./live-answer";
import { ShareButton } from "./share-button";
import { ContinueInMyCopy, SharedBy } from "./shared-with-me";
import { useChatAttachments } from "./use-chat-attachments";
import { useChatContext } from "./use-chat-context";
import { useChatError } from "./use-chat-error";
import { useChatThread } from "./use-chat-thread";
import { useKnowledgeChoice } from "./use-knowledge-choice";
import { useStickToBottom } from "./use-stick-to-bottom";

/**
 * P3, the chat of the AI: my conversations on one side (a panel on a phone) and the conversation on the other, with the
 * level of AI, the live answer with "Stop", what each answer cost, "Another answer", "Copy" and "Useful / Not useful".
 * The credits left are under the box. A conversation shared with me is read only, and "Continue in my copy" goes in the
 * place of the box (step 7: "Share" at the top of mine, "Shared with me" in the list). Over the box, what the chat
 * uses (4c: the files, the general knowledge, the web) and the files attached to the conversation (step 4); a citation
 * opens the passage it read. 5b: the chat also uses the app as the person; what it wants to change waits in the
 * conversation for "Approve" (ChatRun).
 */
export function ChatView({
  conversation,
  rows,
  onRows,
  tiers,
  models = [],
  available: firstAvailable,
  total = null,
  feedback,
  rights,
  sources = NO_SOURCES,
  context: firstContext = null,
  knowledge: allowed = null,
  canDecide = false,
  tasks: tasksView = NO_TASKS,
  sharing = null,
  onNew,
}: {
  conversation: ConversationView | null;
  /** The list of the conversations: the screen keeps it from one conversation to the next. */
  rows: readonly ConversationRow[];
  onRows: Dispatch<SetStateAction<readonly ConversationRow[]>>;
  /** The levels of AI the person may use now (`standard` first). */
  tiers: readonly string[];
  /** Step 8: the models of `tiers` with their names and what each costs, when the app shows its models. */
  models?: readonly PickOption[];
  available: number | null;
  /** What [available] is part of, to say what percent is left (3.1.27). */
  total?: number | null;
  feedback: FeedbackOptions | null;
  rights: ListRights;
  sources?: ChatSources;
  /** 4b: how full the conversation opened is (read with the page). */
  context?: ChatContext | null;
  /** 4c: what the AI may use for me (null: not read; the backend uses its defaults). */
  knowledge?: KnowledgeView | null;
  /** 5b: the person may approve what the AI wants to do in the app (`ai.update`). */
  canDecide?: boolean;
  /** 5c: the tasks this person may use in one click. */
  tasks?: ChatTasksView;
  /** Step 7: sharing inside the company (null: it is off, or there is no company). */
  sharing?: ChatSharing | null;
  /** "New conversation" was pressed. */
  onNew: () => void;
}) {
  const t = useTranslations("ai.chat");
  const errors = useErrorText();
  const errorText = useChatError();
  const router = useRouter();
  const thread = useChatThread({
    conversation,
    rows,
    onRows,
    available: firstAvailable,
    onElsewhere: (id) => {
      toast({ title: errorText({ kind: "refused", reason: SAME_QUESTION }) });
      router.push(`/ai/chat/${id}`);
    },
  });
  const [tier, setTier] = useState(tiers[0] ?? "standard");
  const knowledge = useMemo(
    () => (allowed === null ? null : viewForTier(allowed, tier)),
    [allowed, tier],
  );
  const [choice, choose] = useKnowledgeChoice(knowledge);
  const use = askOf(knowledge, choice);
  const attachments = useChatAttachments({
    conversationId: thread.conversationId,
    initial: sources.attached,
    onConversation: thread.adopt,
  });
  const [panel, setPanel] = useState(false);
  const readOnly = conversation?.readOnly === true;
  const meter = useChatContext({
    conversationId: thread.conversationId,
    tier,
    version: thread.version,
    initial: firstContext,
    enabled: !readOnly,
    onSummarized: thread.reload,
  });
  const full = thread.error?.reason === CONTEXT_FULL;
  const summarize = async () => {
    const done = await meter.summarize();
    if (done && full) thread.clearError();
    return done;
  };
  const threadRef = useRef<HTMLDivElement>(null);
  const isEmpty = thread.messages.length === 0 && thread.live === null;
  const stick = useStickToBottom(threadRef, isEmpty);
  const tasks = useChatTasks(readOnly ? null : tasksView, ({ message, from }) => {
    stick.follow(true);
    return thread.send(message, tier, use, from);
  });
  const row = rows.find((item) => item.id === thread.conversationId);
  const title =
    row?.title ?? conversation?.title ?? (thread.conversationId === null ? t("new") : "");

  // A conversation opens at its end; while an answer comes the page follows it (useStickToBottom)
  const { follow } = stick;
  useEffect(() => {
    follow();
  }, [follow, thread.conversationId]);

  return (
    <div className="flex min-h-[calc(100dvh-10rem)] gap-6 lg:min-h-0 lg:flex-1" data-testid="chat">
      <ChatSide
        open={panel}
        onOpenChange={setPanel}
        rows={rows}
        currentId={thread.conversationId}
        rights={rights}
        shared={sharing?.withMe ?? null}
        onRenamed={(id, name) => {
          onRows((items) => items.map((row) => (row.id === id ? { ...row, title: name } : row)));
        }}
        onDeleted={(id) => {
          onRows((items) => items.filter((row) => row.id !== id));
          if (id === thread.conversationId) router.push("/ai/chat");
        }}
        onNew={onNew}
      />
      <section className="flex min-w-0 flex-1 flex-col gap-4" aria-label={title}>
        <ChatHeader
          title={title}
          tiers={tiers}
          models={models}
          tier={tier}
          onTier={setTier}
          busy={thread.busy}
          readOnly={readOnly}
          onList={() => {
            setPanel(true);
          }}
          meter={
            meter.context === null || readOnly ? null : (
              <ContextMeter
                context={meter.context}
                working={meter.working}
                nothing={meter.error?.reason === "nothing_to_summarize"}
                onSummarize={summarize}
              />
            )
          }
          share={
            readOnly || isEmpty ? null : (
              <ShareButton
                conversationId={thread.conversationId}
                sharing={sharing}
                shared={(row ?? conversation)?.shared === true}
                disabled={thread.busy}
                onRows={onRows}
              />
            )
          }
        />
        {readOnly ? <SharedBy conversation={conversation} /> : null}
        <div
          ref={threadRef}
          className="flex flex-1 flex-col gap-4"
          aria-live="polite"
          data-testid="chat-thread"
        >
          {isEmpty ? <ChatStart tasks={tasks} busy={thread.busy} /> : null}
          <ChatThread
            messages={thread.messages}
            summary={thread.summary}
            replacing={thread.replacing}
            conversationId={thread.conversationId}
            readOnly={readOnly}
            feedback={readOnly ? null : feedback}
            sourcesHref={sources.href}
            canDecide={canDecide && !readOnly}
            onAgain={
              readOnly || thread.busy
                ? null
                : () => {
                    stick.follow(true);
                    void thread.again(tier, use);
                  }
            }
            onRunEnded={() => void thread.runEnded()}
            onSaveTask={tasks.save}
            unanswered={readOnly ? null : unanswered(thread.messages, thread.busy)}
            onAskAgain={(text) => {
              stick.follow(true);
              void thread.send(text, tier, use);
            }}
          />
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
          {thread.live === null ? null : (
            <LiveAnswer
              text={thread.live}
              tools={thread.tools}
              stopping={thread.stopping}
              onStop={readOnly ? null : thread.stop}
            />
          )}
        </div>
        {thread.error === null || full ? null : (
          <InlineAlert tone="danger">{errorText(thread.error)}</InlineAlert>
        )}
        {meter.error === null || meter.error.reason === "nothing_to_summarize" ? null : (
          <InlineAlert tone="danger">{errors.text(meter.error)}</InlineAlert>
        )}
        <ChatFoot
          away={stick.away && !isEmpty}
          onEnd={() => {
            stick.follow(true);
          }}
        >
          {readOnly ? (
            <ContinueInMyCopy conversation={conversation} sharing={sharing} />
          ) : (
            <>
              <ContextNote
                context={meter.context}
                full={full}
                working={meter.working}
                onSummarize={summarize}
              />
              {knowledge?.files === 0 &&
              choice?.sources === true &&
              attachments.list.length === 0 ? (
                <NoFilesNote sourcesHref={sources.href} />
              ) : null}
              <ChatContextBar
                knowledge={knowledge}
                choice={choice}
                onChoose={choose}
                attachmentsOn={sources.attachments}
                attachments={attachments}
                conversationId={thread.conversationId}
                canSave={sources.canSave}
                busy={thread.busy}
                extra={isEmpty ? null : <TasksButton tasks={tasks} busy={thread.busy} />}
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
              <UnderTheBox available={thread.available} total={total} />
            </>
          )}
        </ChatFoot>
      </section>
      <TaskWindows tasks={tasks} />
    </div>
  );
}
