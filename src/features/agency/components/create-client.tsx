"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { Button, Dialog, Field, InlineAlert, Input, submitKeeping, toast } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { useFieldHelp } from "@/lib/i18n/use-field-help";
import type { AgencyState } from "../schemas";

/** "New client": a one-step dialog with the name only. At the limit of the plan the sheet "Change plan" opens by itself. */
export function CreateClient({
  agencyName,
  action,
}: {
  agencyName: string;
  action: (previous: AgencyState, data: FormData) => Promise<AgencyState>;
}) {
  const t = useTranslations("agency.create");
  const list = useTranslations("agency.clients");
  const errors = useErrorText();
  const help = useFieldHelp("agency.help");
  const [open, setOpen] = useState(false);
  // The dialog closes from the action's own answer, not from an effect that watches its state
  const [state, formAction, pending] = useActionState<AgencyState, FormData>(
    async (previous, data) => {
      const next = await action(previous, data);
      if (next.ok === true) {
        setOpen(false);
        const name = data.get("name");
        toast({
          title: t("done", { name: typeof name === "string" ? name.trim() : "" }),
          description: t("doneNext"),
          tone: "success",
        });
      }
      return next;
    },
    {},
  );
  const nameIssue = state.view?.issues?.find((issue) => issue.field === "name");
  const notice =
    state.view !== undefined &&
    nameIssue === undefined &&
    state.view.reason !== "client_workspaces_limit"
      ? errors.text(state.view)
      : undefined;
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button variant="primary" data-testid="new-client">
          <Plus aria-hidden="true" />
          {list("new")}
        </Button>
      }
      title={t("title", { agency: agencyName })}
      description={t("body")}
    >
      <form onSubmit={submitKeeping(formAction)} className="flex flex-col gap-4" noValidate>
        {notice === undefined ? null : <InlineAlert tone="danger">{notice}</InlineAlert>}
        <Field
          label={t("name")}
          required
          {...help("clientName", t("name"))}
          error={nameIssue === undefined ? undefined : errors.issueText(nameIssue, t("name"))}
        >
          {(control) => <Input {...control} name="name" maxLength={200} autoComplete="off" />}
        </Field>
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setOpen(false);
            }}
          >
            {t("cancel")}
          </Button>
          <Button type="submit" variant="primary" loading={pending}>
            {t("submit")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
