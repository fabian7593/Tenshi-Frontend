"use client";

import { LoaderCircle, MoreHorizontal, Plus, Users } from "lucide-react";
import Link from "@/components/ui/link";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Button,
  ConfirmDialog,
  Dialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  IconButton,
  Input,
  cn,
  toast,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { deleteConversationAction, renameConversationAction } from "../actions/chat";
import { byDay } from "../by-day";
import type { ConversationRow } from "../chat-rules";
import type { SharedPage } from "../sharing-rules";
import { SharedList } from "./shared-list";

/** What the person may do with their conversations (the permissions of the AI; the backend decides again). */
export interface ListRights {
  rename: boolean;
  remove: boolean;
}

function Row({
  row,
  current,
  rights,
  onRename,
  onDelete,
  onOpen,
}: {
  row: ConversationRow;
  current: boolean;
  rights: ListRights;
  onRename: (row: ConversationRow) => void;
  onDelete: (row: ConversationRow) => void;
  onOpen: () => void;
}) {
  const t = useTranslations("ai.chat");
  const share = useTranslations("ai.share");
  return (
    <li className="group flex items-center gap-1">
      <Link
        href={`/ai/chat/${row.id}`}
        aria-current={current ? "page" : undefined}
        onClick={onOpen}
        className={cn(
          "flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-text no-underline hover:bg-surface-2",
          current && "bg-accent-soft font-semibold text-accent",
        )}
        data-testid="chat-row"
      >
        <span className="min-w-0 flex-1 truncate">{row.title}</span>
        {row.shared === true ? (
          <span className="shrink-0 text-muted" data-testid="chat-row-shared">
            <Users className="size-3.5" aria-hidden />
            <span className="sr-only">{share("shared")}</span>
          </span>
        ) : null}
        {row.answering ? (
          <span className="shrink-0 text-accent" data-testid="chat-row-answering">
            <LoaderCircle className="size-3.5 motion-safe:animate-spin" aria-hidden />
            <span className="sr-only">{t("answering")}</span>
          </span>
        ) : null}
      </Link>
      {rights.rename || rights.remove ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton
              label={t("more", { title: row.title })}
              variant="ghost"
              data-testid="chat-row-menu"
            >
              <MoreHorizontal aria-hidden />
            </IconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            {rights.rename ? (
              <DropdownMenuItem
                onSelect={() => {
                  onRename(row);
                }}
              >
                {t("rename")}
              </DropdownMenuItem>
            ) : null}
            {rights.remove ? (
              <DropdownMenuItem
                danger
                onSelect={() => {
                  onDelete(row);
                }}
              >
                {t("delete")}
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </li>
  );
}

/**
 * My conversations: "New conversation", the ones others share with me, and mine: used today and before. Each one of mine
 * may be renamed or deleted for good (only its owner; the backend decides again). [onOpen] closes the panel on a phone.
 */
export function ConversationList({
  rows,
  currentId,
  rights,
  shared = null,
  onRenamed,
  onDeleted,
  onOpen,
  onNew,
}: {
  rows: readonly ConversationRow[];
  currentId: string | null;
  rights: ListRights;
  /** "Shared with me"; `null` when there is no sharing here. */
  shared?: SharedPage | null;
  onRenamed: (id: string, title: string) => void;
  onDeleted: (id: string) => void;
  onOpen: () => void;
  onNew: () => void;
}) {
  const t = useTranslations("ai.chat");
  const share = useTranslations("ai.share");
  const errors = useErrorText();
  const [renaming, setRenaming] = useState<ConversationRow | null>(null);
  const [title, setTitle] = useState("");
  const [deleting, setDeleting] = useState<ConversationRow | null>(null);
  const [pending, start] = useTransition();
  const { today, earlier } = byDay(rows, new Date());

  const rename = () => {
    if (renaming === null) return;
    const id = renaming.id;
    start(async () => {
      const result = await renameConversationAction(id, title);
      if (result.ok === true) {
        onRenamed(id, result.title);
        setRenaming(null);
        toast({ title: t("renamed"), tone: "success" });
      } else toast({ title: errors.text(result.view), tone: "danger" });
    });
  };
  const remove = () => {
    if (deleting === null) return;
    const id = deleting.id;
    start(async () => {
      const result = await deleteConversationAction(id);
      if (result.ok === true) {
        setDeleting(null);
        onDeleted(id);
        toast({ title: t("deleted"), tone: "success" });
      } else toast({ title: errors.text(result.view), tone: "danger" });
    });
  };
  const group = (label: string, list: readonly ConversationRow[]) =>
    list.length === 0 ? null : (
      <div className="flex flex-col gap-1">
        <p className="m-0 px-2 text-xs font-semibold text-muted">{label}</p>
        <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
          {list.map((row) => (
            <Row
              key={row.id}
              // Where sharing is off nobody reads what was shared before
              row={shared === null ? { ...row, shared: false } : row}
              current={row.id === currentId}
              rights={rights}
              onRename={(chosen) => {
                setTitle(chosen.title);
                setRenaming(chosen);
              }}
              onDelete={setDeleting}
              onOpen={onOpen}
            />
          ))}
        </ul>
      </div>
    );

  return (
    <nav aria-label={t("listLabel")} className="flex flex-col gap-3" data-testid="chat-list">
      <Button asChild variant="primary">
        <Link
          href="/ai/chat"
          onClick={() => {
            onOpen();
            onNew();
          }}
          data-testid="chat-new"
        >
          <Plus aria-hidden />
          {t("new")}
        </Link>
      </Button>
      {shared === null ? null : <SharedList first={shared} currentId={currentId} onOpen={onOpen} />}
      {rows.length === 0 ? <p className="m-0 px-2 text-sm text-muted">{t("empty")}</p> : null}
      {group(t("today"), today)}
      {group(t("earlier"), earlier)}
      <Dialog
        open={renaming !== null}
        onOpenChange={(open) => {
          if (!open) setRenaming(null);
        }}
        title={t("renameTitle")}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setRenaming(null);
              }}
            >
              {t("cancel")}
            </Button>
            <Button variant="primary" disabled={pending || title.trim() === ""} onClick={rename}>
              {t("save")}
            </Button>
          </>
        }
      >
        <label className="flex flex-col gap-1 text-sm">
          <span>{t("renameLabel")}</span>
          <Input
            value={title}
            maxLength={200}
            onChange={(event) => {
              setTitle(event.target.value);
            }}
            data-testid="chat-rename-input"
          />
        </label>
      </Dialog>
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={t("deleteTitle")}
        description={
          deleting?.shared === true ? `${t("deleteBody")} ${share("deleteToo")}` : t("deleteBody")
        }
        confirmLabel={t("delete")}
        cancelLabel={t("cancel")}
        confirmVariant="danger"
        pending={pending}
        onConfirm={remove}
      />
    </nav>
  );
}
