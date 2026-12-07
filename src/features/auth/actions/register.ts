"use server";

import { failedRulesOf } from "@/lib/validation";
import { getLocale } from "next-intl/server";
import { errorViewOf } from "@/lib/api-error";
import { planIntentFrom } from "@/lib/session/plan-intent";
import { writePlanIntent } from "@/lib/session/write";
import { register } from "../dal/account";
import { fieldErrorsOf, registerSchema, type AuthFormState } from "../schemas";
import { visitorIp } from "./session";

const text = (value: FormDataEntryValue | null): string => (typeof value === "string" ? value : "");

/**
 * Register form. The server validates again with the same schema as the browser. A duplicate email answers like a
 * new one (no account enumeration): the form always says "check your email".
 */
export async function registerAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const raw = {
    firstName: text(formData.get("firstName")),
    lastName: text(formData.get("lastName")),
    email: text(formData.get("email")),
    password: text(formData.get("password")),
  };
  const values = { firstName: raw.firstName, lastName: raw.lastName, email: raw.email };
  const parsed = registerSchema.safeParse(raw);
  if (!parsed.success) return { fields: fieldErrorsOf(parsed.error), values };

  const result = await register({ ...parsed.data, language: await getLocale() }, await visitorIp());
  if (result.ok) {
    // The plan chosen on the price page waits in a cookie through the confirmation of the email (phase 2b.2 uses it)
    const intent = planIntentFrom(formData.get("plan"), formData.get("price"));
    if (intent !== null) await writePlanIntent(intent);
    return { done: true, values: { email: parsed.data.email } };
  }
  const error = result.error;
  if (error.kind === "http" && error.status === 429) return { error: "tooManyRequests", values };
  if (error.kind === "http" && error.status >= 400 && error.status < 500) {
    const rules = failedRulesOf(error.body);
    if (rules !== null)
      return { fields: { password: "weakPassword" }, passwordRules: rules, values };
    // The wrong field comes as a stable code (`data.errors`), never from reading the text of `info`
    const wrong = errorViewOf(error).issues ?? [];
    if (wrong.some((issue) => issue.field === "password"))
      return { fields: { password: "weakPassword" }, values };
    if (wrong.some((issue) => issue.field === "email"))
      return { fields: { email: "invalidEmail" }, values };
    return { error: "invalidForm", values };
  }
  return { error: "unavailable", values };
}
