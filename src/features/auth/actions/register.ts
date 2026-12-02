"use server";

import { failedRulesOf } from "@/lib/validation";
import { getLocale } from "next-intl/server";
import { backendInfo } from "../dal/sign-in";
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
  if (result.ok) return { done: true, values: { email: parsed.data.email } };
  const error = result.error;
  if (error.kind === "http" && error.status === 429) return { error: "tooManyRequests", values };
  if (error.kind === "http" && error.status >= 400 && error.status < 500) {
    const rules = failedRulesOf(error.body);
    if (rules !== null)
      return { fields: { password: "weakPassword" }, passwordRules: rules, values };
    const info = (backendInfo(error) ?? "").toLowerCase();
    if (info.includes("password")) return { fields: { password: "weakPassword" }, values };
    if (info.includes("email")) return { fields: { email: "invalidEmail" }, values };
    return { error: "invalidForm", values };
  }
  return { error: "unavailable", values };
}
