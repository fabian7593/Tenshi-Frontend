"use client";

import { useTranslations } from "next-intl";
import { Field, Input } from "@/components/ui";
import type { ApiIssue } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { PlanDraft } from "../plan-draft";
import { creditFields, type CreditOption, type PlanOptions } from "../plan-options";
import { AddOwnCredit } from "./plan-own";
import { useFieldHelp } from "./use-field-help";

/** The credits of each period besides the ones of the AI (which have their section): one field per kind the app has, by name. */
export function PlanCredits({
  draft,
  onChange,
  issues,
  options,
}: {
  draft: PlanDraft;
  onChange: (next: PlanDraft) => void;
  issues: readonly ApiIssue[];
  options: PlanOptions;
}) {
  const t = useTranslations("billing.editor.credits");
  const errors = useErrorText();
  const help = useFieldHelp("plan");
  const problem = issues.find((item) => item.field === "credits");
  const fields = creditFields(
    options,
    draft.credits.map((row) => row.type.trim()),
  );
  const change = (type: string, value: string) => {
    // One left empty stays in the draft (its field must not go away while a person types) and is not sent
    const at = draft.credits.findIndex((row) => row.type.trim() === type);
    if (at < 0) onChange({ ...draft, credits: [...draft.credits, { type, credits: value }] });
    else
      onChange({
        ...draft,
        credits: draft.credits.map((row, index) =>
          index === at ? { ...row, credits: value } : row,
        ),
      });
  };
  const errorOf = (item: CreditOption): string | undefined => {
    const found = issues.find((one) => one.field === `credits.${item.type}`);
    return found === undefined ? undefined : errors.issueText(found, item.name);
  };
  return (
    <div className="flex flex-col gap-4">
      {fields.length === 0 ? null : (
        <div className="grid gap-4 sm:grid-cols-2">
          {fields.map((item) => (
            <Field
              key={item.type}
              label={item.name}
              {...help("creditAmount", item.name)}
              hint={item.description ?? t("noneHint")}
              error={errorOf(item)}
            >
              {(control) => (
                <Input
                  {...control}
                  data-testid={`plan-credit-${item.type}`}
                  inputMode="numeric"
                  autoComplete="off"
                  value={draft.credits.find((row) => row.type.trim() === item.type)?.credits ?? ""}
                  onChange={(event) => {
                    change(item.type, event.target.value);
                  }}
                />
              )}
            </Field>
          ))}
        </div>
      )}
      {problem === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {errors.issueText(problem, t("title"))}
        </p>
      )}
      <AddOwnCredit draft={draft} onChange={onChange} />
    </div>
  );
}
