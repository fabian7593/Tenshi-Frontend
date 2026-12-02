import { z } from "zod";

/** Email rule of Tenshi (the backend enforces the same one). Spaces around it are trimmed before the check. */
export const EMAIL_REGEX =
  /^(?=.{3,254}$)(?=[^@]{1,64}@)(?!\.)(?!.*\.\.)[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+(?<!\.)@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+(?:[A-Za-z]{2,63}|xn--[A-Za-z0-9](?:[A-Za-z0-9-]{0,57}[A-Za-z0-9])?)$/;

export const isEmail = (value: string): boolean => EMAIL_REGEX.test(value.trim());

/** zod schema of an email: trims, then checks the rule. The output is the trimmed text. */
export const emailSchema = z.string().trim().regex(EMAIL_REGEX);
