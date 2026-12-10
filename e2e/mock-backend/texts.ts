import type { Call, Reply } from "./platform";

/**
 * The texts of a row in other languages, as backend 2.1r.2 keeps them (plans, credit packs and priced actions): the row
 * holds the original and `translations` one version per language. Who reads an active language that has a version gets
 * it, everybody else the original, and the console gets both apart. An edit changes only what it sends. Test-only.
 */

export type Texts = { name?: string; description?: string };
export type Translations = Record<string, Texts>;
type Field = keyof Texts;

const MAX: Record<Field, number> = { name: 150, description: 500 };

/** The active language of a request: its `Accept-Language` (`es-CR` reads Spanish), else the default one. */
export function languageOf(call: Pick<Call, "headers">, languages: readonly string[]): string {
  const asked = (call.headers?.["accept-language"] ?? "").split(/[,;]/)[0]?.trim() ?? "";
  return (
    languages.find((item) => item === asked) ??
    languages.find((item) => item === asked.split("-")[0]) ??
    languages[0] ??
    "en"
  );
}

/** The row with its texts in a language; a text without a version stays the original. */
export function textsIn<T extends { name: string; description?: string | null }>(
  row: T & { translations: Translations },
  language: string,
): T {
  const version = row.translations[language];
  return {
    ...row,
    ...(version?.name === undefined ? {} : { name: version.name }),
    ...(version?.description === undefined ? {} : { description: version.description }),
  };
}

/** The names the backend gives to the roles it ships; a role somebody made (or renamed) reads as it was written. */
const ROLE_NAMES: Record<string, Record<string, string>> = {
  es: { Administrator: "Administrador", Owner: "Dueño de la empresa", Client: "Cliente" },
  "pt-BR": {
    "Super admin": "Superadministrador",
    Administrator: "Administrador",
    Owner: "Proprietário da empresa",
    Client: "Cliente",
  },
  "zh-CN": {
    "Super admin": "超级管理员",
    Administrator: "管理员",
    Owner: "公司所有者",
    Client: "客户",
  },
  ja: {
    "Super admin": "スーパー管理者",
    Administrator: "管理者",
    Owner: "会社のオーナー",
    Client: "クライアント",
  },
};
export const roleNameIn = (name: string, language: string): string =>
  ROLE_NAMES[language]?.[name] ?? name;

/** The `translations` of a save put over the ones there are, or the `400` of the first wrong text. */
export function mergeTranslations(
  current: Translations,
  sent: unknown,
  fields: readonly Field[],
  languages: readonly string[],
): { translations: Translations } | { refused: Reply } {
  if (sent === undefined) return { translations: current };
  if (sent === null) return { translations: {} };
  const wrong = (field: string, code: string) => ({
    refused: {
      status: 400,
      body: {
        status: { id: 400, message: "Bad Request", http_code: 400 },
        data: { field, errors: [{ field, code }] },
        info: "INTERNAL-ONLY translations rule",
      },
    },
  });
  if (typeof sent !== "object" || Array.isArray(sent)) return wrong("translations", "invalid");
  const next = new Map(Object.entries(current));
  for (const [language, texts] of Object.entries(sent as Record<string, unknown>)) {
    if (!languages.includes(language)) return wrong(`translations.${language}`, "invalid");
    if (texts === null) {
      next.delete(language);
      continue;
    }
    if (typeof texts !== "object") return wrong(`translations.${language}`, "invalid");
    const version = new Map(Object.entries(next.get(language) ?? {}));
    for (const [key, value] of Object.entries(texts as Record<string, unknown>)) {
      const field = fields.find((item) => item === key);
      const path = `translations.${language}.${key}`;
      if (field === undefined || (value !== null && typeof value !== "string"))
        return wrong(path, "invalid");
      if (value === null || value.trim() === "") version.delete(field);
      else if (value.length > MAX[field]) return wrong(path, "too_long");
      else version.set(field, value.trim());
    }
    if (version.size === 0) next.delete(language);
    else next.set(language, Object.fromEntries(version));
  }
  return { translations: Object.fromEntries(next) };
}
