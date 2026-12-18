"use client";

import { useTranslations } from "next-intl";
import {
  Accordion,
  Field,
  InfoTip,
  Input,
  Switch,
  Textarea,
  type FieldControlProps,
} from "@/components/ui";
import { AiField, type AiCompletion } from "@/features/ai-complete";
import type { VersionTexts } from "../versions";

type TextKey = Exclude<keyof VersionTexts, "fromMessagesFile">;

/** The field of the contract behind each text, with its limit: its label, help and example are in the messages. */
const TEXTS = {
  subject: { name: "subject", max: 100, long: false },
  emailMessage: { name: "email_message", max: 800, long: true },
  notificationMessage: { name: "notification_message", max: 800, long: true },
  actionText: { name: "action_text", max: 400, long: false },
  actionUrl: { name: "action_url", max: 800, long: false },
  anotherMessage: { name: "another_message", max: 800, long: true },
} as const satisfies Record<TextKey, { name: string; max: number; long: boolean }>;

const REQUIRED: readonly TextKey[] = ["subject", "emailMessage"];

/**
 * The texts of one version. The ones almost everybody edits are in sight; the extra text for the app's own screens and the
 * switch of `emailMessages.json` (for who writes the code) wait under "More options".
 */
export function VersionFields({
  texts,
  language,
  onChange,
  errorOf,
  ai,
}: {
  texts: VersionTexts;
  /** The language the texts are written in: the browser checks the spelling with it. */
  language: string;
  onChange: (patch: Partial<VersionTexts>) => void;
  /** The error under a field, by its name in the contract. */
  errorOf: (name: string) => string | undefined;
  /** "Complete with AI": what it suggests is shown in the field, marked, until the person decides. */
  ai?: AiCompletion;
}) {
  const t = useTranslations("notification");
  const field = (key: TextKey) => {
    const { name, max, long } = TEXTS[key];
    const suggested = ai?.suggested(name, language);
    const control = (props: FieldControlProps) => {
      const shared = {
        ...props,
        lang: key === "actionUrl" ? undefined : language,
        value: typeof suggested === "string" ? suggested : texts[key],
        maxLength: max,
        onChange: (event: { target: { value: string } }) => {
          ai?.edited(name, language);
          onChange({ [key]: event.target.value });
        },
      };
      return long ? (
        <Textarea {...shared} invalid={props["aria-invalid"] === true} />
      ) : (
        <Input {...shared} />
      );
    };
    const drawn = (
      <Field
        label={t(`fields.${name}`)}
        error={errorOf(name)}
        required={REQUIRED.includes(key)}
        help={t(`help.${name}`)}
        example={t(`examples.${name}`)}
        helpLabel={t("helpMore", { field: t(`fields.${name}`) })}
        exampleLabel={t("exampleWord")}
      >
        {control}
      </Field>
    );
    return ai === undefined ? (
      drawn
    ) : (
      <AiField ai={ai} name={name} label={t(`fields.${name}`)} language={language}>
        {drawn}
      </AiField>
    );
  };
  const fromFile = t("fields.text_from_email_message_json");
  return (
    <div className="flex max-w-xl flex-col gap-5">
      {field("subject")}
      {field("emailMessage")}
      {field("notificationMessage")}
      {field("actionText")}
      {field("actionUrl")}
      <Accordion
        headingLevel={2}
        items={[
          {
            value: "more",
            title: t("versions.more"),
            content: (
              <div className="flex flex-col gap-5 pt-1 text-text">
                {field("anotherMessage")}
                <div className="flex items-center justify-between gap-4">
                  <span className="flex items-center gap-1.5 text-sm font-semibold">
                    {fromFile}
                    <InfoTip
                      label={t("helpMore", { field: fromFile })}
                      help={t("help.text_from_email_message_json")}
                    />
                  </span>
                  <Switch
                    label={fromFile}
                    checked={texts.fromMessagesFile}
                    onCheckedChange={(fromMessagesFile) => {
                      onChange({ fromMessagesFile });
                    }}
                  />
                </div>
              </div>
            ),
          },
        ]}
      />
    </div>
  );
}
