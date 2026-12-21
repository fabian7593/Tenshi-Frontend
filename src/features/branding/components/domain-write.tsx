"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button, Field, InlineAlert, Input, submitKeeping } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { useFieldHelp } from "@/lib/i18n/use-field-help";
import { DOMAIN_INPUT_MAX, domainProblem, type DomainState } from "../domain-rules";
import { DomainRecords } from "./domain-records";

/**
 * Step one: the domain. The backend judges it and each mistake has its own advice. When another company wrote the same
 * domain and never proved it, the record that proves it is of this one appears here, and saving again finishes it.
 */
export function DomainWrite({
  domain,
  save,
  cancel,
}: {
  domain: string;
  save: (previous: DomainState, data: FormData) => Promise<DomainState>;
  /** Back to the domain already written; missing when there is none. */
  cancel?: () => void;
}) {
  const t = useTranslations("branding.domain");
  const errors = useErrorText();
  const help = useFieldHelp("branding.help");
  const [state, action, pending] = useActionState<DomainState, FormData>(async (previous, data) => {
    const next = await save(previous, data);
    // The same domain again changes nothing in the page, so the form itself goes back to its records
    if (next.ok === true) cancel?.();
    return next;
  }, {});
  const problem = domainProblem(state);
  const proof = problem === "takenProof" ? (state.proof ?? []) : [];
  return (
    <form onSubmit={submitKeeping(action)} className="flex flex-col gap-4" noValidate>
      {state.view !== undefined && problem === null ? (
        <InlineAlert tone="danger">{errors.text(state.view)}</InlineAlert>
      ) : null}
      <Field
        label={t("write.label")}
        hint={t("write.hint", { example: t("write.example") })}
        {...help("domain", t("write.label"))}
        error={
          problem === null
            ? undefined
            : t(`problem.${problem}`, { example: t("write.example"), max: DOMAIN_INPUT_MAX })
        }
        className="max-w-md"
      >
        {(control) => (
          <Input
            {...control}
            name="domain"
            defaultValue={domain}
            placeholder={t("write.example")}
            inputMode="url"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        )}
      </Field>
      {proof.length === 0 ? null : <DomainRecords records={proof} />}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" loading={pending}>
          {proof.length === 0 ? t("write.submit") : t("write.again")}
        </Button>
        {cancel === undefined ? null : (
          <Button type="button" variant="ghost" onClick={cancel}>
            {t("write.cancel")}
          </Button>
        )}
      </div>
    </form>
  );
}
