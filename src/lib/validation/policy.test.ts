import { describe, expect, it } from "vitest";
import {
  DEFAULT_PASSWORD_POLICY,
  failedRulesOf,
  reasonOf,
  isAllowedByPolicy,
  liveRulesOf,
  passwordFieldFor,
  passwordServerField,
  policyChecks,
  policyFromWire,
  policyWireSchema,
} from "./index";

const wire = {
  min_length: 12,
  max_length: 64,
  require_lowercase: true,
  require_uppercase: false,
  require_digit: true,
  require_symbol: false,
  blocks_personal_info: true,
  blocks_common_passwords: true,
};

describe("password policy", () => {
  it("reads the answer of the backend", () => {
    const policy = policyFromWire(policyWireSchema.parse(wire));
    expect(policy).toMatchObject({
      minLength: 12,
      requireUppercase: false,
      blocksCommonPasswords: true,
    });
    expect(policyWireSchema.safeParse({ min_length: 8 }).success).toBe(false);
  });

  it("lists only the live rules the policy turns on", () => {
    expect(liveRulesOf(policyFromWire(wire))).toEqual(["length", "lower", "number"]);
    expect(liveRulesOf(DEFAULT_PASSWORD_POLICY)).toEqual([
      "length",
      "upper",
      "lower",
      "number",
      "symbol",
    ]);
  });

  it("judges a password with the numbers of the policy", () => {
    const policy = policyFromWire(wire);
    expect(isAllowedByPolicy("abcdefghij12", policy)).toBe(true);
    expect(isAllowedByPolicy("abcdefg12", policy)).toBe(false);
    expect(isAllowedByPolicy("abcdefghijkl", policy)).toBe(false);
    expect(policyChecks("x".repeat(65), policy).length).toBe(false);
    expect(isAllowedByPolicy("Abcdef1!", DEFAULT_PASSWORD_POLICY)).toBe(true);
  });

  it("has a browser field for the policy and a server field that only asks for something", () => {
    expect(passwordFieldFor(DEFAULT_PASSWORD_POLICY).safeParse("abc").success).toBe(false);
    expect(passwordFieldFor(DEFAULT_PASSWORD_POLICY).safeParse("Abcdef1!").success).toBe(true);
    expect(passwordServerField.safeParse("abc").success).toBe(true);
    expect(passwordServerField.safeParse("").success).toBe(false);
  });

  it("reads the failed rules of a refusal, keeping the known codes", () => {
    const body = {
      status: {},
      data: { field: "password", rules: ["too_short", "common_password"] },
    };
    expect(failedRulesOf(body)).toEqual(["too_short", "common_password"]);
    expect(failedRulesOf({ data: { field: "password", rules: ["something_new"] } })).toEqual([
      "custom_rule",
    ]);
    expect(failedRulesOf({ data: { field: "email", rules: ["x"] } })).toBeNull();
    expect(failedRulesOf(null)).toBeNull();
  });
});

describe("field helpers", () => {
  it("name the first wrong rule of each field", async () => {
    const { fieldErrorsOf, textField, emailField } = await import("./index");
    const { z } = await import("zod");
    const result = z
      .object({ name: textField(3), email: emailField })
      .safeParse({ name: "abcd", email: "" });
    expect(!result.success && fieldErrorsOf(result.error)).toEqual({
      name: "tooLong",
      email: "required",
    });
  });
});

describe("reasonOf", () => {
  it("reads data.reason and ignores anything else", () => {
    expect(reasonOf({ data: { reason: "account_locked" } })).toBe("account_locked");
    expect(reasonOf({ data: { field: "x" } })).toBeNull();
    expect(reasonOf(null)).toBeNull();
  });
});
