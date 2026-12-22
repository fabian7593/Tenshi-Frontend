import { z } from "zod";
import type { ErrorView } from "@/lib/api-error";
import {
  emailField,
  passwordServerField,
  textField,
  type FieldCode,
  type PolicyRuleCode,
} from "@/lib/validation";
import type { TableSpec } from "@/lib/table";
import { LANGUAGES } from "@/lib/i18n/languages";

export const USER_STATUSES = ["active", "pending", "suspended", "closed"] as const;

/** What the backend can sort and filter users by (`GET /User/get_all`). */
export const USERS_TABLE: TableSpec = {
  sorts: [
    "email",
    "first_name",
    "last_name",
    "role_code",
    "account_status",
    "created_date",
    "last_login_at",
  ],
  filters: ["role_code", "account_status"],
  defaultSort: { sort: "created_date", order: "desc" },
};

export const createUserSchema = z.object({
  firstName: textField(250),
  lastName: textField(250),
  email: emailField,
  /** Empty: the person chooses their own with the link of the email. */
  password: z.union([z.literal("").transform(() => undefined), passwordServerField]),
  roleCode: z.string().trim().min(1, "required").max(100),
  /** The language of the app and of the emails of the new account; empty: the default one of the backend. */
  language: z.union([z.literal("").transform(() => undefined), z.enum(LANGUAGES)]),
});

export const editUserSchema = z.object({
  id: z.string().min(1).max(100),
  firstName: textField(250),
  lastName: textField(250),
  email: emailField,
  roleCode: z.string().trim().min(1, "required").max(100),
  status: z.enum(USER_STATUSES),
});

export const idSchema = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z0-9_-]+$/);

export type UsersError =
  "invalid" | "forbidden" | "tooManyRequests" | "unavailable" | "backend" | "notFound";

/** What a users action returns: a message key, field codes, or the backend's own refusal (anti-escalation). */
export interface UsersState {
  ok?: boolean;
  error?: UsersError;
  fields?: Partial<Record<string, FieldCode>>;
  backend?: ErrorView;
  passwordRules?: readonly PolicyRuleCode[];
  /** Id of the user just created. */
  id?: string;
}
