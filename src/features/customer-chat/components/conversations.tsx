"use client";

import { Mail, MessagesSquare } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  InlineAlert,
  Pagination,
  Sheet,
  Skeleton,
} from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import {
  conversationAction,
  conversationsAction,
  deleteConversationAction,
} from "../actions/company";
import type { ConversationDetail, ConversationPage, ConversationSummary } from "../rules";

const SIZES = [10, 25, 50] as const;

/**
 * What the visitors asked, the newest first: where it was opened, its first question, and whether the visitor left an
 * email. Each one opens to read it whole, and can be deleted (it asks first).
 */
export function Conversations({
  first,
  keepDays,
}: {
  first: ConversationPage | null;
  keepDays: number;
}) {
  const t = useTranslations("customerChat.conversations");
  const format = useFormatter();
  const errors = useErrorText();
  const [list, setList] = useState<ConversationPage | null>(first);
  const [loading, startLoading] = useTransition();
  const [failed, setFailed] = useState<ErrorView | null>(
    first === null ? { kind: "unavailable" } : null,
  );
  const [reading, setReading] = useState<ConversationDetail | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<ConversationSummary | null>(null);
  const [deletePending, startDelete] = useTransition();
  const [deleteFailed, setDeleteFailed] = useState<ErrorView | null>(null);

  const load = (page: number, size: number) => {
    startLoading(async () => {
      const answer = await conversationsAction(page, size);
      if (answer.ok === true) {
        setFailed(null);
        setList(answer.value);
      } else setFailed(answer.view);
    });
  };

  const open = (row: ConversationSummary) => {
    setOpening(row.id);
    void conversationAction(row.id)
      .then((answer) => {
        if (answer.ok === true) setReading(answer.value);
        else setFailed(answer.view);
      })
      .finally(() => {
        setOpening(null);
      });
  };

  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" });
  const placeOf = (row: ConversationSummary) =>
    row.place === "page"
      ? t("place.page")
      : (row.website ?? t("place.website")).replace(/^https?:\/\//, "");

  const pageCount = list === null ? 1 : Math.max(1, Math.ceil(list.total / list.size));

  return (
    <div className="flex flex-col gap-4" data-testid="chat-conversations">
      <p className="m-0 text-sm text-muted">
        {keepDays > 0 ? t("keep", { days: keepDays }) : t("keepAlways")}
      </p>
      {failed === null ? null : <InlineAlert tone="danger">{errors.text(failed)}</InlineAlert>}
      {list !== null && list.conversations.length === 0 ? (
        <EmptyState icon={MessagesSquare} title={t("empty.title")} description={t("empty.body")} />
      ) : null}
      {list !== null && list.conversations.length > 0 ? (
        <ul className="m-0 flex list-none flex-col divide-y divide-border rounded-md border border-border p-0">
          {list.conversations.map((row) => (
            <li
              key={row.id}
              className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
              data-testid="chat-conversation"
            >
              <div className="flex min-w-0 flex-col gap-1">
                <p className="m-0 truncate font-medium">{row.preview ?? t("noQuestion")}</p>
                <p className="m-0 flex flex-wrap items-center gap-2 text-sm text-muted">
                  <span>{when(row.lastAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{placeOf(row)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{t("messages", { count: row.messages })}</span>
                  {row.emailLeft ? (
                    <Badge tone="accent">
                      <Mail className="me-1 inline size-3.5" aria-hidden="true" />
                      {t("emailLeft")}
                    </Badge>
                  ) : null}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={opening === row.id}
                  onClick={() => {
                    open(row);
                  }}
                  aria-label={t("readOne", { question: row.preview ?? t("noQuestion") })}
                >
                  {t("read")}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setDeleteFailed(null);
                    setDeleting(row);
                  }}
                  aria-label={t("deleteOne", { question: row.preview ?? t("noQuestion") })}
                >
                  {t("delete")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {loading && list === null ? <Skeleton className="h-24" /> : null}
      {list !== null && list.total > SIZES[0] ? (
        <Pagination
          page={list.page}
          pageCount={pageCount}
          total={list.total}
          size={list.size}
          sizes={SIZES}
          disabled={loading}
          onPageChange={(page) => {
            load(page, list.size);
          }}
          onSizeChange={(size) => {
            load(1, size);
          }}
        />
      ) : null}

      <Sheet
        open={reading !== null}
        onOpenChange={(next) => {
          if (!next) setReading(null);
        }}
        title={t("sheet.title")}
        description={
          reading === null ? undefined : `${when(reading.createdAt)} · ${placeOf(reading)}`
        }
      >
        {reading === null ? null : (
          <div className="flex flex-col gap-4" data-testid="chat-conversation-read">
            {reading.email === null ? null : (
              <InlineAlert tone="info">
                {t("sheet.email")}{" "}
                <a href={`mailto:${reading.email}`} className="font-semibold underline">
                  {reading.email}
                </a>
              </InlineAlert>
            )}
            <ol className="m-0 flex list-none flex-col gap-3 p-0">
              {reading.turns.map((turn, index) => (
                <li
                  key={`${turn.at}-${String(index)}`}
                  className={turn.role === "visitor" ? "self-end text-end" : "self-start"}
                >
                  <p className="m-0 text-xs text-muted">
                    {turn.role === "visitor" ? t("sheet.visitor") : t("sheet.chat")}
                    {turn.role === "assistant" && turn.kind !== "answer"
                      ? ` · ${t(`kind.${turn.kind}`)}`
                      : ""}
                  </p>
                  <p className="m-0 max-w-prose rounded-lg bg-surface-2 px-3 py-2 text-sm whitespace-pre-wrap">
                    {turn.content === "" ? t("sheet.noText") : turn.content}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        )}
      </Sheet>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(next) => {
          if (!next) setDeleting(null);
        }}
        title={t("deleteDialog.title")}
        description={t("deleteDialog.body")}
        confirmLabel={t("deleteDialog.confirm")}
        cancelLabel={t("deleteDialog.cancel")}
        pending={deletePending}
        error={deleteFailed === null ? undefined : errors.text(deleteFailed)}
        onConfirm={() => {
          const row = deleting;
          if (row === null) return;
          startDelete(async () => {
            const answer = await deleteConversationAction(row.id);
            if (answer.ok !== true) {
              setDeleteFailed(answer.view);
              return;
            }
            setDeleting(null);
            setList((previous) =>
              previous === null
                ? previous
                : {
                    ...previous,
                    total: Math.max(0, previous.total - 1),
                    conversations: previous.conversations.filter((one) => one.id !== row.id),
                  },
            );
          });
        }}
      />
    </div>
  );
}
