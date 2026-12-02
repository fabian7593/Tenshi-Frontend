import { publicConfig } from "../../../tenshi-web.config";

export type Locale = (typeof publicConfig.locales)[number];

export const LOCALES: readonly Locale[] = publicConfig.locales;
export const DEFAULT_LOCALE: Locale = publicConfig.defaultLocale;

export function isSupportedLocale(value: string | null | undefined): value is Locale {
  return value !== null && value !== undefined && (LOCALES as readonly string[]).includes(value);
}

/** Picks the supported locales out of an `Accept-Language` header, best first. */
export function parseAcceptLanguage(header: string | null | undefined): Locale[] {
  if (header === null || header === undefined || header.trim() === "") return [];
  const ranked = header
    .split(",")
    .map((part, index) => {
      const [tag = "", ...params] = part.trim().split(";");
      const quality = params
        .map((param) => /^\s*q=([0-9.]+)\s*$/.exec(param)?.[1])
        .find((q) => q !== undefined);
      const weight = quality === undefined ? 1 : Number(quality);
      return {
        language: tag.trim().toLowerCase().split("-")[0] ?? "",
        weight: Number.isFinite(weight) ? weight : 0,
        index,
      };
    })
    .filter((item) => item.weight > 0 && isSupportedLocale(item.language))
    .sort((a, b) => b.weight - a.weight || a.index - b.index);
  const result: Locale[] = [];
  for (const item of ranked) {
    if (isSupportedLocale(item.language) && !result.includes(item.language))
      result.push(item.language);
  }
  return result;
}

export interface LocaleSources {
  /** Saved preference of the signed-in user. */
  preference?: string | null;
  /** Value of the locale cookie. */
  cookie?: string | null;
  acceptLanguage?: string | null;
}

/** Preference of the user, then the cookie, then Accept-Language, and if none, English. */
export function resolveLocale(sources: LocaleSources): Locale {
  if (isSupportedLocale(sources.preference)) return sources.preference;
  if (isSupportedLocale(sources.cookie)) return sources.cookie;
  return parseAcceptLanguage(sources.acceptLanguage)[0] ?? DEFAULT_LOCALE;
}
