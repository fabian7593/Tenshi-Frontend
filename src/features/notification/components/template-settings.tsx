"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Field,
  InfoTip,
  InlineAlert,
  Select,
  Switch,
  toast,
} from "@/components/ui";
import { saveTemplateSettingsAction, type TemplateState } from "../template-actions";
import type { TemplateSettings as Settings } from "../versions";
import { useTemplateErrors } from "./use-template-errors";

/** The value of "the default design" in the select (an empty one is not allowed). */
const DEFAULT_DESIGN = "__default";
const SHOWN = ["type", "email_template", "required_send_email"];

/** The options the backend offers, with the saved value when it is no longer one of them. */
const withSaved = (options: readonly string[], saved: string | null): string[] =>
  saved === null || saved === "" || options.includes(saved) ? [...options] : [...options, saved];

/**
 * What is the same in every version of a notification: the type, the design of the email and whether it goes by email. It is
 * shown once, outside the tabs, with its own button.
 */
export function TemplateSettings({
  id,
  settings,
  types,
  designs,
}: {
  /** Any version of the notification: the backend changes the three values in all of them. */
  id: string;
  settings: Settings;
  types: readonly string[];
  designs: readonly string[];
}) {
  const t = useTranslations("notification");
  const [draft, setDraft] = useState(settings);
  const [state, setState] = useState<TemplateState | null>(null);
  const [pending, start] = useTransition();
  const { errorOf, top } = useTemplateErrors(state, SHOWN);
  const dirty =
    draft.type !== settings.type ||
    draft.emailTemplate !== settings.emailTemplate ||
    draft.sendEmail !== settings.sendEmail;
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
  return (
    <Card data-testid="template-settings">
      <CardHeader>
        <CardTitle>{t("versions.sharedTitle")}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex max-w-xl flex-col gap-5">
          <p className="m-0 text-sm text-muted">{t("versions.sharedBody")}</p>
          {top === undefined ? null : <InlineAlert tone="danger">{top}</InlineAlert>}
          {select(
            "type",
            draft.type,
            withSaved(types, settings.type).map((value) => ({ value, label: value })),
            (type) => {
              setDraft({ ...draft, type });
            },
          )}
          {select(
            "email_template",
            draft.emailTemplate ?? DEFAULT_DESIGN,
            [
              { value: DEFAULT_DESIGN, label: t("versions.defaultDesign") },
              ...withSaved(designs, settings.emailTemplate).map((value) => ({
                value,
                label: value,
              })),
            ],
            (value) => {
              setDraft({ ...draft, emailTemplate: value === DEFAULT_DESIGN ? null : value });
            },
          )}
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
              checked={draft.sendEmail}
              onCheckedChange={(value) => {
                setDraft({ ...draft, sendEmail: value });
              }}
            />
          </div>
          <div>
            <Button
              variant="secondary"
              loading={pending}
              disabled={!dirty}
              onClick={() => {
                start(async () => {
                  const result = await saveTemplateSettingsAction(id, {
                    ...(draft.type === "" ? {} : { type: draft.type }),
                    email_template: draft.emailTemplate,
                    required_send_email: draft.sendEmail,
                  });
                  setState(result);
                  if (result.ok) toast({ tone: "success", title: t("versions.sharedSaved") });
                });
              }}
            >
              {t("versions.sharedSave")}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
