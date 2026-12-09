import { describe, expect, it } from "vitest";
import { filterByName, foldText, matchesText } from "./text-search";

describe("text search", () => {
  it("ignores accents, case and the spaces around", () => {
    expect(foldText("  Café ÁRBOL ")).toBe("cafe arbol");
    expect(matchesText("Café Aroma", "CAFE")).toBe(true);
    expect(matchesText("Cafe Aroma", "café")).toBe(true);
    expect(matchesText("Acme", "hooli")).toBe(false);
  });

  it("an empty query holds everything", () => {
    expect(matchesText("Acme", "")).toBe(true);
    expect(matchesText("Acme", "   ")).toBe(true);
  });

  it("filters by name and keeps the order", () => {
    const items = [{ name: "Panadería Sol" }, { name: "Acme" }, { name: "Panaderia Luna" }];
    expect(filterByName(items, "panaderia").map((item) => item.name)).toEqual([
      "Panadería Sol",
      "Panaderia Luna",
    ]);
    expect(filterByName(items, "zzz")).toEqual([]);
  });
});
