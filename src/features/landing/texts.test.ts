import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LANDING_TYPES, landingSchema, type LandingType } from "@/lib/frontend-config/landing";
import { LANGUAGES } from "@/lib/i18n/languages";
import { missingParts, readLandingTexts, type LandingTexts } from "./texts";

const samplesOf = (language: string) =>
  JSON.parse(readFileSync(`src/features/landing/samples/${language}.json`, "utf8")) as Record<
    LandingType,
    LandingTexts
  >;
const landing = (TYPE: LandingType) => landingSchema.parse({ ENABLED: true, TYPE });

/** The keys of the words, without the words: a translation has the same ones. */
const shapeOf = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(shapeOf)
    : typeof value === "object" && value !== null
      ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shapeOf(item)]))
      : typeof value;

describe("the sample words", () => {
  it.each(LANGUAGES)("are complete and fit the design in %s", (language) => {
    const samples = samplesOf(language);
    for (const type of LANDING_TYPES) {
      const read = readLandingTexts(JSON.stringify(samples[type]));
      expect(read, `${language} ${type}`).toMatchObject({ ok: true });
      if (read.ok) expect(missingParts(landing(type), read.texts)).toEqual([]);
    }
  });

  it("say the same in every language", () => {
    const master = samplesOf("en");
    for (const language of LANGUAGES)
      expect(shapeOf(samplesOf(language)), language).toEqual(shapeOf(master));
  });

  it("claim nothing that may be false: no percentages, prices nor number of customers", () => {
    for (const language of LANGUAGES)
      expect(JSON.stringify(samplesOf(language))).not.toMatch(
        /\d\s?%|[$€£¥]\s?\d|\d{3,}\s*\+|24\/7/,
      );
  });
});

describe("a file of words", () => {
  it("says what is wrong and where, never the value", () => {
    const read = readLandingTexts('{"seo":{"title":"SECRET","description":"d"},"extra":1}');
    expect(read.ok).toBe(false);
    if (!read.ok) {
      expect(read.problems.map((problem) => problem.path)).toContain("hero");
      expect(JSON.stringify(read.problems)).not.toContain("SECRET");
    }
    expect(readLandingTexts("{")).toMatchObject({ ok: false });
  });

  it("tells the parts of the page that have no words", () => {
    const rest = { ...samplesOf("en")["self-service"], plans: undefined, preview: undefined };
    expect(missingParts(landing("self-service"), rest)).toEqual(["plans", "preview"]);
  });
});
