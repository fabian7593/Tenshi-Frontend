import { describe, expect, it } from "vitest";
import {
  inLanguage,
  isUntranslated,
  textsIn,
  translationsDraft,
  translationsPatch,
  translationsPatchSchema,
} from "./translations";

const LANGUAGES = ["en", "es", "ja"];
const SAVED = { es: { name: "Equipo", description: "Para empresas" }, ja: { name: "チーム" } };

describe("translationsDraft", () => {
  it("has one entry per active language, with empty texts where nothing is written", () => {
    expect(translationsDraft(SAVED, LANGUAGES)).toEqual({
      en: { name: "", description: "" },
      es: { name: "Equipo", description: "Para empresas" },
      ja: { name: "チーム", description: "" },
    });
    expect(textsIn({}, "es")).toEqual({ name: "", description: "" });
  });
});

describe("translationsPatch", () => {
  const draft = translationsDraft(SAVED, LANGUAGES);

  it("is nothing when nothing changed, also with blanks around a text", () => {
    expect(translationsPatch(SAVED, draft)).toBeUndefined();
    expect(
      translationsPatch(SAVED, { ...draft, ja: { name: " チーム ", description: " " } }),
    ).toBeUndefined();
  });

  it("sends only the texts that changed, in the languages that changed", () => {
    expect(
      translationsPatch(SAVED, {
        ...draft,
        es: { name: "Equipos", description: "Para empresas" },
        en: { name: "Team", description: "" },
      }),
    ).toEqual({ es: { name: "Equipos" }, en: { name: "Team" } });
  });

  it("takes one text away with null, and a whole language when its last text goes", () => {
    expect(
      translationsPatch(SAVED, {
        ...draft,
        es: { name: "Equipo", description: "" },
        ja: { name: "", description: "" },
      }),
    ).toEqual({ es: { description: null }, ja: null });
  });

  it("never names a language the form did not show (one that is off now)", () => {
    const patch = translationsPatch(
      { ...SAVED, "pt-BR": { name: "Equipe" } },
      { ...draft, es: { name: "", description: "" } },
    );
    expect(patch).toEqual({ es: null });
  });
});

describe("translationsPatchSchema", () => {
  it("reads a patch, and refuses another field, another type or a text that is too long", () => {
    expect(
      translationsPatchSchema.safeParse({ "pt-BR": { name: "Equipe" }, ja: null }).success,
    ).toBe(true);
    expect(translationsPatchSchema.safeParse({ es: { price: "1" } }).success).toBe(false);
    expect(translationsPatchSchema.safeParse({ "not a tag": null }).success).toBe(false);
    expect(translationsPatchSchema.safeParse({ es: { name: "a".repeat(151) } }).success).toBe(
      false,
    );
  });
});

describe("isUntranslated", () => {
  it("looks only at the texts the row has", () => {
    expect(isUntranslated({ name: " ", description: "x" }, ["name"])).toBe(true);
    expect(isUntranslated({ name: "", description: "x" })).toBe(false);
  });
});

describe("inLanguage", () => {
  it("is the text of the language of who reads, and the original when it is not translated", () => {
    const saved = { es: { name: "Gratis", description: " " }, ja: { name: "無料" } };
    expect(inLanguage("Free", saved, "es")).toBe("Gratis");
    expect(inLanguage("Free", saved, "ja")).toBe("無料");
    expect(inLanguage("Free", saved, "pt-BR")).toBe("Free");
    expect(inLanguage("Try it", saved, "es", "description")).toBe("Try it");
  });
});
