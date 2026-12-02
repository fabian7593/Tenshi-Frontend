import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, isSupportedLocale, parseAcceptLanguage, resolveLocale } from "./locale";
import { featureLoaders, loadMessages, mergeMessages } from "./messages";

describe("locale", () => {
  it("knows the supported locales", () => {
    expect(isSupportedLocale("es")).toBe(true);
    expect(isSupportedLocale("fr")).toBe(false);
    expect(isSupportedLocale(null)).toBe(false);
    expect(isSupportedLocale(undefined)).toBe(false);
    expect(DEFAULT_LOCALE).toBe("en");
  });

  it("parses Accept-Language by quality, keeping supported languages once", () => {
    expect(parseAcceptLanguage("fr-FR,es-CR;q=0.9,en;q=0.8")).toEqual(["es", "en"]);
    expect(parseAcceptLanguage("en;q=0.4, es;q=0.9, es-MX;q=0.5")).toEqual(["es", "en"]);
    expect(parseAcceptLanguage("es;q=0")).toEqual([]);
    expect(parseAcceptLanguage("es;q=1.2.3")).toEqual([]);
    expect(parseAcceptLanguage("es;q=abc")).toEqual(["es"]);
    expect(parseAcceptLanguage("de")).toEqual([]);
    expect(parseAcceptLanguage("")).toEqual([]);
    expect(parseAcceptLanguage(null)).toEqual([]);
    expect(parseAcceptLanguage(undefined)).toEqual([]);
    expect(parseAcceptLanguage(";q=1")).toEqual([]);
  });

  it("resolves: preference, then cookie, then Accept-Language, then English", () => {
    expect(resolveLocale({ preference: "es", cookie: "en", acceptLanguage: "en" })).toBe("es");
    expect(resolveLocale({ preference: "xx", cookie: "es", acceptLanguage: "en" })).toBe("es");
    expect(resolveLocale({ cookie: "xx", acceptLanguage: "es-AR,en;q=0.5" })).toBe("es");
    expect(resolveLocale({ acceptLanguage: "de" })).toBe("en");
    expect(resolveLocale({})).toBe("en");
    expect(resolveLocale({ preference: null, cookie: null, acceptLanguage: null })).toBe("en");
  });
});

describe("messages", () => {
  it("merges trees and refuses a key defined twice", () => {
    expect(mergeMessages([{ a: { x: "1" } }, { a: { y: "2" }, b: "3" }])).toEqual({
      a: { x: "1", y: "2" },
      b: "3",
    });
    expect(() => mergeMessages([{ a: { x: "1" } }, { a: { x: "2" } }])).toThrow(
      'Message key "a.x" is defined twice',
    );
    expect(() => mergeMessages([{ a: "1" }, { a: { x: "2" } }])).toThrow('"a" is defined twice');
  });

  it("loads the base messages of every locale and the ones of features", async () => {
    const en = await loadMessages("en");
    const es = await loadMessages("es");
    expect((en.app as { name: string }).name).toBe("Tenshi Frontend");
    expect((es.common as { signIn: string }).signIn).toBe("Entrar");
    featureLoaders.en = [() => Promise.resolve({ users: { title: "Users" } })];
    try {
      expect(((await loadMessages("en")).users as { title: string }).title).toBe("Users");
    } finally {
      featureLoaders.en = [];
    }
  });
});
