import "server-only";
import { z } from "zod";
import { envelope, ok, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import {
  BILLING_FIELDS,
  billingBodyOf,
  billingValuesOf,
  type BillingDetailsValues,
} from "../billing-details-rules";

/**
 * The billing details of the company or the owner (`GET/PUT /me/billing_details`): the name, tax id, address and email
 * that the NEXT receipts carry. A partial update: a field left out keeps its value; `null` clears it.
 */

const text = z.string().nullish();
const detailsWire = envelope(
  z.object({
    legal_name: text,
    tax_id: text,
    address_line1: text,
    address_line2: text,
    city: text,
    state: text,
    postal_code: text,
    country: text,
    email: text,
    updated_date: text,
  }),
);

export interface BillingDetails {
  values: BillingDetailsValues;
  /** When they were last saved (ISO); `null`: never. */
  updatedAt: string | null;
}

function toDetails(data: z.infer<typeof detailsWire>["data"]): BillingDetails {
  const wire = Object.fromEntries(BILLING_FIELDS.map((field) => [field, data[field]])) as Record<
    (typeof BILLING_FIELDS)[number],
    string | null | undefined
  >;
  return { values: billingValuesOf(wire), updatedAt: data.updated_date ?? null };
}

export async function getBillingDetails(
  session: SessionData,
): Promise<Result<BillingDetails, ApiError>> {
  const result = await tenshi().request({
    path: "/me/billing_details",
    accessToken: session.at,
    schema: detailsWire,
  });
  return result.ok ? ok(toDetails(result.value.data)) : result;
}

export async function saveBillingDetails(
  session: SessionData,
  values: BillingDetailsValues,
): Promise<Result<BillingDetails, ApiError>> {
  const result = await tenshi().request({
    method: "PUT",
    path: "/me/billing_details",
    body: billingBodyOf(values),
    accessToken: session.at,
    schema: detailsWire,
  });
  return result.ok ? ok(toDetails(result.value.data)) : result;
}
