"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, type ReactNode } from "react";
import {
  Button,
  Dialog,
  Field,
  InlineAlert,
  submitKeeping,
  Textarea,
  type ButtonProps,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { FieldHelp } from "@/lib/i18n/use-field-help";
import { REASON_MAX } from "../console-rules";
import type { CompanyState } from "../schemas";

interface FormProps {
  summary?: ReactNode;
  label: string;
  hint: string;
  /** The (i) of the field: what the reason is for, and an example. */
  help: FieldHelp;
  submitLabel: string;
  submitVariant: ButtonProps["variant"];
  action: (previous: CompanyState, formData: FormData) => Promise<CompanyState>;
  close: () => void;
}

/** The form inside the dialog. It lives only while the dialog is open, so it starts clean every time. */
function ReasonForm({
  summary,
  label,
  hint,
  help,
  submitLabel,
  submitVariant,
  action,
  close,
}: FormProps) {
  const t = useTranslations("organizations.console.reasonDialog");
  const errors = useErrorText();
  const [state, formAction, pending] = useActionState<CompanyState, FormData>(action, {});
  useEffect(() => {
    if (state.ok === true) close();
  }, [state, close]);
  const reasonIssue = state.view?.issues?.find((issue) => issue.field === "reason");
  const fieldError = reasonIssue === undefined ? undefined : errors.issueText(reasonIssue, label);
  const notice =
    state.view !== undefined && reasonIssue === undefined ? errors.text(state.view) : undefined;
  return (
    <form onSubmit={submitKeeping(formAction)} className="flex flex-col gap-4" noValidate>
      {notice === undefined ? null : <InlineAlert tone="danger">{notice}</InlineAlert>}
      {summary === undefined ? null : <p className="m-0 text-sm text-muted">{summary}</p>}
      <Field label={label} hint={hint} error={fieldError} required {...help}>
        {(control) => <Textarea {...control} name="reason" rows={3} maxLength={REASON_MAX + 100} />}
      </Field>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="secondary" onClick={close}>
          {t("cancel")}
        </Button>
        <Button type="submit" variant={submitVariant} loading={pending}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

/**
 * A dialog that asks for a reason and sends it with an action: suspending a company and entering it as support both
 * work this way. The reason is required (3 to 500 characters); a wrong one shows under the field and any other refusal
 * as a notice with the text of its code. When the action says it is done the dialog closes (an action that moves the
 * person to another page never comes back).
 */
export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  ...form
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
} & Omit<FormProps, "close" | "submitVariant"> & { submitVariant?: ButtonProps["variant"] }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={title} description={description}>
      <ReasonForm
        {...form}
        submitVariant={form.submitVariant ?? "primary"}
        close={() => {
          onOpenChange(false);
        }}
      />
    </Dialog>
  );
}
