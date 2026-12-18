"use client";

import { Share2, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type Dispatch, type SetStateAction } from "react";
import { Button } from "@/components/ui";
import type { ConversationRow } from "../chat-rules";
import type { ChatSharing } from "../sharing-rules";
import { ShareDialog, ShareNotInPlan } from "./share-dialog";

/**
 * "Share" at the top of one of my conversations: it opens the window, and says "Shared" while somebody else reads it, so
 * nobody writes there thinking that they are alone. With a plan that does not include sharing it explains it, and one that
 * was shared before can still be stopped. Nothing for who may not share, where sharing is off, or before the conversation
 * exists.
 */
export function ShareButton({
  conversationId,
  sharing,
  shared: firstShared,
  disabled,
  onRows,
}: {
  conversationId: string | null;
  sharing: ChatSharing | null;
  shared: boolean;
  disabled: boolean;
  /** The list of mine shows which ones are shared. */
  onRows: Dispatch<SetStateAction<readonly ConversationRow[]>>;
}) {
  const t = useTranslations("ai.share");
  const [open, setOpen] = useState(false);
  const [shared, setShared] = useState(firstShared);
  if (conversationId === null || sharing?.canShare !== true) return null;
  const close = () => {
    setOpen(false);
  };
  const changed = (now: boolean) => {
    setShared(now);
    onRows((rows) =>
      rows.map((row) => (row.id === conversationId ? { ...row, shared: now } : row)),
    );
  };
  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        className="max-md:min-h-11"
        disabled={disabled}
        onClick={() => {
          setOpen(true);
        }}
        data-testid="chat-share"
      >
        {shared ? <Users className="text-accent" aria-hidden /> : <Share2 aria-hidden />}
        <span className="max-md:sr-only">{t(shared ? "shared" : "button")}</span>
      </Button>
      {!open ? null : sharing.piece === "not_in_plan" ? (
        <ShareNotInPlan
          conversationId={conversationId}
          plansHref={sharing.plansHref}
          shared={shared}
          onStopped={() => {
            changed(false);
          }}
          onClose={close}
        />
      ) : (
        <ShareDialog
          conversationId={conversationId}
          sharing={sharing}
          onClose={close}
          onChanged={changed}
        />
      )}
    </>
  );
}
