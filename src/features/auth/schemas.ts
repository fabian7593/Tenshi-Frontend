import { z } from "zod";
import {
  emailField,
  fieldErrorsOf,
  passwordFieldFor,
  passwordServerField,
  textField,
  type FieldCode,
  type FieldErrors,
  type PasswordPolicy,
  type PolicyRuleCode,
} from "@/lib/validation";

export { fieldErrorsOf, emailField };
export type { FieldCode, FieldErrors };

/** Schemas shared by the forms (browser) and the Server Actions (server): one source of rules. */
export const signInSchema = z.object({
  email: z.string().trim().min(1).max(254).pipe(z.email()),
  password: z.string().min(1).max(1024),
  returnTo: z.string().max(512).optional(),
});

/** An authenticator code (6 digits) or a recovery code (`AAAA-BBBB-CCCC`). */
export const codeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(6)
    .max(32)
    .regex(/^[A-Za-z0-9 -]+$/),
});

const registerShape = (password: z.ZodType<string>) =>
  z.object({ firstName: textField(250), lastName: textField(250), email: emailField, password });
/** Browser side: the password is judged by the policy of the backend. */
export const registerSchemaFor = (policy: PasswordPolicy) =>
  registerShape(passwordFieldFor(policy));
export const resetSchemaFor = (policy: PasswordPolicy) =>
  z.object({ password: passwordFieldFor(policy) });
/** Server side: the policy is the backend's to apply (it knows the blocklist and the personal data). */
export const registerSchema = registerShape(passwordServerField);
export const forgotSchema = z.object({ email: emailField });
export const resetSchema = z.object({ password: passwordServerField });

/** Tokens of the emails (JWT-like text): checked before they go into a backend path. */
export const TOKEN_PATTERN = /^[A-Za-z0-9_.~-]{10,2048}$/;

/** What a form action returns to its form: a message KEY (never raw text of the backend) and what to keep. */
export interface AuthFormState {
  /** Fields the server (or the backend) refused, by field name. */
  fields?: FieldErrors;
  /** The rules of the password policy the backend says failed. */
  passwordRules?: readonly PolicyRuleCode[];
  /** Text fields typed, so a refusal does not erase them. Never a password. */
  values?: Readonly<Record<string, string>>;
  /** The action went through (the form shows its success state). */
  done?: boolean;
  /** Key under `auth.errors` of the messages. */
  error?:
    | "invalidCredentials"
    | "invalidCode"
    | "invalidForm"
    | "tooManyRequests"
    | "unavailable"
    | "consentsRequired"
    | "expired"
    /** The link of the email expired or was used while the form was open. */
    | "linkExpired"
    | "accountNotConfirmed"
    | "accountLocked"
    | "accountSuspended";
  /** Seconds to wait (`Retry-After`) when the account is locked. */
  retryAfter?: number;
  /** The email typed, so a wrong password does not erase it. Never the password. */
  email?: string;
}
