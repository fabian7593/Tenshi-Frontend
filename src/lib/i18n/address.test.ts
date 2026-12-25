import { describe, expect, it } from "vitest";
import { canonicalAddress, languageAddress, languageOfAddress } from "./address";
import { DEFAULT_LOCALE, LOCALES } from "./locale";

describe("the address of a language", () => {
  it("is read only from an address that is exactly a language of the project", () => {
    for (const locale of LOCALES) {
      expect(languageOfAddress(`/${locale}`)).toBe(locale);
      expect(languageOfAddress(`/${locale.toLowerCase()}`)).toBe(locale);
    }
    for (const path of ["/", "/fr", "/es/app", "/sign-in", "//es"])
      expect(languageOfAddress(path)).toBeNull();
  });

  it("has one canonical per language, and the default one is the root", () => {
    expect(canonicalAddress(DEFAULT_LOCALE)).toBe("/");
    const other = LOCALES.find((locale) => locale !== DEFAULT_LOCALE);
    if (other !== undefined) expect(canonicalAddress(other)).toBe(languageAddress(other));
  });
});
