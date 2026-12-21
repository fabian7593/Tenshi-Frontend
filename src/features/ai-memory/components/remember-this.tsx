"use client";

import { Brain } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { IconButton, toast } from "@/components/ui";
import { addMemoryAction } from "../actions";
import { draftOf } from "../memory-rules";
import { useChatMemory } from "./chat-memory";
import { MemoryFormDialog } from "./memory-form-dialog";

/**
 * "Remember this" beside a question of the chat (what the person said of themselves): a window with its text, cut to
 * what fits, that the person shortens to the fact worth keeping. Only while the memory works for the person and the chat
 * is not private.
 */
export function RememberThis({
  text,
  conversationId,
  messageId,
  className,
}: {
  text: string;
  conversationId: string | null;
  messageId: number | null;
  className?: string;
}) {
  const t = useTranslations("aiMemory.chat");
  const memory = useChatMemory();
  const [open, setOpen] = useState(false);
  if (memory === null || !memory.settings.active || memory.isPrivate(conversationId)) return null;
  if (text.trim() === "") return null;
  const max = memory.settings.maxChars;
  return (
    <>
      <IconButton
        label={t("remember")}
        variant="ghost"
        className={className}
        onClick={() => {
          setOpen(true);
        }}
        data-testid="chat-remember"
      >
        <Brain aria-hidden />
      </IconButton>
      {open ? (
        <MemoryFormDialog
          open
          onOpenChange={setOpen}
          title={t("rememberTitle")}
          description={t("rememberBody")}
          initial={draftOf(text, max)}
          max={max}
          onSave={async (value) => {
            const result = await addMemoryAction({ text: value, conversationId, messageId });
            if (result.ok !== true) return result.view;
            toast({ title: t("remembered", { text: result.value.text }), tone: "success" });
            return null;
          }}
        />
      ) : null}
    </>
  );
}
