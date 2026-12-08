import { z } from "zod";

/**
 * The billing details of the company (`GET/PUT /me/billing_details`): the name, tax id, address and email that the NEXT
 * receipts carry (a receipt that was issued never changes). The limits are the ones of the contract. A field left empty
 * clears it. Pure: the form and the action validate with the same schema, and the backend judges again.
 */

export const BILLING_FIELDS = [
  "legal_name",
  "tax_id",
  "address_line1",
  "address_line2",
  "city",
  "state",
  "postal_code",
  "country",
  "email",
] as const;
export type BillingField = (typeof BILLING_FIELDS)[number];

export const BILLING_LIMITS: Readonly<Record<BillingField, number>> = {
  legal_name: 200,
  tax_id: 60,
  address_line1: 200,
  address_line2: 200,
  city: 100,
  state: 100,
  postal_code: 30,
  country: 2,
  email: 255,
};

/** The values of the form: text, empty when there is nothing. */
export type BillingDetailsValues = Readonly<Record<BillingField, string>>;

export const EMPTY_BILLING: BillingDetailsValues = {
  legal_name: "",
  tax_id: "",
  address_line1: "",
  address_line2: "",
  city: "",
  state: "",
  postal_code: "",
  country: "",
  email: "",
};

const text = (field: BillingField) => z.string().trim().max(BILLING_LIMITS[field], "too_long");

/** The schema of the form: every field optional, `country` two letters, `email` an address. Empty text clears. */
export const billingDetailsSchema = z.object({
  legal_name: text("legal_name"),
  tax_id: text("tax_id"),
  address_line1: text("address_line1"),
  address_line2: text("address_line2"),
  city: text("city"),
  state: text("state"),
  postal_code: text("postal_code"),
  country: z
    .string()
    .trim()
    .refine((value) => value === "" || /^[A-Za-z]{2}$/.test(value), "format"),
  email: text("email").refine(
    (value) => value === "" || z.email().safeParse(value).success,
    "format",
  ),
});

export interface BillingDetailsIssue {
  field: BillingField;
  code: "too_long" | "format";
}

/** The problems of the values, field by field (`null`: all good). */
export function billingProblemsOf(values: BillingDetailsValues): BillingDetailsIssue[] {
  const parsed = billingDetailsSchema.safeParse(values);
  if (parsed.success) return [];
  const seen = new Set<string>();
  const issues: BillingDetailsIssue[] = [];
  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if (typeof field !== "string" || seen.has(field)) continue;
    if (!(BILLING_FIELDS as readonly string[]).includes(field)) continue;
    seen.add(field);
    issues.push({
      field: field as BillingField,
      code: issue.message === "too_long" ? "too_long" : "format",
    });
  }
  return issues;
}

/** What is sent: the text trimmed, the country in upper case, `null` for what is empty (the backend clears it). */
export function billingBodyOf(values: BillingDetailsValues): Record<BillingField, string | null> {
  const body = {} as Record<BillingField, string | null>;
  for (const field of BILLING_FIELDS) {
    const value = values[field].trim();
    body[field] = value === "" ? null : field === "country" ? value.toUpperCase() : value;
  }
  return body;
}

/** The values of the form from what the backend keeps (`null` is empty text). */
export function billingValuesOf(
  wire: Readonly<Record<BillingField, string | null | undefined>>,
): BillingDetailsValues {
  const values = {} as Record<BillingField, string>;
  for (const field of BILLING_FIELDS) values[field] = wire[field] ?? "";
  return values;
}
