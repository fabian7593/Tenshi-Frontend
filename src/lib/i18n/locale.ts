import { publicConfig } from "../../../tenshi-web.config";
import { isTraditionalChinese, resolveLanguage } from "./languages";

export type Locale = (typeof publicConfig.locales)[number];

/** The languages this project turns on (`I18N.LOCALES`). */
export const LOCALES: readonly Locale[] = publicConfig.locales;
export const DEFAULT_LOCALE: Locale = publicConfig.defaultLocale;

export function isSupportedLocale(value: string | null | undefined): value is Locale {
  return value !== null && value !== undefined && (LOCALES as readonly string[]).includes(value);
}

/**
 * Any form of a language tag ("pt", "zh-Hans", "ja-JP", "es-419") as the locale this project turns on, or null when it
 * has none for it. The rule of the tags is in `languages.ts`.
 */
export function resolveLocale(tag: string | null | undefined): Locale | null {
  const language = resolveLanguage(tag);
  return isSupportedLocale(language) ? language : null;
}

/** Picks the supported locales out of an `Accept-Language` header, best first. */
export function parseAcceptLanguage(header: string | null | undefined): Locale[] {
  if (header === null || header === undefined || header.trim() === "") return [];
  const asked = header
    .slice(0, 1000)
    .split(",")
    .map((part, index) => {
      const [tag = "", ...params] = part.trim().split(";");
      const quality = params
        .map((param) => /^\s*q=([0-9.]+)\s*$/.exec(param)?.[1])
        .find((q) => q !== undefined);
      const weight = quality === undefined ? 1 : Number(quality);
      return { tag: tag.trim(), weight: Number.isFinite(weight) ? weight : 0, index };
    })
    .filter((item) => item.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.index - b.index);
  // A browser in Traditional Chinese adds a bare "zh" after "zh-TW": it means the same script, not Simplified Chinese
  const traditional = asked.some((item) => isTraditionalChinese(item.tag));
  const found = asked
    .filter((item) => !(traditional && item.tag.toLowerCase() === "zh"))
    .map((item) => resolveLocale(item.tag))
    .filter((locale) => locale !== null);
  return [...new Set(found)];
}

export interface LocaleSources {
  /** Saved preference of the signed-in user. */
  preference?: string | null;
  /** The language of the address, only on the landing (`address.ts`). */
  address?: string | null;
  /** Value of the locale cookie. */
  cookie?: string | null;
  acceptLanguage?: string | null;
}

/** The locale of a request: preference of the person, the address, the cookie, the browser, the default. */
export function chooseLocale(sources: LocaleSources): Locale {
  return (
    resolveLocale(sources.preference) ??
    resolveLocale(sources.address) ??
    resolveLocale(sources.cookie) ??
    parseAcceptLanguage(sources.acceptLanguage)[0] ??
    DEFAULT_LOCALE
  );
}
