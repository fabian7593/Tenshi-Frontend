import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cache } from "react";
import { getConfig } from "@/lib/config/server";
import type { LandingType } from "@/lib/frontend-config/landing";
import type { Language } from "@/lib/i18n/languages";
import { DEFAULT_LOCALE, LOCALES, isSupportedLocale, type Locale } from "@/lib/i18n/locale";
import { getLogger } from "@/lib/log";
import { frontendConfig, publicConfig } from "../../../tenshi-web.config";
import { withName } from "./name";
import { LANDING_FOLDER, landingTextsSchema, readLandingTexts, type LandingTexts } from "./texts";

const MAX_BYTES = 100 * 1024;

type Samples = Record<LandingType, LandingTexts>;
/** Sample words of the four kinds: what a new project shows until it writes its own. Each language loads only its file. */
const samples: Record<Language, () => Promise<Samples>> = {
  en: async () => (await import("./samples/en.json")).default as unknown as Samples,
  es: async () => (await import("./samples/es.json")).default as unknown as Samples,
  "pt-BR": async () => (await import("./samples/pt-BR.json")).default as unknown as Samples,
  "zh-CN": async () => (await import("./samples/zh-CN.json")).default as unknown as Samples,
  ja: async () => (await import("./samples/ja.json")).default as unknown as Samples,
};

export interface LandingWords {
  texts: LandingTexts;
  /** The language they are written in: it may not be the one of the page. */
  language: Locale;
  /** The project has not written its own yet: search engines do not list the page. */
  isSample: boolean;
  /** The languages the page can be read in: the ones an address is announced for. */
  languages: readonly Locale[];
}

/** The project's own words in one language; null when there is no file or it is not valid (the log says what is wrong). */
async function readOwn(locale: Locale): Promise<LandingTexts | null> {
  let text: string;
  try {
    // The language is one of the project's: it is the only part of the name that changes
    text = await readFile(join(process.cwd(), LANDING_FOLDER, `${locale}.json`), "utf8");
  } catch {
    return null;
  }
  const read =
    text.length > MAX_BYTES
      ? { ok: false as const, problems: [{ path: "(file)", problem: "is over 100 KB" }] }
      : readLandingTexts(text);
  if (read.ok) return read.texts;
  getLogger().warn("landing words not valid", { file: `${locale}.json`, problems: read.problems });
  return null;
}

type Own = ReadonlyMap<Locale, LandingTexts>;
async function readAll(): Promise<Own> {
  const all = await Promise.all(LOCALES.map(async (locale) => [locale, await readOwn(locale)]));
  return new Map(all.filter((entry): entry is [Locale, LandingTexts] => entry[1] !== null));
}
let kept: Promise<Own> | null = null;
/** Read once while the server runs; in development on every request, so a change is seen at once. */
const ownWords = (): Promise<Own> => (getConfig().production ? (kept ??= readAll()) : readAll());

/** The words of the landing in the language of the visitor, else in the default one, else the samples of its kind. */
export const loadLandingWords = cache(async (locale: string): Promise<LandingWords> => {
  const wanted = isSupportedLocale(locale) ? locale : DEFAULT_LOCALE;
  const own = await ownWords();
  const sampleOf = async (language: Locale) =>
    (await samples[language]())[frontendConfig.LANDING.TYPE];
  const name = publicConfig.appName;
  for (const language of [wanted, DEFAULT_LOCALE]) {
    const texts = own.get(language);
    if (texts !== undefined)
      return {
        texts: withName(texts, name),
        language,
        // The file `tf landing` writes to start from is still the sample until somebody changes it
        isSample:
          JSON.stringify(texts) ===
          JSON.stringify(landingTextsSchema.parse(await sampleOf(language))),
        languages: LOCALES.filter((one) => own.has(one)),
      };
  }
  return {
    texts: withName(await sampleOf(wanted), name),
    language: wanted,
    isSample: true,
    languages: LOCALES,
  };
});
