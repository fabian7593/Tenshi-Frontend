"use client";

import { Brain, Pencil, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  ConfirmDialog,
  EmptyState,
  IconButton,
  InfoTip,
  InlineAlert,
  Switch,
  toast,
} from "@/components/ui";
import { useMoment } from "@/lib/i18n/use-moment";
import type { ErrorView } from "@/lib/api-error";
import {
  addMemoryAction,
  deleteAllMemoryAction,
  deleteMemoryAction,
  editMemoryAction,
  setMyMemoryAction,
} from "../actions";
import { isFull, type MemoryItem, type MemorySource, type MemoryView } from "../memory-rules";
import { MemoryFormDialog } from "./memory-form-dialog";
import { useMemoryText } from "./use-memory-text";

const TONES: Record<MemorySource, "accent" | "violet" | "neutral"> = {
  asked: "accent",
  automatic: "violet",
  edited: "neutral",
};

/**
 * "What the AI remembers", a tab of the account (phase 4, 5.9): my switch, what it keeps (only what I ask, or also what it
 * notices), the list with "Change" and "Delete", "Add" and "Delete everything". All of it is mine in this company only;
 * when the company turned the memory off it says so, and the list stays until I delete it.
 */
export function MemoryManager({
  initial,
  companyName,
}: {
  initial: MemoryView;
  /** The company the memory belongs to (null without companies). */
  companyName: string | null;
}) {
  const t = useTranslations("aiMemory.page");
  const form = useTranslations("aiMemory.form");
  const confirm = useTranslations("aiMemory.confirm");
  const done = useTranslations("aiMemory.done");
  const empty = useTranslations("aiMemory.empty");
  const moment = useMoment();
  const texts = useMemoryText(initial.limits.maxChars);
  const listTitle = useId();
  const [view, setView] = useState(initial);
  const [editing, setEditing] = useState<MemoryItem | "new" | null>(null);
  const [removing, setRemoving] = useState<MemoryItem | null>(null);
  const [wiping, setWiping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const companyOff = view.company !== null && !view.company.enabled;
  const canAdd = view.active && !isFull(view);

  const failed = (failure: ErrorView) => {
    setError(texts.ofError(failure));
  };
  const turn = (next: boolean) => {
    setError(null);
    start(async () => {
      const result = await setMyMemoryAction(next);
      if (result.ok !== true) {
        failed(result.view);
        return;
      }
      setView((now) => ({
        ...now,
        person: result.value,
        active: result.value && (now.company?.enabled ?? true),
      }));
      toast({ title: done(result.value ? "on" : "off"), tone: "success" });
    });
  };
  const save = async (text: string): Promise<ErrorView | null> => {
    const result =
      editing === "new" || editing === null
        ? await addMemoryAction({ text, conversationId: null, messageId: null })
        : await editMemoryAction({ id: editing.id, text });
    if (result.ok !== true) return result.view;
    const kept = result.value;
    setView((now) => ({
      ...now,
      items:
        editing === "new"
          ? [kept, ...now.items.filter((item) => item.id !== kept.id)]
          : now.items.map((item) => (item.id === kept.id ? kept : item)),
    }));
    toast({ title: done("saved"), tone: "success" });
    return null;
  };
  const remove = (item: MemoryItem) => {
    start(async () => {
      const result = await deleteMemoryAction(item.id);
      setRemoving(null);
      if (result.ok !== true) {
        failed(result.view);
        return;
      }
      setView((now) => ({ ...now, items: now.items.filter((one) => one.id !== item.id) }));
      toast({ title: done("deleted"), tone: "success" });
    });
  };
  const removeAll = () => {
    start(async () => {
      const result = await deleteAllMemoryAction();
      setWiping(false);
      if (result.ok !== true) {
        failed(result.view);
        return;
      }
      setView((now) => ({ ...now, items: [] }));
      toast({ title: done("deletedAll"), tone: "success" });
    });
  };
  const dateOf = (iso: string) => {
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? "" : moment(date, { dateStyle: "medium" });
  };
  const addButton = (
    <Button
      size="sm"
      variant={view.items.length === 0 ? "primary" : "secondary"}
      disabled={!canAdd || pending}
      onClick={() => {
        setError(null);
        setEditing("new");
      }}
      data-testid="memory-add"
    >
      <Plus aria-hidden />
      {t("add")}
    </Button>
  );

  return (
    <div className="flex flex-col gap-5" data-testid="memory-page">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-lg font-semibold">{t("title")}</h2>
        <p className="m-0 text-sm text-muted">
          {companyName === null ? t("body") : t("bodyCompany", { name: companyName })}
        </p>
      </div>
      <Card>
        <CardContent className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3">
            <span className="flex items-center gap-1.5 font-medium">
              {t("switch")}
              <InfoTip
                label={t("switchHelpLabel")}
                help={t("switchHelp")}
                example={t("switchExample")}
                exampleLabel={form("exampleLabel")}
              />
            </span>
            <Switch
              checked={view.person}
              onCheckedChange={turn}
              label={t("switch")}
              disabled={pending}
            />
          </div>
          <p className="m-0 text-sm text-muted" data-testid="memory-mode">
            {t(view.mode)}
          </p>
          <p className="m-0 text-xs text-muted">{t("never")}</p>
        </CardContent>
      </Card>
      {companyOff ? (
        <InlineAlert tone="info">
          <span data-testid="memory-company-off">{t("companyOff")}</span>
        </InlineAlert>
      ) : null}
      {error === null ? null : <InlineAlert tone="danger">{error}</InlineAlert>}
      {view.items.length === 0 ? (
        <EmptyState
          icon={Brain}
          title={empty("title")}
          description={empty("body")}
          action={view.active ? addButton : undefined}
        />
      ) : (
        <section aria-labelledby={listTitle} className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id={listTitle} className="m-0 text-base font-semibold">
              {t("listLabel")}{" "}
              <span className="text-sm font-normal text-muted" data-testid="memory-count">
                {t("count", { count: view.items.length, max: view.limits.maxItems })}
              </span>
            </h3>
            {addButton}
          </div>
          <ul className="m-0 flex flex-col gap-2 p-0">
            {view.items.map((item) => (
              <li
                key={item.id}
                className="flex list-none items-start gap-1 rounded-lg border border-border bg-surface py-2 ps-3 pe-1"
                data-testid="memory-item"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-1 py-1">
                  <p className="m-0 first-letter:uppercase [overflow-wrap:anywhere]">{item.text}</p>
                  <p className="m-0 flex flex-wrap items-center gap-2 text-xs text-muted">
                    <Badge tone={TONES[item.source]}>{t(`source.${item.source}`)}</Badge>
                    <span>{dateOf(item.updatedAt)}</span>
                  </p>
                </div>
                <IconButton
                  label={t("edit")}
                  variant="ghost"
                  disabled={pending}
                  onClick={() => {
                    setError(null);
                    setEditing(item);
                  }}
                  data-testid="memory-edit"
                >
                  <Pencil aria-hidden />
                </IconButton>
                <IconButton
                  label={t("delete")}
                  variant="ghost"
                  disabled={pending}
                  onClick={() => {
                    setError(null);
                    setRemoving(item);
                  }}
                  data-testid="memory-delete"
                >
                  <Trash2 aria-hidden />
                </IconButton>
              </li>
            ))}
          </ul>
          <div>
            <Button
              variant="secondary"
              size="sm"
              disabled={pending}
              onClick={() => {
                setError(null);
                setWiping(true);
              }}
              data-testid="memory-delete-all"
            >
              <Trash2 aria-hidden />
              {t("deleteAll")}
            </Button>
          </div>
        </section>
      )}
      {editing === null ? null : (
        <MemoryFormDialog
          key={editing === "new" ? "new" : editing.id}
          open
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
          title={form(editing === "new" ? "addTitle" : "editTitle")}
          initial={editing === "new" ? "" : editing.text}
          max={view.limits.maxChars}
          onSave={save}
        />
      )}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        title={confirm("deleteTitle")}
        description={confirm("deleteBody")}
        confirmLabel={confirm("delete")}
        cancelLabel={confirm("cancel")}
        pending={pending}
        onConfirm={() => {
          if (removing !== null) remove(removing);
        }}
      />
      <ConfirmDialog
        open={wiping}
        onOpenChange={setWiping}
        title={confirm("deleteAllTitle")}
        description={confirm("deleteAllBody", { count: view.items.length })}
        confirmLabel={confirm("deleteAll")}
        cancelLabel={confirm("cancel")}
        pending={pending}
        onConfirm={removeAll}
      />
    </div>
  );
}
