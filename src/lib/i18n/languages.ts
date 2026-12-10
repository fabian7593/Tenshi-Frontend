/**
 * The languages this web has texts for (BCP 47 codes) and the rule that reads any form of a language tag. Pure module:
 * the configuration schema, the server, the browser and the scripts use it. It is the same rule as the backend
 * (`tenshi/i18n/Languages.ts`), so an account keeps one language in the web and in its emails.
 *
 * To add a language: one line here, its message files and `I18N.LOCALES` (docs/en/languages.md, "Add a language").
 */

/** Every language with its name in its own language: a picker always shows that name, never a translation of it. */
export const LANGUAGE_NAMES = {
  en: "English",
  es: "Español",
  "pt-BR": "Português (Brasil)",
  "zh-CN": "简体中文",
  ja: "日本語",
} as const;

export type Language = keyof typeof LANGUAGE_NAMES;

export const LANGUAGES = Object.keys(LANGUAGE_NAMES) as [Language, ...Language[]];

/** The name a picker shows; a code without texts here (an account made elsewhere) is shown as it is. */
export function languageName(code: string): string {
  return code in LANGUAGE_NAMES ? LANGUAGE_NAMES[code as Language] : code;
}

/** A tag in one shape ("pt_BR.UTF-8" -> "pt-br"), or null when it is not a language tag. */
function normalizeTag(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 60) return null;
  const tag = (input.trim().split(/[.@;]/)[0] ?? "").replaceAll("_", "-").toLowerCase();
  return /^[a-z]{2,3}(-[a-z0-9]{1,8})*$/.test(tag) ? tag : null;
}

/** Traditional Chinese is another script: whoever reads it does not read Simplified Chinese as their own. */
export function isTraditionalChinese(input: unknown): boolean {
  const [primary, ...subtags] = normalizeTag(input)?.split("-") ?? [];
  if (primary !== "zh" || subtags.includes("hans")) return false;
  return ["hant", "tw", "hk", "mo"].some((subtag) => subtags.includes(subtag));
}

/**
 * Any form of a tag as the code this web has texts for, or null: "pt", "pt-br" and "pt-PT" are "pt-BR"; "zh", "zh-Hans"
 * and "zh-SG" are "zh-CN"; "ja-JP" is "ja"; "es-419" is "es". Traditional Chinese is null: a script is never guessed.
 */
export function resolveLanguage(input: unknown): Language | null {
  const tag = normalizeTag(input);
  if (tag === null) return null;
  const exact = LANGUAGES.find((language) => language.toLowerCase() === tag);
  if (exact !== undefined) return exact;
  if (isTraditionalChinese(tag)) return null;
  const primary = tag.split("-")[0];
  return LANGUAGES.find((language) => language.split("-")[0] === primary) ?? null;
}
