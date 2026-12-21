"use client";

import { Brain } from "lucide-react";
import { useTranslations } from "next-intl";
import { createContext, useContext, useState, useTransition, type ReactNode } from "react";
import { Badge, Button, InfoTip, toast } from "@/components/ui";
import { setChatPrivateAction } from "../actions";
import type { ChatMemorySettings } from "../memory-rules";
import { useMemoryText } from "./use-memory-text";

/** The memory in the chat: what the person may do with it, and which chats do not use it. */
export interface ChatMemory {
  settings: ChatMemorySettings;
  /** The chat does not use the memory (null: the new chat, before its first question). */
  isPrivate: (conversationId: string | null) => boolean;
  setPrivate: (conversationId: string | null, value: boolean) => Promise<void>;
  /**
   * Before the first question of a new chat, with the id the chat made for it: a chat the person made private is told
   * to the backend first, so not even that question uses the memory. false: it could not be said, nothing is asked.
   */
  beforeNew: (conversationId: string) => Promise<boolean>;
  /** The person turned the memory on from the chat ("Turn the memory on and remember it"). */
  turnedOn: () => void;
}

const ChatMemoryContext = createContext<ChatMemory | null>(null);

/** The memory of the chat of a page; null when it does not exist for this person (the chat then shows nothing of it). */
export const useChatMemory = (): ChatMemory | null => useContext(ChatMemoryContext);

/**
 * Gives the chat what it needs of the memory (read by the page with the conversation it opened). A new chat made private
 * stays so until its first question tells the backend.
 */
export function ChatMemoryProvider({
  settings: first,
  children,
}: {
  settings: ChatMemorySettings | null;
  children: ReactNode;
}) {
  const t = useTranslations("aiMemory.chat");
  const [on, setOn] = useState(false);
  const settings = first !== null && on ? { ...first, active: true } : first;
  const texts = useMemoryText(settings?.maxChars ?? 0);
  const [privates, setPrivates] = useState<Readonly<Record<string, boolean>>>(() =>
    settings === null || settings.conversationId === null
      ? {}
      : { [settings.conversationId]: settings.chatPrivate },
  );
  const [fresh, setFresh] = useState(false);
  if (settings === null) return <>{children}</>;

  const tell = async (conversationId: string, value: boolean): Promise<boolean> => {
    const result = await setChatPrivateAction({ conversationId, private: value });
    if (result.ok !== true) {
      toast({ title: t("privateFailed"), description: texts.ofError(result.view), tone: "danger" });
      return false;
    }
    setPrivates((now) => ({ ...now, [conversationId]: result.value }));
    return true;
  };
  const memory: ChatMemory = {
    settings,
    isPrivate: (conversationId) =>
      conversationId === null ? fresh : (privates[conversationId] ?? false),
    setPrivate: async (conversationId, value) => {
      if (conversationId === null) setFresh(value);
      else await tell(conversationId, value);
    },
    beforeNew: async (conversationId) => {
      if (!fresh) return true;
      const told = await tell(conversationId, true);
      if (told) setFresh(false);
      return told;
    },
    turnedOn: () => {
      setOn(true);
    },
  };
  return <ChatMemoryContext.Provider value={memory}>{children}</ChatMemoryContext.Provider>;
}

/**
 * "Do not use the memory in this chat": a button over the box of the question, with what the chat uses (pressed while
 * the chat is private, with a badge that says so; on a phone only its icon). Only while the memory works for the person.
 */
export function ChatMemoryToggle({
  conversationId,
  disabled = false,
}: {
  conversationId: string | null;
  disabled?: boolean;
}) {
  const t = useTranslations("aiMemory.chat");
  const memory = useChatMemory();
  const [pending, start] = useTransition();
  if (memory === null || !memory.settings.active) return null;
  const on = memory.isPrivate(conversationId);
  return (
    <span className="flex items-center gap-1">
      <Button
        variant={on ? "secondary" : "ghost"}
        size="sm"
        aria-pressed={on}
        disabled={disabled || pending}
        onClick={() => {
          start(async () => {
            await memory.setPrivate(conversationId, !on);
          });
        }}
        data-testid="chat-memory-private"
      >
        <Brain aria-hidden className={on ? "opacity-50" : undefined} />
        {/* On a phone the icon alone leaves room for the rest of the bar */}
        <span className="max-sm:sr-only">{t("private")}</span>
      </Button>
      {on ? (
        <Badge tone="violet" data-testid="chat-private">
          {t("privateBadge")}
        </Badge>
      ) : null}
      <InfoTip label={t("privateHelpLabel")} help={t("privateHelp")} />
    </span>
  );
}
