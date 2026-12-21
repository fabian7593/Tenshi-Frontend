import { z } from "zod";

/**
 * The texts a SaaS writes and its customers read (a plan, a pack of credits, an action that costs credits), in other languages:
 * `{ "es": { "name": "Equipo" } }`. Only the console of the platform gets them (backend 2.1r.2): the name and the description of
 * the row are the original, and everybody else already gets the text of their language. What is not translated is not there,
 * and `{}` is "nothing translated". Pure module.
 *
 * Saving MERGES: an edit sends only what changed. An empty text takes that text away, `null` takes a whole language away, and
 * what is not sent stays, also the texts of a language that is off now (the console does not get those, so it cannot lose them).
 */
export const TRANSLATED_NAME_MAX = 150;
export const TRANSLATED_DESCRIPTION_MAX = 500;

export const translationsWire = z.record(
  z.string(),
  z.object({ name: z.string().optional(), description: z.string().optional() }),
);

/** Language -> its texts. */
export type Translations = z.infer<typeof translationsWire>;

/** The texts that can be translated: a pack of credits has only a name. */
export type TranslatedField = "name" | "description";

/** What the form of one language holds: an empty text is "not translated". */
export type TranslatedTexts = Readonly<Record<TranslatedField, string>>;
export type TranslationsDraft = Readonly<Record<string, TranslatedTexts>>;

const FIELDS: readonly TranslatedField[] = ["name", "description"];
const EMPTY: TranslatedTexts = { name: "", description: "" };

/**
 * What a list of the console shows its reader: the text of [field] in [language] when the SaaS translated it, else the
 * original ("Gratis" for a Spanish reader of the plan "Free"). The editor keeps showing the original, which is what it edits.
 */
export const inLanguage = (
  original: string,
  saved: Translations,
  language: string,
  field: TranslatedField = "name",
): string => {
  const text = saved[language]?.[field]?.trim();
  return text === undefined || text === "" ? original : text;
};

/** The texts of one language as the form shows them. */
export const textsIn = (draft: TranslationsDraft, language: string): TranslatedTexts =>
  draft[language] ?? EMPTY;

/** The form of what is saved, with one entry per active language. */
export const translationsDraft = (
  saved: Translations,
  languages: readonly string[],
): TranslationsDraft =>
  Object.fromEntries(
    languages.map((language) => [
      language,
      {
        name: saved[language]?.name ?? "",
        description: saved[language]?.description ?? "",
      },
    ]),
  );

/** What an edit sends: per language, the texts that changed (`null`: take it away), or `null` for the whole language. */
export const translationsPatchSchema = z.record(
  z.string().regex(/^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8})*$/),
  z
    .object({
      name: z.string().trim().max(TRANSLATED_NAME_MAX).nullable().optional(),
      description: z.string().trim().max(TRANSLATED_DESCRIPTION_MAX).nullable().optional(),
    })
    .strict()
    .nullable(),
);
export type TranslationsPatch = z.infer<typeof translationsPatchSchema>;

/**
 * Only what changed between what is saved and the form. A language whose last text was emptied goes as `null`. `undefined`:
 * nothing changed, so the body does not carry translations at all.
 */
export function translationsPatch(
  saved: Translations,
  draft: TranslationsDraft,
): TranslationsPatch | undefined {
  const patch: TranslationsPatch = {};
  for (const [language, texts] of Object.entries(draft)) {
    const before = saved[language] ?? {};
    const changed = FIELDS.filter((field) => texts[field].trim() !== (before[field] ?? ""));
    if (changed.length === 0) continue;
    const empty = FIELDS.every((field) => texts[field].trim() === "");
    patch[language] = empty
      ? null
      : Object.fromEntries(changed.map((field) => [field, texts[field].trim() || null]));
  }
  return Object.keys(patch).length === 0 ? undefined : patch;
}

/** Nothing is written in this language: people who read it get the original texts. */
export const isUntranslated = (
  texts: TranslatedTexts,
  fields: readonly TranslatedField[] = FIELDS,
): boolean => fields.every((field) => texts[field].trim() === "");
