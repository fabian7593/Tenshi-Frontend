"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect } from "react";
import { Button, Field, InlineAlert, Input, submitKeeping } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { useFieldHelp } from "@/lib/i18n/use-field-help";
import { COMPANY_NAME_MAX, type CompanyState } from "../schemas";

/**
 * One field: the name of a company. It creates one (welcome screen) or renames the current one (settings). A wrong
 * name shows under the field with its label; any other refusal shows as a notice with the text of its code.
 */
export function CompanyNameForm({
  action,
  initialName = "",
  submitLabel,
  successLabel,
  readOnly = false,
  onSaved,
}: {
  action: (previous: CompanyState, formData: FormData) => Promise<CompanyState>;
  initialName?: string;
  submitLabel: string;
  successLabel?: string;
  readOnly?: boolean;
  /** Called once the action says it is done (a dialog closes itself with it). */
  onSaved?: () => void;
}) {
  const t = useTranslations("organizations.fields");
  const errors = useErrorText();
  const help = useFieldHelp("organizations.help");
  const [state, formAction, pending] = useActionState<CompanyState, FormData>(action, {});
  useEffect(() => {
    if (state.ok === true) onSaved?.();
  }, [state, onSaved]);
  const nameIssue = state.view?.issues?.find((issue) => issue.field === "name");
  const fieldError = nameIssue === undefined ? undefined : errors.issueText(nameIssue, t("name"));
  const notice =
    state.view !== undefined && nameIssue === undefined ? errors.text(state.view) : undefined;
  return (
    <form onSubmit={submitKeeping(formAction)} className="flex flex-col gap-5" noValidate>
      {notice === undefined ? null : <InlineAlert tone="danger">{notice}</InlineAlert>}
      {state.ok === true && successLabel !== undefined ? (
        <InlineAlert tone="success">{successLabel}</InlineAlert>
      ) : null}
      <Field label={t("name")} error={fieldError} required {...help("companyName", t("name"))}>
        {(control) => (
          <Input
            {...control}
            name="name"
            defaultValue={initialName}
            maxLength={COMPANY_NAME_MAX + 50}
            autoComplete="organization"
            readOnly={readOnly}
          />
        )}
      </Field>
      {readOnly ? null : (
        <Button type="submit" variant="primary" loading={pending} className="self-start">
          {submitLabel}
        </Button>
      )}
    </form>
  );
}
