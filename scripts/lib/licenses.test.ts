import { describe, expect, it } from "vitest";
import {
  checkLicenses,
  directDependencies,
  expressionAllowed,
  parseExpression,
  renderNotices,
} from "./licenses";

const ctx = { dev: false, optional: false, path: "node_modules/x" };

describe("license expressions", () => {
  it("parses AND, OR and parentheses", () => {
    expect(parseExpression("MIT")).toBe("MIT");
    expect(parseExpression("A AND B")).toEqual({ op: "AND", items: ["A", "B"] });
    expect(parseExpression("(MIT OR CC0-1.0)")).toEqual({ op: "OR", items: ["MIT", "CC0-1.0"] });
    expect(parseExpression("A OR B AND C")).toEqual({
      op: "OR",
      items: ["A", { op: "AND", items: ["B", "C"] }],
    });
    expect(parseExpression("")).toBe("");
  });

  it("allows the permissive licenses and rejects copyleft", () => {
    for (const id of [
      "MIT",
      "Apache-2.0",
      "BSD-3-Clause",
      "BSD-2-Clause",
      "ISC",
      "0BSD",
      "MIT-0",
      "CC0-1.0",
    ]) {
      expect(expressionAllowed(id, ctx)).toBe(true);
    }
    for (const id of [
      "GPL-3.0",
      "AGPL-3.0-only",
      "LGPL-3.0-or-later",
      "MPL-2.0",
      "SSPL-1.0",
      "UNLICENSED",
    ]) {
      expect(expressionAllowed(id, ctx)).toBe(false);
    }
  });

  it("evaluates AND and OR", () => {
    expect(expressionAllowed(parseExpression("MIT AND GPL-3.0"), ctx)).toBe(false);
    expect(expressionAllowed(parseExpression("MIT OR GPL-3.0"), ctx)).toBe(true);
    expect(expressionAllowed(parseExpression("Apache-2.0 AND MIT"), ctx)).toBe(true);
  });

  it("allows MPL-2.0 only for development tools", () => {
    expect(expressionAllowed("MPL-2.0", { ...ctx, dev: true })).toBe(true);
  });

  it("allows LGPL only for the optional libvips binaries of sharp", () => {
    const sharp = { dev: false, optional: true, path: "node_modules/@img/sharp-libvips-linux-x64" };
    expect(expressionAllowed("LGPL-3.0-or-later", sharp)).toBe(true);
    expect(expressionAllowed("LGPL-3.0-or-later", { ...sharp, optional: false })).toBe(false);
    expect(expressionAllowed("LGPL-3.0-or-later", { ...sharp, path: "node_modules/other" })).toBe(
      false,
    );
  });
});

describe("checkLicenses", () => {
  it("lists the packages that are not allowed", () => {
    const problems = checkLicenses({
      "": { license: "Apache-2.0" },
      "node_modules/a": { license: "MIT" },
      "node_modules/b": { license: "GPL-3.0" },
      "node_modules/c/node_modules/d": {},
      "node_modules/e": { license: "MPL-2.0", dev: true },
    });
    expect(problems).toEqual([
      { name: "b", license: "GPL-3.0", reason: "license not allowed here" },
      { name: "d", license: "UNKNOWN", reason: "no license declared" },
    ]);
  });
});

describe("notices", () => {
  const packages = {
    "node_modules/next": { version: "1.0.0", license: "MIT" },
    "node_modules/vitest": { version: "2.0.0", license: "MIT" },
  };
  const rows = directDependencies(
    { dependencies: { next: "1.0.0" }, devDependencies: { vitest: "2.0.0", ghost: "1.0.0" } },
    packages,
  );

  it("lists direct dependencies sorted, with unknowns marked", () => {
    expect(rows.map((row) => row.name)).toEqual(["ghost", "next", "vitest"]);
    expect(rows[0]).toMatchObject({ version: "?", license: "UNKNOWN", dev: true });
    expect(directDependencies({}, {})).toEqual([]);
  });

  it("renders runtime and build tables", () => {
    const text = renderNotices(rows);
    expect(text).toContain("| next | 1.0.0 | MIT |");
    expect(text.indexOf("| next |")).toBeLessThan(text.indexOf("## Build and test"));
    expect(text.indexOf("| vitest |")).toBeGreaterThan(text.indexOf("## Build and test"));
  });
});
