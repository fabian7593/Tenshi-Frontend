"use client";

import { useTranslations } from "next-intl";
import { languageName } from "@/lib/i18n/languages";
import {
  TRANSLATED_DESCRIPTION_MAX,
  TRANSLATED_NAME_MAX,
  isUntranslated,
  textsIn,
  type TranslatedField,
  type TranslatedTexts,
  type TranslationsDraft,
} from "@/lib/i18n/translations";
import { Field } from "./field";
import { Input } from "./input";
import { Tabs } from "./tabs";
import { Textarea } from "./textarea";

export interface TranslationsFieldProps {
  /**
   * The active languages of the platform, the default one first. With fewer than two there is nothing to translate and
   * nothing is drawn.
   */
  languages: readonly string[];
  value: TranslationsDraft;
  onChange: (value: TranslationsDraft) => void;
  /** The texts as they were written first: what people read where a translation is missing. */
  original: TranslatedTexts;
  /** What can be translated: a pack of credits has only a name. */
  fields?: readonly TranslatedField[];
  /** The longest name there can be, when it is not the usual one. */
  nameMax?: number;
  /** The title and the line under it; off where the section around it already says them. */
  heading?: boolean;
}

/**
 * The texts of something in the other languages: one tab per active language, each named in its own language, with the same
 * fields as the original. An empty field says which text people get instead, and its tab says "not translated". The default
 * language comes last and says "original text": the original is nearly always written in it, so it needs no translation.
 */
export function TranslationsField({
  languages,
  value,
  onChange,
  original,
  fields = ["name", "description"],
  nameMax = TRANSLATED_NAME_MAX,
  heading = true,
}: TranslationsFieldProps) {
  const t = useTranslations("ui.translations");
  const [main, ...others] = languages;
  if (main === undefined || others.length === 0) return null;

  const field = (language: string, key: TranslatedField) => {
    const texts = textsIn(value, language);
    const shown = original[key].trim();
    return (
      <Field
        key={key}
        label={t(key, { language: languageName(language) })}
        hint={texts[key].trim() === "" && shown !== "" ? t("uses", { text: shown }) : undefined}
      >
        {(control) => {
          const shared = {
            ...control,
            lang: language,
            name: `${key}-${language}`,
            autoComplete: "off",
            value: texts[key],
            maxLength: key === "name" ? nameMax : TRANSLATED_DESCRIPTION_MAX,
            onChange: (event: { target: { value: string } }) => {
              onChange({ ...value, [language]: { ...texts, [key]: event.target.value } });
            },
          };
          return key === "name" ? <Input {...shared} /> : <Textarea {...shared} rows={2} />;
        }}
      </Field>
    );
  };

  return (
    <div className="flex min-w-0 flex-col gap-3" data-testid="translations">
      {heading ? (
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-semibold">{t("title")}</span>
          <span className="text-[13px] text-muted">{t("hint")}</span>
        </div>
      ) : null}
      <Tabs
        label={t("tabs")}
        items={[...others, main].map((language) => ({
          value: language,
          label: languageName(language),
          lang: language,
          note: isUntranslated(textsIn(value, language), fields)
            ? t(language === main ? "original" : "missing")
            : undefined,
          content: (
            <div className="flex flex-col gap-4">{fields.map((key) => field(language, key))}</div>
          ),
        }))}
      />
    </div>
  );
}
