"use client";

import { Trash2, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Field,
  IconButton,
  InlineAlert,
  Select,
  toast,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { useFieldHelp } from "@/lib/i18n/use-field-help";
import { assignAction, unassignAction } from "../actions/clients";
import type { Assignment } from "../schemas";

/** The people of the agency assigned to one space: the list, "Assign" (a select of the agency members) and "Remove". */
export function AssignmentsCard({
  clientId,
  clientName,
  assigned,
  candidates,
  canManage,
}: {
  clientId: string;
  clientName: string;
  assigned: readonly Assignment[];
  /** Members of the agency who can still be assigned (the server already left out the ones above the person). */
  candidates: readonly { userId: string; name: string }[];
  canManage: boolean;
}) {
  const t = useTranslations("agency.detail.assignments");
  const create = useTranslations("agency.create");
  const errors = useErrorText();
  const help = useFieldHelp("agency.help");
  const [pick, setPick] = useState("");
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [removing, setRemoving] = useState<Assignment | null>(null);
  const [pending, startTransition] = useTransition();
  const labelOf = (item: Assignment) => item.name || item.email || "";

  const run = (task: () => ReturnType<typeof assignAction>, done: string, after: () => void) => {
    startTransition(async () => {
      const result = await task();
      if (result.ok === true) {
        setFailure(undefined);
        after();
        toast({ title: done, tone: "success" });
      } else setFailure(errors.text(result.view));
    });
  };

  return (
    <Card data-testid="assignments">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <p className="m-0 text-sm text-muted">{t("body")}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {failure === undefined ? null : <InlineAlert tone="danger">{failure}</InlineAlert>}
        {assigned.length === 0 ? (
          <p className="m-0 text-sm text-muted">{t("empty")}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col divide-y divide-border p-0">
            {assigned.map((item) => (
              <li key={item.userId} className="flex items-center justify-between gap-3 py-2">
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">{labelOf(item)}</span>
                  {item.email !== null && item.name !== "" ? (
                    <span className="truncate text-[13px] text-muted">{item.email}</span>
                  ) : null}
                </span>
                {canManage ? (
                  <IconButton
                    label={t("remove", { name: labelOf(item) })}
                    onClick={() => {
                      setRemoving(item);
                    }}
                  >
                    <Trash2 aria-hidden="true" />
                  </IconButton>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {canManage ? (
          candidates.length === 0 ? (
            <p className="m-0 text-sm text-muted">{t("none")}</p>
          ) : (
            <div className="flex flex-wrap items-end gap-3">
              <Field
                label={t("pick")}
                className="min-w-[240px] flex-1"
                {...help("assignPerson", t("pick"))}
              >
                {(control) => (
                  <Select
                    id={control.id}
                    label={t("pick")}
                    value={pick}
                    placeholder={t("pickPlaceholder")}
                    options={candidates.map((item) => ({ value: item.userId, label: item.name }))}
                    onValueChange={setPick}
                  />
                )}
              </Field>
              <Button
                type="button"
                variant="primary"
                disabled={pick === ""}
                loading={pending && removing === null}
                onClick={() => {
                  run(
                    () => assignAction(clientId, pick),
                    t("added", {
                      name: candidates.find((item) => item.userId === pick)?.name ?? "",
                      client: clientName,
                    }),
                    () => {
                      setPick("");
                    },
                  );
                }}
              >
                <UserPlus aria-hidden="true" />
                {t("add")}
              </Button>
            </div>
          )
        ) : null}
      </CardContent>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(next) => {
          if (!next) setRemoving(null);
        }}
        title={t("removeTitle", {
          name: removing === null ? "" : labelOf(removing),
          client: clientName,
        })}
        description={t("removeBody")}
        confirmLabel={t("remove", { name: removing === null ? "" : labelOf(removing) })}
        cancelLabel={create("cancel")}
        pending={pending}
        onConfirm={() => {
          if (removing === null) return;
          run(
            () => unassignAction(clientId, removing.userId),
            t("removed", { name: labelOf(removing), client: clientName }),
            () => {
              setRemoving(null);
            },
          );
        }}
      />
    </Card>
  );
}
