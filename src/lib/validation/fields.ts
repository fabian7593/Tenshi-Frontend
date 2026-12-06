import { z } from "zod";
import { EMAIL_REGEX } from "./email";
import { PASSWORD_REGEX } from "./password";
import { isAllowedByPolicy, type PasswordPolicy } from "./policy";

/** Code of a wrong field: a key under `fields` of the messages of the forms. */
export type FieldCode =
  | "required"
  | "invalidEmail"
  | "weakPassword"
  | "tooLong"
  | "mismatch"
  | "invalidUrl"
  | "wrongPassword"
  | "confirmFailed"
  | "samePassword"
  | "emailInUse"
  | "sameEmail";
export type FieldErrors = Partial<Record<string, FieldCode>>;

/** Required text of at most `max` characters, trimmed. */
export const textField = (max: number) => z.string().trim().min(1, "required").max(max, "tooLong");
/** The rules come from the constants of this folder: the same ones the backend enforces. */
export const emailField = z.string().trim().min(1, "required").regex(EMAIL_REGEX, "invalidEmail");
export const passwordField = z.string().min(1, "required").regex(PASSWORD_REGEX, "weakPassword");

/** A new password under the policy of the backend (browser side; the backend decides in the end). */
export const passwordFieldFor = (policy: PasswordPolicy) =>
  z
    .string()
    .min(1, "required")
    .refine((value) => isAllowedByPolicy(value, policy), "weakPassword");

/** Password for the Server Actions: only "not empty"; the policy is applied by the backend, which is the authority. */
export const passwordServerField = z.string().min(1, "required").max(1024, "tooLong");

/** First wrong rule of each field, by field name. The message of each issue is its `FieldCode`. */
export function fieldErrorsOf(error: z.ZodError): FieldErrors {
  const result: FieldErrors = {};
  for (const issue of error.issues) {
    const name = String(issue.path[0] ?? "");
    result[name] ??= issue.message as FieldCode;
  }
  return result;
}
