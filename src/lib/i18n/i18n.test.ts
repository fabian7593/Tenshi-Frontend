import { describe, expect, it } from "vitest";
import { formatBytes, joinSentences } from "./format";
import { LANGUAGES, isTraditionalChinese, languageName, resolveLanguage } from "./languages";
import {
  DEFAULT_LOCALE,
  LOCALES,
  chooseLocale,
  isSupportedLocale,
  parseAcceptLanguage,
  resolveLocale,
} from "./locale";
import { loadMessages, mergeMessages } from "./messages";

describe("languages", () => {
  it.each([
    ["en", "en"],
    ["en-GB", "en"],
    ["es", "es"],
    ["es-419", "es"],
    ["es_CR.UTF-8", "es"],
    ["pt", "pt-BR"],
    ["pt-br", "pt-BR"],
    ["pt-BR", "pt-BR"],
    ["pt-PT", "pt-BR"],
    ["zh", "zh-CN"],
    ["zh-Hans", "zh-CN"],
    ["zh-Hans-HK", "zh-CN"],
    ["zh-SG", "zh-CN"],
    ["zh_CN", "zh-CN"],
    ["ja", "ja"],
    ["ja-JP", "ja"],
    [" JA ", "ja"],
  ])("reads %s as %s", (tag, language) => {
    expect(resolveLanguage(tag)).toBe(language);
    expect(resolveLocale(tag)).toBe(language);
  });

  it.each([
    "zh-TW",
    "zh-Hant",
    "zh-Hant-CN",
    "zh-HK",
    "zh-MO",
    "fr",
    "pts",
    "",
    "  ",
    "*",
    "../en",
    "e",
    null,
    undefined,
    7,
    "en".padEnd(80, "-x"),
  ])("has no language for %s", (tag) => {
    expect(resolveLanguage(tag)).toBeNull();
  });

  it("knows Traditional Chinese by its script and by its places", () => {
    expect(isTraditionalChinese("zh-Hant")).toBe(true);
    expect(isTraditionalChinese("zh-TW")).toBe(true);
    expect(isTraditionalChinese("zh-Hans-TW")).toBe(false);
    expect(isTraditionalChinese("zh")).toBe(false);
    expect(isTraditionalChinese("en-HK")).toBe(false);
    expect(isTraditionalChinese(null)).toBe(false);
  });

  it("names each language in its own language, and an unknown code as it is", () => {
    expect(LANGUAGES.map(languageName)).toEqual([
      "English",
      "Español",
      "Português (Brasil)",
      "简体中文",
      "日本語",
    ]);
    expect(languageName("fr")).toBe("fr");
  });
});

describe("locale", () => {
  it("knows the supported locales", () => {
    expect(LOCALES).toEqual(["en", "es", "pt-BR", "zh-CN", "ja"]);
    expect(isSupportedLocale("es")).toBe(true);
    expect(isSupportedLocale("pt")).toBe(false);
    expect(isSupportedLocale("fr")).toBe(false);
    expect(isSupportedLocale(null)).toBe(false);
    expect(isSupportedLocale(undefined)).toBe(false);
    expect(DEFAULT_LOCALE).toBe("en");
  });

  it("parses Accept-Language by quality, keeping supported languages once", () => {
    expect(parseAcceptLanguage("fr-FR,es-CR;q=0.9,en;q=0.8")).toEqual(["es", "en"]);
    expect(parseAcceptLanguage("en;q=0.4, es;q=0.9, es-MX;q=0.5")).toEqual(["es", "en"]);
    expect(parseAcceptLanguage("pt-PT,pt;q=0.9,en;q=0.8")).toEqual(["pt-BR", "en"]);
    expect(parseAcceptLanguage("es;q=0")).toEqual([]);
    expect(parseAcceptLanguage("es;q=1.2.3")).toEqual([]);
    expect(parseAcceptLanguage("es;q=abc")).toEqual(["es"]);
    expect(parseAcceptLanguage("de")).toEqual([]);
    expect(parseAcceptLanguage("")).toEqual([]);
    expect(parseAcceptLanguage(null)).toEqual([]);
    expect(parseAcceptLanguage(undefined)).toEqual([]);
    expect(parseAcceptLanguage(";q=1")).toEqual([]);
  });

  it("does not read the bare zh of a Traditional Chinese browser as Simplified Chinese", () => {
    expect(parseAcceptLanguage("zh-TW,zh;q=0.9,en-US;q=0.8,en;q=0.7")).toEqual(["en"]);
    expect(parseAcceptLanguage("zh-HK,zh;q=0.9")).toEqual([]);
    expect(parseAcceptLanguage("zh-CN,zh;q=0.9,en;q=0.8")).toEqual(["zh-CN", "en"]);
    // Both scripts on purpose: the Simplified one counts
    expect(parseAcceptLanguage("zh-TW,zh-CN;q=0.9")).toEqual(["zh-CN"]);
  });

  it("chooses: preference, then cookie, then Accept-Language, then the default", () => {
    expect(chooseLocale({ preference: "es", cookie: "en", acceptLanguage: "en" })).toBe("es");
    expect(chooseLocale({ preference: "ja-JP", cookie: "en" })).toBe("ja");
    expect(chooseLocale({ preference: "xx", cookie: "es", acceptLanguage: "en" })).toBe("es");
    expect(chooseLocale({ cookie: "xx", acceptLanguage: "es-AR,en;q=0.5" })).toBe("es");
    expect(chooseLocale({ acceptLanguage: "zh-TW,zh;q=0.9" })).toBe("en");
    expect(chooseLocale({ acceptLanguage: "de" })).toBe("en");
    expect(chooseLocale({})).toBe("en");
    expect(chooseLocale({ preference: null, cookie: null, acceptLanguage: null })).toBe("en");
  });
});

describe("format", () => {
  it("writes the size of a file with the numbers of the language", () => {
    expect(formatBytes(512, "en")).toBe("512 B");
    expect(formatBytes(2048, "ja")).toBe("2 KB");
    expect(formatBytes(1_258_291, "en")).toBe("1.2 MB");
    expect(formatBytes(1_258_291, "pt-BR")).toBe("1,2 MB");
    expect(formatBytes(1024 ** 3, "es")).toBe("1 GB");
    expect(formatBytes(2.5 * 1024 ** 3, "es")).toBe("2,5 GB");
  });

  it("joins sentences with a space, except in Chinese and Japanese", () => {
    expect(joinSentences(["One.", "Two."], "en")).toBe("One. Two.");
    expect(joinSentences(["Um.", "Dois."], "pt-BR")).toBe("Um. Dois.");
    expect(joinSentences(["一。", "二。"], "zh-CN")).toBe("一。二。");
    expect(joinSentences(["一。", "二。"], "ja")).toBe("一。二。");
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

  it.each([
    ["en", "Sign in"],
    ["es", "Entrar"],
    ["pt-BR", "Entrar"],
    ["zh-CN", "登录"],
    ["ja", "ログイン"],
  ] as const)("loads the shared messages of %s", async (locale, signIn) => {
    const messages = await loadMessages(locale);
    // The name is the one of the project
    expect((messages.app as { name: string }).name).not.toBe("");
    expect((messages.common as { signIn: string }).signIn).toBe(signIn);
  });

  it("adds the messages of the features it is given", async () => {
    const messages = await loadMessages("en", [
      () => Promise.resolve({ users: { title: "Users" } }),
    ]);
    expect((messages.users as { title: string }).title).toBe("Users");
  });
});
