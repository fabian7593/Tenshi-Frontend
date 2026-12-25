"use client";

import { ArrowDown, ArrowUp, List, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button, Card, ConfirmDialog, EmptyState, toast } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { inLanguage } from "@/lib/i18n/translations";
import { removeOptionAction } from "../actions";
import type { EditableOption } from "../rules";
import { OptionDialog } from "./option-dialog";
import { useListAction } from "./use-list-action";
import { moveMark, useOptionOrder, type Step } from "./use-option-order";

/**
 * The options of a list, in the order people see them in a form: add, edit, move up or down and remove. Each button follows its
 * permission, and the action asks for it again.
 */
export function OptionList({
  type,
  options,
  languages,
  may,
}: {
  type: string;
  options: readonly EditableOption[];
  /** The active languages of the platform, the default one first. */
  languages: readonly string[];
  may: { create: boolean; update: boolean; remove: boolean };
}) {
  const t = useTranslations("lists.options");
  const locale = useLocale();
  const errors = useErrorText();
  /** The option in the window: `"new"` for one that does not exist yet. */
  const [editing, setEditing] = useState<EditableOption | "new" | null>(null);
  const [removing, setRemoving] = useState<EditableOption | null>(null);
  const [heard, setHeard] = useState("");
  const removal = useListAction();
  const { shown, move, listRef } = useOptionOrder(type, options, (view) => {
    setHeard("");
    toast({ tone: "danger", title: t("orderFailed"), description: errors.text(view) });
  });
  const nameOf = (option: EditableOption) => inLanguage(option.name, option.translations, locale);
  const step = (option: EditableOption, by: Step) => {
    const ids = move(option.id, by);
    setHeard(
      t("moved", {
        name: nameOf(option),
        place: ids.indexOf(option.id) + 1,
        total: ids.length,
      }),
    );
  };
  const add = may.create ? (
    <Button
      variant="primary"
      data-testid="option-add"
      onClick={() => {
        setEditing("new");
      }}
    >
      <Plus aria-hidden="true" />
      {t("add")}
    </Button>
  ) : undefined;

  return (
    <div className="flex flex-col gap-4">
      {shown.length === 0 ? (
        <EmptyState
          icon={List}
          title={t("empty.title")}
          description={t("empty.body")}
          action={add}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="m-0 max-w-prose text-sm text-muted">
              {t(may.update && shown.length > 1 ? "orderHint" : "orderNote")}
            </p>
            {add}
          </div>
          <Card>
            <ul
              ref={listRef}
              aria-label={t("label")}
              className="m-0 flex list-none flex-col divide-y divide-border p-0"
              data-testid="option-list"
            >
              {shown.map((option, index) => (
                <li
                  key={option.id}
                  className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="m-0 break-words text-sm font-medium">{nameOf(option)}</p>
                    {option.description === null || option.description === "" ? null : (
                      <p className="m-0 break-words text-[13px] text-muted">{option.description}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {may.update && shown.length > 1
                      ? ([-1, 1] as const).map((by) => {
                          const Arrow = by === -1 ? ArrowUp : ArrowDown;
                          return (
                            <Button
                              key={by}
                              size="sm"
                              className="min-h-11 min-w-11 px-0 sm:min-h-9 sm:min-w-9"
                              data-move={moveMark(option.id, by)}
                              aria-label={t(by === -1 ? "up" : "down", { name: nameOf(option) })}
                              disabled={index === (by === -1 ? 0 : shown.length - 1)}
                              onClick={() => {
                                step(option, by);
                              }}
                            >
                              <Arrow aria-hidden="true" />
                            </Button>
                          );
                        })
                      : null}
                    {may.update ? (
                      <Button
                        size="sm"
                        className="min-h-11 sm:min-h-9"
                        aria-label={t("editNamed", { name: nameOf(option) })}
                        onClick={() => {
                          setEditing(option);
                        }}
                      >
                        {t("edit")}
                      </Button>
                    ) : null}
                    {may.remove ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="min-h-11 sm:min-h-9"
                        aria-label={t("removeNamed", { name: nameOf(option) })}
                        onClick={() => {
                          removal.clear();
                          setRemoving(option);
                        }}
                      >
                        {t("remove")}
                      </Button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
      <p role="status" className="sr-only">
        {heard}
      </p>
      {editing === null ? null : (
        <OptionDialog
          type={type}
          option={editing === "new" ? null : editing}
          options={shown}
          languages={languages}
          onClose={() => {
            setEditing(null);
          }}
        />
      )}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open) setRemoving(null);
        }}
        title={removing === null ? "" : t("removeTitle", { name: nameOf(removing) })}
        description={t("removeBody")}
        confirmLabel={t("remove")}
        cancelLabel={t("cancel")}
        pending={removal.pending}
        error={removal.failure === undefined ? undefined : errors.text(removal.failure)}
        onConfirm={() => {
          if (removing === null) return;
          removal.run(
            () => removeOptionAction(type, removing.id),
            t("removed", { name: nameOf(removing) }),
            () => {
              setRemoving(null);
            },
          );
        }}
      />
    </div>
  );
}
