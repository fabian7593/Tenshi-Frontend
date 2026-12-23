import { z } from "zod";
import { LANGUAGES } from "../i18n/languages";
import type { FrontendConfig } from "./schema";

const taglineText = z.string().trim().min(1).max(160);

export const taglineSchema = z
  .union([taglineText, z.partialRecord(z.enum(LANGUAGES), taglineText)])
  .optional()
  .describe(
    "One sentence under the name in the sign-in page: a text, or one per language ({ en, es }). Without it a project with its own name shows none",
  );

/** The sentence of the sign-in page (`BRAND.TAGLINE`) in a language, else in the default one, else null. */
export function taglineOf(config: FrontendConfig, locale: string): string | null {
  const tagline = config.BRAND.TAGLINE;
  if (tagline === undefined || typeof tagline === "string") return tagline ?? null;
  const texts: Partial<Record<string, string>> = tagline;
  return texts[locale] ?? texts[config.I18N.DEFAULT_LOCALE] ?? null;
}
