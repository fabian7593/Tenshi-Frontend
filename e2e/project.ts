import { existsSync, readFileSync } from "node:fs";
import { test } from "@playwright/test";

/**
 * What this project chose and the browser tests need to know (`tenshi-frontend-config.json`, `content/landing`). A project
 * with fewer languages or with the words of its own landing runs the same tests: they read it here instead of assuming it.
 */
const config = JSON.parse(readFileSync("tenshi-frontend-config.json", "utf8")) as {
  I18N?: { LOCALES?: string[] };
};

const TEMPLATE_LANGUAGES = ["en", "es", "pt-BR", "zh-CN", "ja"] as const;
export type LanguageCode = (typeof TEMPLATE_LANGUAGES)[number];

const chosen: readonly string[] = config.I18N?.LOCALES ?? TEMPLATE_LANGUAGES;
const speaks = (code: LanguageCode): boolean => chosen.includes(code);

/** The languages of the template that this project speaks. */
export const LANGUAGES: readonly LanguageCode[] = TEMPLATE_LANGUAGES.filter(speaks);

/** The test needs these languages: where the project does not have one, it is skipped and says why. */
export function needsLanguages(...codes: LanguageCode[]): void {
  const missing = codes.filter((code) => !speaks(code));
  test.skip(missing.length > 0, `this project does not speak ${missing.join(", ")}`);
}

/** The landing says the words of the project. With the sample ones no search engine lists it. */
export const hasOwnLanding = (code: LanguageCode): boolean =>
  existsSync(`content/landing/${code}.json`);
