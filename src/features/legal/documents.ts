import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { DEFAULT_LOCALE, isSupportedLocale, type Locale } from "@/lib/i18n/locale";
import type { LegalKind } from "./links";
import { TEMPLATES } from "./templates";

/** The folder of the project where the texts live: `content/legal/<kind>.<language>.md`. */
export const LEGAL_FOLDER = join("content", "legal");
const MAX_BYTES = 200 * 1024;

export interface LegalText {
  markdown: string;
  /** The project has not written this text yet: the example template is shown, and the page says so. */
  isTemplate: boolean;
  /** The language the text is written in: it may not be the one of the page (a screen reader needs to know). */
  language: Locale;
}

async function readText(kind: LegalKind, locale: Locale): Promise<string | null> {
  try {
    const text = await readFile(join(process.cwd(), LEGAL_FOLDER, `${kind}.${locale}.md`), "utf8");
    return text.trim() === "" || text.length > MAX_BYTES ? null : text;
  } catch {
    return null;
  }
}

/**
 * The text of a legal page in the language of the person: the project's own file for that language, else its file in the
 * default language, else the example template (marked as such; it exists in English and Spanish only, because a legal text
 * is written by the project and never translated by the template). The language is one of the supported ones: it is never
 * used as part of a path unless it is.
 */
export async function loadLegalText(
  kind: LegalKind,
  locale: string,
  defaultLocale: Locale = DEFAULT_LOCALE,
): Promise<LegalText> {
  const wanted = isSupportedLocale(locale) ? locale : defaultLocale;
  for (const language of [wanted, defaultLocale]) {
    const own = await readText(kind, language);
    if (own !== null) return { markdown: own, isTemplate: false, language };
  }
  const language = wanted === "es" ? "es" : "en";
  return { markdown: TEMPLATES[kind][language], isTemplate: true, language };
}
