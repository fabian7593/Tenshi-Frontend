"use client";

import { useTranslations } from "next-intl";
import type { Dispatch, SetStateAction } from "react";
import { Field, Input, Tabs, Textarea } from "@/components/ui";
import { languageName } from "@/lib/i18n/languages";
import { ANNOUNCEMENT_LIMITS, type AnnouncementText } from "../schemas";

/** "What it says": one tab per language, each with a subject and a message; an empty language is skipped. */
export function AnnouncementTexts({
  languages,
  texts,
  setTexts,
  onEdit,
}: {
  languages: readonly string[];
  texts: Record<string, AnnouncementText>;
  setTexts: Dispatch<SetStateAction<Record<string, AnnouncementText>>>;
  onEdit: () => void;
}) {
  const t = useTranslations("email.composer");
  const help = (name: string) => t("helpLabel", { name });
  return (
    <>
      <>
        <p className="text-sm text-muted">{t("texts.intro")}</p>
        <Tabs
          label={t("texts.languages")}
          items={languages.map((language) => {
            const text = texts[language] ?? { subject: "", body: "" };
            const written = text.subject.trim() !== "" || text.body.trim() !== "";
            const set = (change: Partial<AnnouncementText>) => {
              setTexts((all) => ({ ...all, [language]: { ...text, ...change } }));
              onEdit();
            };
            return {
              value: language,
              label: languageName(language),
              lang: language,
              note: written ? t("texts.written") : undefined,
              content: (
                <div className="flex flex-col gap-4 pt-4">
                  <Field
                    label={t("texts.subject")}
                    help={t("texts.subjectHelp")}
                    example={t("texts.subjectExample")}
                    helpLabel={help(t("texts.subject"))}
                    exampleLabel={t("example")}
                  >
                    {(control) => (
                      <Input
                        {...control}
                        lang={language}
                        value={text.subject}
                        maxLength={ANNOUNCEMENT_LIMITS.subject}
                        onChange={(event) => {
                          set({ subject: event.target.value });
                        }}
                      />
                    )}
                  </Field>
                  <Field
                    label={t("texts.body")}
                    help={t("texts.bodyHelp")}
                    example={t("texts.bodyExample")}
                    helpLabel={help(t("texts.body"))}
                    exampleLabel={t("example")}
                    hint={t("texts.bodyHint")}
                  >
                    {(control) => (
                      <Textarea
                        {...control}
                        lang={language}
                        rows={10}
                        value={text.body}
                        maxLength={ANNOUNCEMENT_LIMITS.body}
                        onChange={(event) => {
                          set({ body: event.target.value });
                        }}
                      />
                    )}
                  </Field>
                </div>
              ),
            };
          })}
        />
      </>
    </>
  );
}
