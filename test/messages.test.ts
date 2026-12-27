import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { projectLanguages } from "../scripts/lib/languages";
import { checkMessages, flatten, placeholders, tagNames } from "../scripts/lib/messages";
import { loadFrontendConfig } from "../src/lib/frontend-config/load";
import globalErrorTexts from "../src/app/global-error-texts.json";
import { LANGUAGES as KNOWN } from "../src/lib/i18n/languages";
import { featureMessageLoaders } from "../src/messages/features";
import { messagesOf } from "./render";

/** The languages of this project: the other ones Tenshi knows are off, and their texts may be behind. */
const LANGUAGES = projectLanguages();
const english = flatten(messagesOf("en"));

/** The texts that are a name written the same in every language, so they stay the English one, and why. */
const SAME_IN_EVERY_LANGUAGE: Record<string, string> = {
  "app.name": "the name of the product",
  "credits.platform.rates.providers.gemini": "the name of an AI provider (Google Gemini)",
};

describe("the texts of every language", () => {
  it("are the ones of the project: in Tenshi, every language it knows", () => {
    expect(LANGUAGES.length).toBeGreaterThan(0);
    const project = loadFrontendConfig(process.cwd());
    if (project.ok && project.config.BRAND.NAME === "Tenshi")
      expect([...LANGUAGES].sort()).toEqual([...KNOWN].sort());
  });

  it("have the same keys, the same values and no empty text", () => {
    expect(checkMessages(process.cwd(), LANGUAGES)).toEqual([]);
  });

  it("are loaded by the app for the same features in every language", () => {
    for (const language of LANGUAGES)
      expect(featureMessageLoaders[language]).toHaveLength(featureMessageLoaders.en.length);
  });

  it.each(LANGUAGES)("can be written in %s with one and with several", (language) => {
    const messages = messagesOf(language);
    const errors: string[] = [];
    const t = createTranslator({
      locale: language,
      messages,
      timeZone: "UTC",
      onError: (error) => errors.push(error.message),
    });
    for (const [key, text] of flatten(messages)) {
      for (const count of [0, 1, 2, 21]) {
        const values: Record<string, unknown> = {};
        for (const name of placeholders(text)) values[name] = count;
        for (const tag of tagNames(text)) values[tag] = (chunks: unknown) => chunks;
        (t.rich as (key: string, values: Record<string, unknown>) => unknown)(key, values);
      }
    }
    expect(errors).toEqual([]);
  });

  it("are translated: no sentence is still the English one (only the names written the same everywhere)", () => {
    for (const language of LANGUAGES.filter((code) => code !== "en")) {
      const same = [...flatten(messagesOf(language))].filter(
        ([key, text]) => text === english.get(key) && /[a-z]{3,} [a-z]{3,}/i.test(text),
      );
      expect(same.map(([key]) => key).filter((key) => !(key in SAME_IN_EVERY_LANGUAGE))).toEqual(
        [],
      );
    }
  });

  it("use the punctuation of the language", () => {
    for (const language of ["zh-CN", "ja"] as const) {
      const wrong = [...flatten(messagesOf(language))].filter(([, text]) =>
        // A Latin comma, full stop, question mark or colon right after a Chinese or Japanese letter
        /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}][,.?!;:](?![\w/])/u.test(text),
      );
      expect(wrong.map(([key]) => key)).toEqual([]);
    }
  });

  it("are the ones the last-resort error page carries", () => {
    for (const language of LANGUAGES) {
      const texts = flatten(messagesOf(language));
      expect(globalErrorTexts[language]).toEqual({
        title: texts.get("errors.loadFailedTitle"),
        body: texts.get("errors.loadFailedBody"),
        tryAgain: texts.get("common.tryAgain"),
      });
    }
  });
});
