import { describe, expect, it } from "vitest";
import {
  BILLING_LIMITS,
  EMPTY_BILLING,
  billingBodyOf,
  billingProblemsOf,
  billingValuesOf,
} from "./billing-details-rules";

describe("the billing details", () => {
  it("accepts empty details and complete ones", () => {
    expect(billingProblemsOf(EMPTY_BILLING)).toEqual([]);
    expect(
      billingProblemsOf({
        ...EMPTY_BILLING,
        legal_name: "Acme S.A.",
        country: "cr",
        email: "billing@example.com",
      }),
    ).toEqual([]);
  });

  it("finds a text that is too long, a country that is not two letters and a wrong email", () => {
    const problems = billingProblemsOf({
      ...EMPTY_BILLING,
      legal_name: "x".repeat(BILLING_LIMITS.legal_name + 1),
      country: "CRI",
      email: "not-an-email",
    });
    expect(problems).toEqual(
      expect.arrayContaining([
        { field: "legal_name", code: "too_long" },
        { field: "country", code: "format" },
        { field: "email", code: "format" },
      ]),
    );
  });

  it("sends an empty field as null (it clears) and the country in capitals", () => {
    const body = billingBodyOf({ ...EMPTY_BILLING, legal_name: " Acme ", country: "cr" });
    expect(body.legal_name).toBe("Acme");
    expect(body.country).toBe("CR");
    expect(body.tax_id).toBeNull();
  });

  it("reads null and missing values of the backend as empty text", () => {
    const wire = {
      ...Object.fromEntries(Object.keys(EMPTY_BILLING).map((key) => [key, undefined])),
    } as Record<keyof typeof EMPTY_BILLING, string | null | undefined>;
    expect(billingValuesOf({ ...wire, legal_name: null, tax_id: "123" }).legal_name).toBe("");
    expect(billingValuesOf({ ...wire, tax_id: "123" }).tax_id).toBe("123");
    expect(billingValuesOf(wire).email).toBe("");
  });
});
