import { existsSync, readFileSync } from "node:fs";
import { test } from "@playwright/test";
import { loadFrontendConfig } from "../src/lib/frontend-config/load";

/**
 * What this project chose and the browser tests need to know (`tenshi-frontend-config.json`, `content/landing`, the texts of
 * the screens). A project with fewer languages, another main language, a landing or other words runs the same tests: they
 * read it here instead of assuming it. The configuration is read as the build reads it, with the `TENSHI_FRONTEND__*` variables.
 */
const loaded = loadFrontendConfig(process.cwd());
if (!loaded.ok)
  throw new Error(
    `tenshi-frontend-config.json: ${loaded.issues.map(({ path, problem }) => `${path} ${problem}`).join("; ")}`,
  );
const { I18N, LANDING } = loaded.config;

const TEMPLATE_LANGUAGES = ["en", "es", "pt-BR", "zh-CN", "ja"] as const;
export type LanguageCode = (typeof TEMPLATE_LANGUAGES)[number];

const chosen: readonly string[] = I18N.LOCALES;
const speaks = (code: LanguageCode): boolean => chosen.includes(code);

/** The languages of the template that this project speaks, in the order of its menus (`I18N.LOCALES`). */
export const LANGUAGES: readonly LanguageCode[] = TEMPLATE_LANGUAGES.filter(speaks).sort(
  (a, b) => chosen.indexOf(a) - chosen.indexOf(b),
);

/** The language of who asks for one that this project does not have. */
export const MAIN_LANGUAGE: string = I18N.DEFAULT_LOCALE;

/** The test needs these languages: where the project does not have one, it is skipped and says why. */
export function needsLanguages(...codes: LanguageCode[]): void {
  const missing = codes.filter((code) => !speaks(code));
  test.skip(missing.length > 0, `this project does not speak ${missing.join(", ")}`);
}

/** The kind of the landing of this build, or `null` when it has none. */
export const LANDING_TYPE: string | null = LANDING.ENABLED ? LANDING.TYPE : null;

/** The landing says the words of the project. With the sample ones no search engine lists it. */
export const hasOwnLanding = (code: LanguageCode): boolean =>
  existsSync(`content/landing/${code}.json`);

/**
 * A sentence of the screens, in English or in `language`, as this project wrote it: `phrase("legal", "legal.news.label")`. For
 * the sentences that a project is likely to say in its own way. The texts that are of no feature are in `common`.
 */
export function phrase(feature: string, key: string, language = "en"): string {
  const folder = feature === "common" ? "src" : `src/features/${feature}`;
  const file = `${folder}/messages/${language}.json`;
  const found = key
    .split(".")
    .reduce<unknown>(
      (texts, part) => (texts as Record<string, unknown> | undefined)?.[part],
      JSON.parse(readFileSync(file, "utf8")),
    );
  if (typeof found !== "string") throw new Error(`${file} has no text "${key}"`);
  return found;
}
