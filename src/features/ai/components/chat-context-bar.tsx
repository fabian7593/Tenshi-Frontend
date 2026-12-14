"use client";

import { BookPlus, FileText, Loader2, Paperclip, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef } from "react";
import { Button, ConfirmDialog, IconButton, Switch } from "@/components/ui";
import { attachmentPending, type ChatAttachment } from "../chat-rules";
import { SOURCE_ACCEPT } from "../sources-rules";
import type { useChatAttachments } from "./use-chat-attachments";

type Attachments = ReturnType<typeof useChatAttachments>;

/** One attached file: its name, its state in words, "Save in the sources" once it is ready, and remove. */
function AttachmentChip({
  attachment,
  canSave,
  working,
  onRemove,
  onSave,
}: {
  attachment: ChatAttachment;
  canSave: boolean;
  working: boolean;
  onRemove: () => void;
  onSave: () => void;
}) {
  const t = useTranslations("ai.chat.attach");
  const status = useTranslations("ai.sources.status");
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
      <span className="min-w-0 truncate" title={attachment.name}>
        {attachment.name}
      </span>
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
 * Over the box of the question: "Use the sources" (the choice of the person, kept on this device), "Attach a file" and
 * the files attached to this conversation. Each part shows only when it is on (the module rag; the piece `attachments`).
 */
export function ChatContextBar({
  sourcesOn,
  useSources,
  onUseSources,
  attachmentsOn,
  attachments,
  canSave,
  busy,
}: {
  sourcesOn: boolean;
  useSources: boolean;
  onUseSources: (on: boolean) => void;
  attachmentsOn: boolean;
  attachments: Attachments;
  canSave: boolean;
  busy: boolean;
}) {
  const t = useTranslations("ai.chat");
  const input = useRef<HTMLInputElement>(null);
  if (!sourcesOn && !attachmentsOn) return null;
  const { list, adding, cost } = attachments;
  return (
    <div className="flex flex-col gap-2" data-testid="chat-context">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {sourcesOn ? (
          <div className="flex items-center gap-2">
            <Switch
              checked={useSources}
              onCheckedChange={onUseSources}
              label={t("sources.label")}
              disabled={busy}
            />
            <span className="text-sm" aria-hidden>
              {t("sources.label")}
            </span>
          </div>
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
        {sourcesOn ? (
          <p className="m-0 basis-full text-xs text-muted" data-testid="chat-sources-note">
            {useSources ? t("sources.on") : t("sources.off")}
          </p>
        ) : null}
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
              onRemove={() => void attachments.remove(attachment)}
              onSave={() => void attachments.save(attachment)}
            />
          ))}
        </ul>
      ) : null}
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
