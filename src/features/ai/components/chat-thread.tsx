"use client";

import { Fragment } from "react";
import { RememberedLine, RememberThis, saysSomething } from "@/features/ai-memory";
import { lastAnswerIndex, summaryIndex, type ChatMessage, type ChatSummary } from "../chat-rules";
import { AnswerMessage, Unanswered } from "./chat-message";
import { ChatRun, ChatRunOfAnother } from "./chat-run";
import { SummaryDivider } from "./context-meter";
import type { FeedbackOptions } from "./feedback-buttons";
import { QuestionBubble } from "./question-bubble";

/** A button beside a question shows on hover or focus where there is a mouse (always on a touch screen). */
const HOVER_ONLY =
  "[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100";

/**
 * The messages of a conversation: the questions, the answers (only the last one offers "Another answer"), the line of
 * the summary where it goes (4b), and the runs that wait for the person or ended (5b). A question without an answer may
 * be asked again (3.1.27).
 */
export function ChatThread({
  messages,
  summary,
  replacing,
  conversationId,
  readOnly = false,
  feedback,
  sourcesHref,
  canDecide,
  onAgain,
  onRunEnded,
  onSaveTask = null,
  unanswered = null,
  onAskAgain,
}: {
  messages: readonly ChatMessage[];
  summary: ChatSummary | null;
  /** The answer that is being written again: it is not shown meanwhile. */
  replacing: number | null;
  conversationId: string | null;
  /** The conversation is of another person. */
  readOnly?: boolean;
  feedback: FeedbackOptions | null;
  sourcesHref: string | null;
  /** The person may approve or reject what a run wants to do. */
  canDecide: boolean;
  /** "Another answer" to the last question: null while something is being written, or in a conversation only read. */
  onAgain: (() => void) | null;
  onRunEnded: () => void;
  /** 5c, "Save as a task" of a question: null when the person may not write tasks, or only reads. */
  onSaveTask?: ((text: string) => void) | null;
  /** 3.1.27: the last question, when nobody answers it. */
  unanswered?: ChatMessage | null;
  onAskAgain?: (text: string) => void;
}) {
  const divider = summaryIndex(messages, summary);
  const last = lastAnswerIndex(messages);
  const line = summary === null ? null : <SummaryDivider summary={summary} />;
  return (
    <>
      {divider === -1 ? line : null}
      {messages.map((message, index) => {
        if (index === replacing) return null;
        // What the chat says by itself: the last one with "Ask it again", an older one only as a text
        if (message.kind === "note" && unanswered !== null && index === messages.length - 1)
          return null;
        const after = index === divider ? line : null;
        if (message.kind === "run")
          return (
            <Fragment key={`run-${message.runId ?? String(index)}`}>
              {message.run === null ? (
                <ChatRunOfAnother />
              ) : (
                <ChatRun initial={message.run} canDecide={canDecide} onEnded={onRunEnded} />
              )}
              {after}
            </Fragment>
          );
        return (
          <Fragment key={message.id ?? `new-${String(index)}`}>
            {message.role === "user" ? (
              <QuestionBubble
                text={message.content}
                task={message.task}
                onSave={onSaveTask}
                actions={
                  readOnly || message.task !== null ? null : (
                    <RememberThis
                      text={message.content}
                      conversationId={conversationId}
                      messageId={message.id}
                      className={HOVER_ONLY}
                    />
                  )
                }
              />
            ) : (
              <AnswerMessage
                message={message}
                conversationId={conversationId}
                readOnly={readOnly}
                // What the memory answered has no other answer, nor anything to vote: no model wrote it
                feedback={message.memory?.only === true ? null : feedback}
                sourcesHref={sourcesHref}
                onAgain={
                  index === last && message.id !== null && message.memory?.only !== true
                    ? onAgain
                    : null
                }
              />
            )}
            {/* Phase 4: what the memory kept with this answer, or why not ("Remembered: …" with "Undo") */}
            {readOnly || !saysSomething(message.memory) ? null : (
              <RememberedLine
                memory={message.memory}
                conversationId={conversationId}
                messageId={message.id}
              />
            )}
            {after}
          </Fragment>
        );
      })}
      {unanswered === null || onAskAgain === undefined ? null : (
        <Unanswered
          note={messages.at(-1)?.kind === "note" ? (messages.at(-1)?.content ?? null) : null}
          onAgain={() => {
            onAskAgain(unanswered.content);
          }}
        />
      )}
    </>
  );
}
