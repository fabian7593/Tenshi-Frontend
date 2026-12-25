import { describe, expect, it } from "vitest";
import { inOrder, isListType, isNameTaken, movedBy, type EditableOption } from "./rules";

const option = (id: number, name: string): EditableOption => ({
  id,
  name,
  description: null,
  translations: {},
});
const options = [option(1, "Dog"), option(2, "Cat"), option(3, "Bird")];

describe("the order of a list", () => {
  it("moves an option one place, and not past the ends", () => {
    expect(movedBy([1, 2, 3], 3, -1)).toEqual([1, 3, 2]);
    expect(movedBy([1, 2, 3], 1, 1)).toEqual([2, 1, 3]);
    expect(movedBy([1, 2, 3], 1, -1)).toEqual([1, 2, 3]);
    expect(movedBy([1, 2, 3], 3, 1)).toEqual([1, 2, 3]);
    expect(movedBy([1, 2, 3], 9, 1)).toEqual([1, 2, 3]);
  });

  it("an option added meanwhile stays at the end, and one removed is not missed", () => {
    expect(inOrder(options, [2, 1]).map((item) => item.name)).toEqual(["Cat", "Dog", "Bird"]);
    expect(inOrder(options, [9, 3, 1, 2]).map((item) => item.name)).toEqual(["Bird", "Dog", "Cat"]);
  });
});

describe("the names of a list", () => {
  it("two options cannot be called the same, whatever the letters are", () => {
    expect(isNameTaken(options, " dog ", null)).toBe(true);
    expect(isNameTaken(options, "DOG", 2)).toBe(true);
    expect(isNameTaken(options, "Dog", 1)).toBe(false);
    expect(isNameTaken(options, "Fish", null)).toBe(false);
  });
});

it("the address of a list is one word", () => {
  expect(isListType("PET_KIND")).toBe(true);
  for (const wrong of ["", "a/b", "a b", "x".repeat(101), undefined, 3])
    expect(isListType(wrong)).toBe(false);
});
