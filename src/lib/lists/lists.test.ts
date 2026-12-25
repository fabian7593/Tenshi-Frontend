import { describe, expect, it } from "vitest";
import { filterOptions, nameIn, offeredIn, type FieldList } from "./index";

const kinds: FieldList = {
  ready: true,
  options: [
    { value: "PET_KIND_DOG", label: "Dog", state: "active" },
    { value: "PET_KIND_FERRET", label: "Ferret", state: "removed" },
    { value: "PET_KIND_LOST", label: "Name not available", state: "unknown" },
  ],
};
const labels = (options: readonly { label: string }[]) => options.map((option) => option.label);

describe("the options of a field that the platform edits", () => {
  it("names what a row has, also when the option was removed, and never shows a code", () => {
    expect(nameIn(kinds, "PET_KIND_DOG")).toBe("Dog");
    expect(nameIn(kinds, "PET_KIND_FERRET")).toBe("Ferret");
    expect(nameIn(kinds, "PET_KIND_OTHER")).toBe("");
    expect(nameIn(kinds, null)).toBe("");
    expect(nameIn(kinds, "")).toBe("");
    expect(nameIn(undefined, "PET_KIND_DOG")).toBe("");
  });

  it("a form offers the active ones, and a removed one only to the row that has it", () => {
    expect(labels(offeredIn(kinds, ""))).toEqual(["Dog"]);
    expect(labels(offeredIn(kinds, "PET_KIND_FERRET"))).toEqual(["Dog", "Ferret"]);
    expect(labels(offeredIn(kinds, "PET_KIND_LOST"))).toEqual(["Dog", "Name not available"]);
  });

  it("a filter offers the removed ones too, because there are rows with them", () => {
    expect(labels(filterOptions(kinds, undefined))).toEqual(["Dog", "Ferret"]);
    expect(labels(filterOptions(kinds, "PET_KIND_LOST"))).toHaveLength(3);
    expect(filterOptions(undefined, "PET_KIND_DOG")).toEqual([]);
  });
});
