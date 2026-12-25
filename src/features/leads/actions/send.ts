"use server";

import { getLocale } from "next-intl/server";
import { visitorIp } from "@/features/auth/server";
import { errorViewOf } from "@/lib/api-error";
import { fieldErrorsOf, type FieldCode, type FieldErrors } from "@/lib/validation";
import { sendLead } from "../dal/leads";
import { LEAD_FIELDS, leadFormSchema, type LeadFormState } from "../schemas";

const text = (value: FormDataEntryValue | null): string => (typeof value === "string" ? value : "");

/** A field the backend refused, with the words of this form. */
function codeOf(field: string, code: string): FieldCode {
  if (code === "too_long") return "tooLong";
  if (code === "required") return "required";
  return field === "email" ? "invalidEmail" : "tooLong";
}

/**
 * The form of the landing (a demo, the waiting list). It ends the same way for everybody: nobody learns here whether an
 * email was already in the list. A wrong form, too many attempts and a backend that does not answer are told apart, and
 * what was typed stays.
 */
export async function sendLeadAction(
  _previous: LeadFormState,
  formData: FormData,
): Promise<LeadFormState> {
  const values = Object.fromEntries(LEAD_FIELDS.map((name) => [name, text(formData.get(name))]));
  const parsed = leadFormSchema.safeParse({
    ...values,
    kind: text(formData.get("kind")),
    website: text(formData.get("website")),
  });
  if (!parsed.success) {
    const fields = fieldErrorsOf(parsed.error);
    // The kind is not something a person types: the page is not the one we drew
    return fields.kind === undefined ? { fields, values } : { error: "refused", values };
  }
  const result = await sendLead(parsed.data, await getLocale(), await visitorIp());
  if (result.ok) return { done: true, values: { email: parsed.data.email } };

  const view = errorViewOf(result.error);
  if (view.kind === "tooMany") return { error: "tooManyRequests", values };
  if (view.kind !== "refused") return { error: "unavailable", values };
  const fields: FieldErrors = {};
  for (const issue of view.issues ?? []) {
    if ((LEAD_FIELDS as readonly string[]).includes(issue.field))
      fields[issue.field] ??= codeOf(issue.field, issue.code);
  }
  return Object.keys(fields).length > 0 ? { fields, values } : { error: "refused", values };
}
