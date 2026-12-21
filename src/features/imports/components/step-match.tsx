"use client";

import { useTranslations } from "next-intl";
import { Field, InlineAlert, Select } from "@/components/ui";
import { missingFields, sharedColumns, type ColumnChoice, type MatchedColumn } from "../rules";

/** A field of the importer, with what it is for (the importer may say it). */
export interface ImporterField {
  field: string;
  label: string;
  hint: string | null;
  required: boolean;
}

/** Step 2: which column of the file fills each field. The first guess comes from the names of the columns. */
export function StepMatch({
  fields,
  headers,
  choice,
  onChange,
}: {
  fields: readonly ImporterField[];
  headers: readonly string[];
  choice: ColumnChoice;
  onChange: (choice: ColumnChoice) => void;
}) {
  const t = useTranslations("imports.match");
  const NONE = "__none__";
  const options = [
    ...headers.map((header) => ({ value: header, label: header })),
    { value: NONE, label: t("none") },
  ];
  const columns: MatchedColumn[] = fields.map((item) => ({
    ...item,
    header: choice[item.field] || null,
  }));
  const missing = new Set(missingFields(columns, choice));
  const shared = new Set(sharedColumns(choice));
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">{t("help")}</p>
      {fields.map((item) => (
        <Field
          key={item.field}
          label={item.label}
          required={item.required}
          help={item.hint ?? (item.required ? t("requiredHelp") : t("optionalHelp"))}
          example={t("example", { label: item.label })}
          error={
            missing.has(item.field)
              ? t("missing")
              : shared.has(item.field)
                ? t("shared")
                : undefined
          }
        >
          {(control) => (
            <Select
              id={control.id}
              label={item.label}
              value={(choice[item.field] ?? "") === "" ? NONE : (choice[item.field] ?? NONE)}
              options={options}
              onValueChange={(value) => {
                onChange({ ...choice, [item.field]: value === NONE ? "" : value });
              }}
            />
          )}
        </Field>
      ))}
      {missing.size > 0 ? <InlineAlert tone="warning">{t("missingAll")}</InlineAlert> : null}
    </div>
  );
}
