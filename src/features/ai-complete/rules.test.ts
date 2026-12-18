import { describe, expect, it } from "vitest";
import {
  pendingFields,
  readValues,
  suggestedIn,
  suggestionsOf,
  without,
  type AiField,
  type AiForm,
} from "./rules";

const field = (over: Partial<AiField> & Pick<AiField, "name">): AiField => ({
  type: "text",
  translatable: false,
  options: [],
  maxLength: null,
  ...over,
});
const form: AiForm = {
  key: "crm.lead",
  charged: true,
  languages: ["en", "es"],
  fields: [
    field({ name: "greeting", translatable: true, maxLength: 10 }),
    field({ name: "company", maxLength: 10 }),
    field({ name: "seats", type: "integer" }),
    field({ name: "priority", type: "choice", options: ["low", "high"] }),
    field({ name: "since", type: "date" }),
    field({ name: "urgent", type: "boolean" }),
    field({ name: "tags", type: "list", maxLength: 5 }),
  ],
};

describe("what goes to the AI and what comes from it", () => {
  it("is only the fields of the form, each with a value it could have", () => {
    expect(
      readValues(form, {
        greeting: { en: "Hello", es: "Hola", fr: "Salut" },
        company: "Panadería",
        seats: 4,
        priority: "high",
        since: "2027-03-01",
        urgent: false,
        tags: ["bread", "a long tag", 3],
        owner: "somebody",
        __proto__: "x",
      }),
    ).toEqual({
      greeting: { en: "Hello", es: "Hola" },
      company: "Panadería",
      seats: 4,
      priority: "high",
      since: "2027-03-01",
      urgent: false,
      tags: ["bread"],
    });
  });

  it("leaves out what is empty, too long or of another kind", () => {
    expect(
      readValues(form, {
        greeting: "Hello",
        company: "A name that is too long",
        seats: 2.5,
        priority: "urgent",
        since: "tomorrow",
        urgent: "yes",
        tags: [],
      }),
    ).toEqual({});
    expect(readValues(form, { greeting: { en: " ", es: "Hola" }, company: null })).toEqual({
      greeting: { es: "Hola" },
    });
  });
});

describe("the suggestions", () => {
  const proposal = { greeting: { en: "Hello", es: "Hola" }, seats: 4, tags: ["a"] };

  it("are only what changes", () => {
    expect(suggestionsOf(proposal, { greeting: { en: "Hello" }, seats: 4, tags: ["b"] })).toEqual({
      greeting: { es: "Hola" },
      tags: ["a"],
    });
    expect(suggestionsOf(proposal, proposal)).toEqual({});
  });

  it("go away by field, or by the language somebody wrote", () => {
    expect(without(proposal, "greeting", "en")).toEqual({ ...proposal, greeting: { es: "Hola" } });
    expect(without({ greeting: { en: "Hello" } }, "greeting", "en")).toEqual({});
    expect(without(proposal, "seats", "en")).toEqual({
      greeting: proposal.greeting,
      tags: proposal.tags,
    });
    expect(without(proposal, "company")).toBe(proposal);
  });

  it("are read by language, and listed as the form has them", () => {
    expect(suggestedIn(proposal, "greeting", "es")).toBe("Hola");
    expect(suggestedIn(proposal, "greeting", "fr")).toBeUndefined();
    expect(suggestedIn(proposal, "seats", "es")).toBe(4);
    expect(pendingFields(form, proposal)).toEqual(["greeting", "seats", "tags"]);
    expect(pendingFields(null, proposal)).toEqual([]);
  });
});
