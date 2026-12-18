"use client";

import { useTranslations } from "next-intl";
import { Field, InfoTip, Select, Switch } from "@/components/ui";
import { AiField, type AiCompletion } from "@/features/ai-complete";
import type { TemplateSettings } from "../versions";

/** The value of "the default design" in the select (an empty one is not allowed). */
const DEFAULT_DESIGN = "__default";
/** The fields here, by their name in the contract: a refusal about one of them shows in it. */
export const SETTINGS_SHOWN = ["type", "email_template", "required_send_email"];

/** The options the backend offers, with the saved value when it is no longer one of them. */
const withSaved = (options: readonly string[], saved: string | null): string[] =>
  saved === null || saved === "" || options.includes(saved) ? [...options] : [...options, saved];

/** What every version of a notification shares: the type, the design of the email and whether it goes by email. */
export function SettingsFields({
  draft,
  saved,
  onChange,
  types,
  designs,
  errorOf,
  ai,
}: {
  draft: TemplateSettings;
  /** What is saved now (in a new one, what it starts with). */
  saved: TemplateSettings;
  onChange: (settings: TemplateSettings) => void;
  types: readonly string[];
  designs: readonly string[];
  errorOf: (name: string) => string | undefined;
  ai: AiCompletion;
}) {
  const t = useTranslations("notification");
  const select = (
    name: "type" | "email_template",
    value: string,
    options: { value: string; label: string }[],
    onValueChange: (value: string) => void,
  ) => (
    <Field
      label={t(`fields.${name}`)}
      error={errorOf(name)}
      help={t(`help.${name}`)}
      example={t(`examples.${name}`)}
      helpLabel={t("helpMore", { field: t(`fields.${name}`) })}
      exampleLabel={t("exampleWord")}
    >
      {(control) => (
        <Select
          id={control.id}
          label={t(`fields.${name}`)}
          value={value}
          onValueChange={onValueChange}
          options={options}
        />
      )}
    </Field>
  );
  const sendEmail = t("fields.required_send_email");
  const [type, sends] = [ai.suggested("type"), ai.suggested("required_send_email")];
  return (
    <>
      <AiField ai={ai} name="type" label={t("fields.type")}>
        {select(
          "type",
          typeof type === "string" ? type : draft.type,
          withSaved(types, saved.type).map((value) => ({ value, label: value })),
          (value) => {
            ai.edited("type");
            onChange({ ...draft, type: value });
          },
        )}
      </AiField>
      {select(
        "email_template",
        draft.emailTemplate ?? DEFAULT_DESIGN,
        [
          { value: DEFAULT_DESIGN, label: t("versions.defaultDesign") },
          ...withSaved(designs, saved.emailTemplate).map((value) => ({ value, label: value })),
        ],
        (value) => {
          onChange({ ...draft, emailTemplate: value === DEFAULT_DESIGN ? null : value });
        },
      )}
      <AiField ai={ai} name="required_send_email" label={sendEmail}>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-sm font-semibold">
            {sendEmail}
            <InfoTip
              label={t("helpMore", { field: sendEmail })}
              help={t("help.required_send_email")}
            />
          </span>
          <Switch
            label={sendEmail}
            checked={typeof sends === "boolean" ? sends : draft.sendEmail}
            onCheckedChange={(value) => {
              ai.edited("required_send_email");
              onChange({ ...draft, sendEmail: value });
            }}
          />
        </div>
      </AiField>
    </>
  );
}
