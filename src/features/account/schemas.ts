import { z } from "zod";
import type { ErrorView } from "@/lib/api-error";
import {
  passwordServerField,
  textField as required,
  type FieldErrors,
  type PolicyRuleCode,
} from "@/lib/validation";

/** Consent types the backend accepts by default (`PRIVACY.CONSENT_TYPES`) and the version of their texts. */
export const CONSENT_TYPES = ["terms", "privacy", "marketing"] as const;
export const CONSENT_VERSION = "2026-01";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "tooLong")
    .transform((value) => (value === "" ? null : value));

/** A picture is a link the browser may load: `http(s)://` or a path of the site (never `javascript:` or `data:`). */
const pictureUrl = optionalText(500).refine(
  (value) => value === null || /^(https?:\/\/|\/(?!\/))/i.test(value),
  "invalidUrl",
);

/** `PUT /me/profile`: the five fields the backend lets a person edit about themselves. */
export const profileSchema = z.object({
  firstName: required(250),
  lastName: required(250),
  phone: optionalText(250),
  language: z
    .string()
    .trim()
    .max(10, "tooLong")
    .transform((value) => (value === "" ? undefined : value)),
  avatarUrl: pictureUrl,
});
export type ProfileInput = z.infer<typeof profileSchema>;

/** `POST /me/email`: the new address and the current password. */
export const emailChangeSchema = z.object({
  newEmail: z.string().trim().min(1, "required").max(254, "tooLong").pipe(z.email("invalidEmail")),
  currentPassword: z.string().min(1, "required").max(1024, "tooLong"),
});
export type EmailChangeInput = z.infer<typeof emailChangeSchema>;

/** `POST /me/password`: the current password (never judged here) and the new one. */
export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1, "required").max(1024, "tooLong"),
  password: passwordServerField,
});
export type PasswordChangeInput = z.infer<typeof passwordChangeSchema>;
export const codeOnlySchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "required"),
});
export const disableTwoFactorSchema = z.object({
  password: z.string().min(1, "required").max(1024),
  code: z.string().trim().min(6, "required").max(32),
});
export const deleteAccountSchema = z.object({
  confirmation: z.string().min(1),
  password: z.string().max(1024).default(""),
  code: z.string().trim().max(32).default(""),
});
export const consentSchema = z.object({
  type: z.enum(CONSENT_TYPES),
  granted: z.boolean(),
});

/** The channels of a notice, in the order the screen shows them. */
export const NOTICE_CHANNELS = ["email", "inApp"] as const;
export type NoticeChannel = (typeof NOTICE_CHANNELS)[number];

/** What a person receives of one subject. `fixed`: nobody can turn that channel off; null: its notices never use it. */
export interface NoticeTopic {
  key: string;
  name: string;
  description: string;
  email: { on: boolean; fixed: boolean } | null;
  inApp: { on: boolean; fixed: boolean } | null;
}

export type AccountError =
  "invalid" | "forbidden" | "tooManyRequests" | "unavailable" | "backend" | "notAllowed";

/** What an account action returns to its form: a message KEY, per-field codes, or the backend's own message. */
export interface AccountState {
  ok?: boolean;
  error?: AccountError;
  fields?: FieldErrors;
  /** The rules of the password policy the backend says failed. */
  passwordRules?: readonly PolicyRuleCode[];
  /** The stable codes of a refusal (`data.reason`, `data.errors`); the form writes its own text for them. */
  backend?: ErrorView;
  /** Data of a step that goes on (for example the QR of the 2FA setup). */
  setup?: { qr: string; secret: string };
  recoveryCodes?: readonly string[];
}
