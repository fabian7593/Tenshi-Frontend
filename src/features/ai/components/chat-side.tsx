"use client";

import { useTranslations } from "next-intl";
import type { ComponentProps } from "react";
import { Sheet } from "@/components/ui";
import { ConversationList } from "./conversation-list";

/**
 * The conversations next to the chat: a column on a wide screen, a panel that [open] shows on a phone. The page scrolls
 * with the conversation and a long list scrolls by itself, so the newest answer is always in sight.
 */
export function ChatSide({
  open,
  onOpenChange,
  ...list
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
} & Omit<ComponentProps<typeof ConversationList>, "onOpen">) {
  const t = useTranslations("ai.chat");
  const conversations = (
    <ConversationList
      {...list}
      onOpen={() => {
        onOpenChange(false);
      }}
    />
  );
  return (
    <>
      <div className="sticky top-24 hidden max-h-[calc(100dvh-7rem)] w-64 shrink-0 self-start overflow-y-auto md:block">
        {conversations}
      </div>
      <Sheet open={open} onOpenChange={onOpenChange} side="left" title={t("listLabel")}>
        {conversations}
      </Sheet>
    </>
  );
}
