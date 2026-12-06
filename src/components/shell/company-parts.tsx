"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button, Dialog, Field, InlineAlert, Input, submitKeeping } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { ShellActions, ShellCreateState, ShellOrganization } from "./types";

/** The reason a company is suspended, in a line under its name; only the owner gets one from the backend. */
export function SuspendedReason({ organization }: { organization: ShellOrganization }) {
  const t = useTranslations("shell.company");
  if (organization.suspended !== true) return null;
  const reason = organization.suspendedReason;
  if (reason === null || reason === undefined || reason === "") return null;
  return (
    <span className="mt-0.5 block whitespace-normal break-words text-xs font-normal text-muted">
      {t("suspendedReason", { reason })}
    </span>
  );
}

/** The new-company dialog of the switcher: one field, the same action as the welcome screen. */
export function NewCompanyDialog({
  open,
  onOpenChange,
  createCompany,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  createCompany: NonNullable<ShellActions["createCompany"]>;
}) {
  const t = useTranslations("shell.company");
  const errors = useErrorText();
  const [state, action, pending] = useActionState<ShellCreateState, FormData>(createCompany, {});
  const nameIssue = state.view?.issues?.find((issue) => issue.field === "name");
  const fieldError = nameIssue === undefined ? undefined : errors.issueText(nameIssue, t("name"));
  const notice =
    state.view !== undefined && nameIssue === undefined ? errors.text(state.view) : undefined;
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("newTitle")}
      description={t("newBody")}
    >
      <form onSubmit={submitKeeping(action)} className="flex flex-col gap-4" noValidate>
        {notice === undefined ? null : <InlineAlert tone="danger">{notice}</InlineAlert>}
        <Field label={t("name")} error={fieldError} required>
          {(control) => <Input {...control} name="name" autoComplete="organization" />}
        </Field>
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              onOpenChange(false);
            }}
          >
            {t("cancel")}
          </Button>
          <Button type="submit" variant="primary" loading={pending}>
            {t("create")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
