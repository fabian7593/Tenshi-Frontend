import { z } from "zod";
import type { ErrorView } from "@/lib/api-error";
import type { TableSpec } from "@/lib/table";

export const ROLES_TABLE: TableSpec = {
  sorts: ["code", "name", "level"],
  filters: ["is_public", "is_default"],
  defaultSort: { sort: "level", order: "desc" },
};

/** Same rule as the backend for the code of a role. */
export const ROLE_CODE = /^[A-Za-z0-9_.:-]{1,100}$/;

export const roleSchema = z.object({
  code: z.string().trim().regex(ROLE_CODE, "invalidCode"),
  name: z.string().trim().min(1, "required").max(150, "tooLong"),
  description: z
    .string()
    .trim()
    .max(500, "tooLong")
    .transform((value) => (value === "" ? null : value)),
  level: z.coerce.number().int("invalidLevel").min(1, "invalidLevel").max(99, "invalidLevel"),
  isPublic: z.boolean(),
  isDefault: z.boolean(),
  isOrgAssignable: z.boolean(),
});

export const permissionGrantsSchema = z
  .array(z.object({ key: z.string().min(1).max(150), scope: z.enum(["all", "own"]) }))
  .max(500);

export type RolesError =
  "invalid" | "forbidden" | "tooManyRequests" | "unavailable" | "backend" | "notFound";

export interface RolesState {
  ok?: boolean;
  error?: RolesError;
  fields?: Partial<Record<string, string>>;
  backend?: ErrorView;
}
