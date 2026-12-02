import { z } from "zod";

/**
 * Password rule of Tenshi (the backend enforces the same one): 8 to 128 characters with a lowercase letter, an
 * uppercase letter, a digit and a symbol (anything that is not a letter, a mark, a digit or a space), Unicode aware.
 * It is one constant: the forms, the Server Actions and the checklist all read it.
 */
export const PASSWORD_REGEX =
  /^(?=.*\p{Ll})(?=.*\p{Lu})(?=.*\p{Nd})(?=.*[^\p{L}\p{M}\p{Nd}\s]).{8,128}$/u;

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

export const PASSWORD_RULES = ["length", "upper", "lower", "number", "symbol"] as const;
export type PasswordRule = (typeof PASSWORD_RULES)[number];

/** Which rules a password already meets (the checklist of the forms ticks them as the person types). */
export function passwordChecks(password: string): Record<PasswordRule, boolean> {
  const length = Array.from(password).length;
  return {
    length: length >= PASSWORD_MIN && length <= PASSWORD_MAX,
    upper: /\p{Lu}/u.test(password),
    lower: /\p{Ll}/u.test(password),
    number: /\p{Nd}/u.test(password),
    symbol: /[^\p{L}\p{M}\p{Nd}\s]/u.test(password),
  };
}

export const isStrongPassword = (password: string): boolean => PASSWORD_REGEX.test(password);

/** zod schema of a new password (registration, reset and change). Sign-in does not use it. */
export const newPasswordSchema = z.string().regex(PASSWORD_REGEX);
