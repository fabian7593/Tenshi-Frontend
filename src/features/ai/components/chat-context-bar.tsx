"use client";

import { BookPlus, FileText, Loader2, Paperclip, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState, type ReactNode } from "react";
import { Button, ConfirmDialog, IconButton } from "@/components/ui";
import { ChatMemoryToggle, useChatMemory } from "@/features/ai-memory";
import { attachmentPending, type ChatAttachment } from "../chat-rules";
import type { KnowledgeChoice, KnowledgeKind, KnowledgeView } from "../knowledge-rules";
import { SOURCE_ACCEPT } from "../sources-rules";
import type { FileRef } from "../files-rules";
import { FileReader } from "./file-reader";
import { KnowledgePicker } from "./knowledge-picker";
import type { useChatAttachments } from "./use-chat-attachments";

type Attachments = ReturnType<typeof useChatAttachments>;

/** What the chat may read besides the conversation (step 4). */
export interface ChatSources {
  /** The piece `attachments` (with the module rag): "Attach a file" shows. */
  attachments: boolean;
  /** Who may fill the sources: "Save in the sources" on a ready attachment. */
  canSave: boolean;
  /** The page of the sources, when the person may open it. */
  href: string | null;
  /** The files of the conversation opened. */
  attached: readonly ChatAttachment[];
}

export const NO_SOURCES: ChatSources = {
  attachments: false,
  canSave: false,
  href: null,
  attached: [],
};

/** One attached file: its name, its state in words, "Save in the sources" once it is ready, and remove. */
function AttachmentChip({
  attachment,
  canSave,
  working,
  onOpen,
  onRemove,
  onSave,
}: {
  attachment: ChatAttachment;
  canSave: boolean;
  working: boolean;
  onOpen: () => void;
  onRemove: () => void;
  onSave: () => void;
}) {
  const t = useTranslations("ai.chat.attach");
  const status = useTranslations("ai.sources.status");
  const files = useTranslations("ai.files");
  const ready = attachment.status === "indexed";
  return (
    <li
      className="flex min-w-0 max-w-full items-center gap-1 rounded-md border border-border bg-surface py-0.5 ps-2 text-sm"
      data-testid="chat-attachment"
    >
      {attachmentPending(attachment) ? (
        <Loader2 className="size-4 shrink-0 animate-spin text-muted" aria-hidden />
      ) : (
        <FileText className="size-4 shrink-0 text-muted" aria-hidden />
      )}
      <button
        type="button"
        className="min-w-0 truncate hover:underline"
        title={attachment.name}
        aria-label={files("open", { name: attachment.name })}
        onClick={onOpen}
        data-testid="chat-attachment-open"
      >
        {attachment.name}
      </button>
      {ready ? null : (
        <span
          className={attachment.status === "failed" ? "text-danger" : "text-muted"}
          data-testid="chat-attachment-status"
        >
          · {status(attachment.status)}
        </span>
      )}
      {ready && canSave ? (
        <Button
          variant="ghost"
          size="sm"
          disabled={working}
          onClick={onSave}
          data-testid="chat-attachment-save"
        >
          <BookPlus aria-hidden />
          {/* On a phone the icon alone leaves room for the name of the file */}
          <span className="max-sm:sr-only">{t("save")}</span>
        </Button>
      ) : null}
      <IconButton
        label={t("remove", { name: attachment.name })}
        variant="ghost"
        disabled={working}
        onClick={onRemove}
        data-testid="chat-attachment-remove"
      >
        <X aria-hidden />
      </IconButton>
    </li>
  );
}

/**
 * Over the box of the question: what the chat uses (4c: the files, the general knowledge, the web; the choice of the
 * person, kept on this device), "Attach a file" and the files attached to this conversation. Each part shows only when
 * it is on (what the AI may use was read; the piece `attachments`).
 */
export function ChatContextBar({
  knowledge,
  choice,
  onChoose,
  attachmentsOn,
  attachments,
  conversationId,
  canSave,
  busy,
  extra = null,
}: {
  knowledge: KnowledgeView | null;
  choice: KnowledgeChoice | null;
  onChoose: (kind: KnowledgeKind, on: boolean) => void;
  attachmentsOn: boolean;
  attachments: Attachments;
  /** Whose files these are (null: a chat without a question yet, which has none). */
  conversationId: string | null;
  canSave: boolean;
  busy: boolean;
  /** 5c: one more button of the bar (the tasks). */
  extra?: ReactNode;
}) {
  const t = useTranslations("ai.chat");
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState<FileRef | null>(null);
  const picking = knowledge !== null && choice !== null;
  // Phase 4: "Do not use the memory in this chat", while the memory works for the person
  const remembering = useChatMemory()?.settings.active === true;
  if (!picking && !attachmentsOn && extra === null && !remembering) return null;
  const { list, adding, cost } = attachments;
  return (
    <div className="flex flex-col gap-2" data-testid="chat-context">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {picking ? (
          <KnowledgePicker view={knowledge} choice={choice} onChoose={onChoose} busy={busy} />
        ) : null}
        {attachmentsOn ? (
          <>
            <Button
              variant="ghost"
              size="sm"
              disabled={adding !== null || busy}
              onClick={() => input.current?.click()}
              data-testid="chat-attach"
            >
              <Paperclip aria-hidden />
              {t("attach.button")}
            </Button>
            <input
              ref={input}
              type="file"
              accept={SOURCE_ACCEPT}
              className="hidden"
              tabIndex={-1}
              aria-hidden
              data-testid="chat-attach-input"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file !== undefined) void attachments.attach(file);
              }}
            />
          </>
        ) : null}
        {extra}
        <ChatMemoryToggle conversationId={conversationId} disabled={busy} />
      </div>
      {list.length > 0 || adding !== null ? (
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label={t("attach.list")}>
          {adding === null ? null : (
            <li
              className="flex min-w-0 max-w-full items-center gap-1 rounded-md border border-dashed border-border px-2 py-1 text-sm text-muted"
              data-testid="chat-attaching"
            >
              <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
              <span className="min-w-0 truncate">{t("attach.reading", { name: adding })}</span>
            </li>
          )}
          {list.map((attachment) => (
            <AttachmentChip
              key={attachment.id}
              attachment={attachment}
              canSave={canSave}
              working={attachments.working === attachment.id}
              onOpen={() => {
                setReading({ id: attachment.id, conversationId, name: attachment.name });
              }}
              onRemove={() => void attachments.remove(attachment)}
              onSave={() => void attachments.save(attachment)}
            />
          ))}
        </ul>
      ) : null}
      {reading === null || conversationId === null ? null : (
        <FileReader
          file={reading}
          onClose={() => {
            setReading(null);
          }}
        />
      )}
      {cost === null ? null : (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) attachments.decline();
          }}
          title={t("attach.costTitle", { name: cost.name })}
          description={t("attach.costBody", { count: cost.credits })}
          confirmLabel={t("attach.costYes")}
          cancelLabel={t("cancel")}
          onConfirm={attachments.accept}
        />
      )}
    </div>
  );
}
