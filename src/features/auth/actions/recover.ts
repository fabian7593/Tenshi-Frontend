"use server";

import { redirect } from "next/navigation";
import { failedRulesOf } from "@/lib/validation";
import { clearSessionCookie } from "@/lib/session/write";
import { forgotPassword, resetPassword } from "../dal/account";
import { errorViewOf } from "@/lib/api-error";
import {
  fieldErrorsOf,
  forgotSchema,
  resetSchema,
  TOKEN_PATTERN,
  type AuthFormState,
} from "../schemas";
import { visitorIp } from "./session";

const text = (value: FormDataEntryValue | null): string => (typeof value === "string" ? value : "");

/**
 * "Forgot your password" form. It always ends the same way, whether the account exists or not: only a rate limit
 * or a backend that does not answer is told apart (neither says anything about the account).
 */
export async function forgotPasswordAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const raw = { email: text(formData.get("email")) };
  const parsed = forgotSchema.safeParse(raw);
  if (!parsed.success) return { fields: fieldErrorsOf(parsed.error), values: raw };
  const result = await forgotPassword(parsed.data.email, await visitorIp());
  if (!result.ok) {
    const error = result.error;
    if (error.kind === "http" && error.status === 429)
      return { error: "tooManyRequests", values: raw };
    if (error.kind !== "http" || error.status >= 500) return { error: "unavailable", values: raw };
  }
  return { done: true, values: { email: parsed.data.email } };
}

/**
 * New password from the link of the email. The backend ends every session of the account; this browser's cookie is
 * cleared too and the person goes to sign-in.
 */
export async function resetPasswordAction(
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const token = text(formData.get("token"));
  if (!TOKEN_PATTERN.test(token)) return { error: "linkExpired" };
  const parsed = resetSchema.safeParse({ password: text(formData.get("password")) });
  if (!parsed.success) return { fields: fieldErrorsOf(parsed.error) };

  const result = await resetPassword(token, parsed.data.password, await visitorIp());
  if (!result.ok) {
    const error = result.error;
    if (error.kind === "http" && error.status === 429) return { error: "tooManyRequests" };
    if (error.kind === "http" && error.status === 400) {
      const rules = failedRulesOf(error.body);
      if (rules !== null) return { fields: { password: "weakPassword" }, passwordRules: rules };
      const wrong = errorViewOf(error).issues ?? [];
      return wrong.some((issue) => issue.field === "password")
        ? { fields: { password: "weakPassword" } }
        : { error: "linkExpired" };
    }
    if (error.kind === "http" && error.status < 500) return { error: "linkExpired" };
    return { error: "unavailable" };
  }
  await clearSessionCookie();
  return redirect("/sign-in?reset=1");
}
