import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  EMAIL_REGEX,
  PASSWORD_REGEX,
  emailSchema,
  isEmail,
  isStrongPassword,
  newPasswordSchema,
  passwordChecks,
} from "./index";

describe("password rule", () => {
  it("accepts a password with lowercase, uppercase, digit and any symbol", () => {
    for (const good of [
      "Abcdef1!",
      "aB3$aaaa",
      "Contraseña9?",
      "Zz9_zzzz",
      "ÁÉÍ9óúñ#",
      "Ab1 ¡aaaa",
    ]) {
      expect(isStrongPassword(good), good).toBe(true);
    }
  });

  it("refuses what misses a class or the length", () => {
    const bad = [
      "abcdefg1!",
      "ABCDEFG1!",
      "Abcdefgh!",
      "Abcdefg12",
      "Ab1!",
      "Ab1! ",
      "A1b c d e f",
      "",
    ];
    for (const value of bad) expect(isStrongPassword(value), value).toBe(false);
    expect(isStrongPassword(`Aa1!${"x".repeat(124)}`)).toBe(true);
    expect(isStrongPassword(`Aa1!${"x".repeat(125)}`)).toBe(false);
  });

  it("counts a space as a separator, not as the symbol", () => {
    expect(isStrongPassword("Abcdefg1 ")).toBe(false);
  });

  it("ticks each rule on its own, in step with the regex", () => {
    expect(passwordChecks("")).toEqual({
      length: false,
      upper: false,
      lower: false,
      number: false,
      symbol: false,
    });
    expect(passwordChecks("Abcdef1!")).toEqual({
      length: true,
      upper: true,
      lower: true,
      number: true,
      symbol: true,
    });
    expect(passwordChecks("abc")).toMatchObject({ lower: true, upper: false, length: false });
    expect(passwordChecks("a".repeat(129)).length).toBe(false);
    for (const sample of ["Abcdef1!", "abcdefg1!", "Zé9#zzzz", "short1A!"]) {
      expect(Object.values(passwordChecks(sample)).every(Boolean)).toBe(
        PASSWORD_REGEX.test(sample),
      );
    }
  });

  it("is a zod schema for registration, reset and change", () => {
    expect(newPasswordSchema.safeParse("Abcdef1!").success).toBe(true);
    expect(newPasswordSchema.safeParse("abcdef").success).toBe(false);
  });
});

describe("email rule", () => {
  it("accepts ordinary and unusual valid addresses", () => {
    for (const good of [
      "ana@example.com",
      "ana.rojas+tag@mail.example.co.cr",
      "o'brien@example.org",
      "a_b-c@sub.example.com",
      "x@a-b.io",
    ]) {
      expect(isEmail(good), good).toBe(true);
    }
  });

  it("refuses malformed addresses", () => {
    for (const bad of [
      "",
      "ana",
      "ana@",
      "@example.com",
      "ana@example",
      "ana@example.c",
      ".ana@example.com",
      "ana.@example.com",
      "an..a@example.com",
      "ana@-example.com",
      "ana@example-.com",
      "ana@exa mple.com",
      "ana@@example.com",
      `${"a".repeat(65)}@example.com`,
      `a@${"b".repeat(64)}.com`,
      "ana@example..com",
    ]) {
      expect(isEmail(bad), bad).toBe(false);
    }
  });

  it("trims the spaces before it validates", () => {
    expect(isEmail("  ana@example.com  ")).toBe(true);
    const parsed = emailSchema.safeParse("  ana@example.com ");
    expect(parsed.success && parsed.data).toBe("ana@example.com");
    expect(emailSchema.safeParse("ana example.com").success).toBe(false);
  });
});

describe("the contract of the backend", () => {
  it("has the same email and password patterns as the constants of the web", () => {
    const openapi = JSON.parse(readFileSync("contract/openapi.json", "utf8")) as {
      components: { schemas: { UserInput: { properties: Record<string, { pattern?: string }> } } };
    };
    const properties = openapi.components.schemas.UserInput.properties;
    expect(EMAIL_REGEX.source).toBe(new RegExp(properties.email?.pattern ?? "").source);
    expect(PASSWORD_REGEX.source).toBe(new RegExp(properties.password?.pattern ?? "", "u").source);
  });

  it("accepts a punycode top-level domain and refuses a combining mark as the only symbol", () => {
    expect(isEmail("ana@example.xn--p1ai")).toBe(true);
    expect(isStrongPassword("Abcdefg1\u0301")).toBe(false);
  });
});
