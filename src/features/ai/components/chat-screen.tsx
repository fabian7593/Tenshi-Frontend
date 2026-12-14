"use client";

import { MessagesSquare } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Button, cn, InlineAlert, Select, Sheet } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { frontendConfig } from "../../../../tenshi-web.config";
import { lastAnswerIndex, type ConversationRow, type ConversationView } from "../chat-rules";
import { AnswerMessage, LiveAnswer, QuestionBubble } from "./chat-message";
import { Composer } from "./composer";
import { ConversationList, type ListRights } from "./conversation-list";
import type { FeedbackOptions } from "./feedback-buttons";
import { useChatThread } from "./use-chat-thread";

/**
 * On a phone the tab bar is fixed at the bottom: the box of the question stays over it (with the menu as tabs), and the
 * strip under the box hides the text that scrolls behind.
 */
const OVER_TABS =
  frontendConfig.LAYOUT.MOBILE_NAVIGATION === "tabs"
    ? "max-md:bottom-[4.75rem] max-md:after:absolute max-md:after:inset-x-0 max-md:after:top-full max-md:after:h-8 max-md:after:bg-bg"
    : "";

/**
 * P3, the chat of the AI: my conversations on one side (a panel on a phone) and the conversation on the other, with the
 * level of AI, the live answer with "Stop", what each answer cost, "Another answer", "Copy" and "Useful / Not useful".
 * The credits left are under the box. A conversation shared with me is read only (step 5).
 */
export function ChatScreen({
  conversation,
  rows: firstRows,
  tiers,
  available: firstAvailable,
  feedback,
  rights,
}: {
  conversation: ConversationView | null;
  rows: readonly ConversationRow[];
  /** The levels of AI the person may use now (`standard` first). */
  tiers: readonly string[];
  available: number | null;
  feedback: FeedbackOptions | null;
  rights: ListRights;
}) {
  const t = useTranslations("ai.chat");
  const errors = useErrorText();
  const router = useRouter();
  const thread = useChatThread({ conversation, rows: firstRows, available: firstAvailable });
  const [tier, setTier] = useState(tiers[0] ?? "standard");
  const [panel, setPanel] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const readOnly = conversation?.readOnly === true;
  const title =
    thread.rows.find((row) => row.id === thread.conversationId)?.title ??
    (thread.conversationId === null ? t("new") : "");
  const last = lastAnswerIndex(thread.messages);

  // The newest text stays in sight while the answer comes
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [thread.messages.length, thread.live]);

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
        <div className="flex flex-1 flex-col gap-4" aria-live="polite" data-testid="chat-thread">
          {thread.messages.length === 0 && thread.live === null ? (
            <div className="m-auto flex max-w-md flex-col items-center gap-2 py-10 text-center">
              <MessagesSquare className="size-8 text-accent" aria-hidden />
              <p className="m-0 font-semibold">{t("startTitle")}</p>
              <p className="m-0 text-sm text-muted">{t("startBody")}</p>
            </div>
          ) : null}
          {thread.messages.map((message, index) => {
            if (index === thread.replacing) return null;
            const key = message.id ?? `new-${String(index)}`;
            if (message.role === "user") return <QuestionBubble key={key} text={message.content} />;
            return (
              <AnswerMessage
                key={key}
                message={message}
                conversationId={thread.conversationId}
                feedback={readOnly ? null : feedback}
                onAgain={
                  index === last && message.id !== null && !readOnly && !thread.busy
                    ? () => {
                        void thread.again(tier);
                      }
                    : null
                }
              />
            );
          })}
          {thread.live === null ? null : <LiveAnswer text={thread.live} onStop={thread.stop} />}
          <div ref={end} />
        </div>
        {thread.error === null ? null : (
          <InlineAlert tone="danger">{errors.text(thread.error)}</InlineAlert>
        )}
        {readOnly ? (
          <p className="m-0 text-sm text-muted">{t("readOnly")}</p>
        ) : (
          <div className={cn("sticky bottom-0 flex flex-col gap-1 bg-bg pb-2 pt-1", OVER_TABS)}>
            <Composer
              busy={thread.busy}
              disabled={false}
              draft={thread.draft}
              onSend={(message) => {
                void thread.send(message, tier);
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
