import { DEFAULT_LOCALE, LOCALES, type Locale } from "./locale";

/**
 * The address of the landing in one language: `/es`, `/pt-BR` (specs/150-landing.md, section 4.1). Everywhere else the
 * address never carries the language. Pure module.
 */

/** The language the address of this request asks for. Only the proxy may set it: a copy that came with a request is dropped. */
export const ADDRESS_LANGUAGE_HEADER = "x-tenshi-address-language";

/** `/es` as the language it names, or `null` when this project has no such language (or it is any other address). */
export function languageOfAddress(pathname: string): Locale | null {
  const name = /^\/([A-Za-z]{2}(?:-[A-Za-z]{2})?)\/?$/.exec(pathname)?.[1]?.toLowerCase();
  if (name === undefined) return null;
  return LOCALES.find((locale) => locale.toLowerCase() === name) ?? null;
}

/** The address that always shows this language: where the language menu and the links of the footer go. */
export const languageAddress = (locale: string): string => `/${locale}`;

/** The one address a search engine keeps for this language: `/` for the default one. */
export const canonicalAddress = (locale: string): string =>
  locale === DEFAULT_LOCALE ? "/" : languageAddress(locale);
