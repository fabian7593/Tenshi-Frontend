"use client";

import { Copy, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, InlineAlert, toast } from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { copyConversationAction } from "../actions/sharing";
import type { ConversationView } from "../chat-rules";
import type { ChatSharing } from "../sharing-rules";
import { useShareError } from "./use-share-error";

/**
 * Whose conversation I am reading: somebody who shares it (the name may not be said, as the one of a person of the agency
 * in the workspace of its client), or one that nobody shares and only the platform may open.
 */
export function SharedBy({ conversation }: { conversation: ConversationView }) {
  const t = useTranslations("ai.share");
  const shared = conversation.shared === true;
  const owner = conversation.owner ?? null;
  return (
    <p className="m-0 flex items-center gap-2 text-sm text-muted" data-testid="chat-shared-by">
      <Users className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 [overflow-wrap:anywhere]">
        {owner === null
          ? t(shared ? "bySomeone" : "ofSomeone")
          : t(shared ? "by" : "of", { name: owner })}
      </span>
    </p>
  );
}

/**
 * In the place of the box to write: a conversation of another person is read, and "Continue in my copy" makes one of mine
 * with its messages and opens it (free; only what I ask there is charged to me). Without sharing in the plan (it was
 * shared before), or when nobody shares it (the platform reads it), it is only read.
 */
export function ContinueInMyCopy({
  conversation,
  sharing,
}: {
  conversation: ConversationView;
  /** `null`: sharing is off here. */
  sharing: ChatSharing | null;
}) {
  const t = useTranslations("ai.share");
  const errorText = useShareError();
  const router = useRouter();
  const [working, setWorking] = useState(false);
  const [failure, setFailure] = useState<ErrorView | null>(null);
  const mayCopy = conversation.shared === true && sharing?.piece === "on";
  const copy = async () => {
    setWorking(true);
    setFailure(null);
    const result = await copyConversationAction(conversation.id);
    if (result.ok === true) {
      // It keeps working until the copy is on screen: a second press would make another one
      toast({ title: t("copyReady"), tone: "success" });
      router.push(`/ai/chat/${result.id}`);
      return;
    }
    setWorking(false);
    setFailure(result.view);
  };
  return (
    <div
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3"
      data-testid="chat-read-only"
    >
      {failure === null ? null : <InlineAlert tone="danger">{errorText(failure)}</InlineAlert>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <p className="m-0 min-w-0 flex-1 basis-56 text-sm text-muted">
          {t(mayCopy ? (sharing.paid ? "goOnPaid" : "goOn") : "onlyRead")}
        </p>
        {!mayCopy ? null : (
          <Button
            variant="primary"
            className="max-sm:w-full"
            loading={working}
            onClick={() => void copy()}
            data-testid="chat-copy-mine"
          >
            <Copy aria-hidden />
            {t("continue")}
          </Button>
        )}
      </div>
    </div>
  );
}
