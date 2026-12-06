"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { can } from "@/lib/session";
import { loadSaas, requireContext } from "@/features/auth/server";
import {
  addCompanyRole,
  deleteCompanyRole,
  editCompanyRole,
  listCompanyRoles,
  resetCompanyRole,
} from "../dal/roles";
import {
  ROLE_DESCRIPTION_MAX,
  ROLE_NAME_MAX,
  codeFromName,
  levelRange,
  readCode,
} from "../roles-rules";
import type { RoleState } from "../schemas";

const NO_PERMISSION: ErrorView = { kind: "forbidden" };
const NOT_FOUND: ErrorView = { kind: "refused", reason: "not_found" };
const DISABLED: ErrorView = { kind: "refused", reason: "custom_roles_disabled" };
/** A code of a role of the platform that the web did not know: the action tries the next free one. */
const CODE_TRIES = 5;

const saveSchema = z.object({
  /** The role being edited; `null` makes a new one. */
  code: z.string().nullable(),
  name: z.string().trim().min(1).max(ROLE_NAME_MAX),
  description: z.string().max(ROLE_DESCRIPTION_MAX),
  /** Only for a new role and for one of the company's own; a copy of a template keeps the level of its template. */
  level: z.number().int().nullable(),
  permissions: z
    .array(z.object({ key: z.string().min(1).max(200), scope: z.enum(["all", "own"]) }))
    .max(500),
});

const refusedField = (
  field: string,
  code: "required" | "too_long" | "out_of_range",
): RoleState => ({
  view: { kind: "refused", issues: [{ field, code }] },
});

/** The same door for every action: the permission, the switch of custom roles and the person's session. */
async function openDoor() {
  const { session, context } = await requireContext();
  if (!can(context, "organization.role_manage")) return { error: NO_PERMISSION } as const;
  if (!(await loadSaas()).customRoles) return { error: DISABLED } as const;
  return { session, context } as const;
}

const revalidateRoles = () => {
  // The role selects of Members and Invitations list these roles
  revalidatePath("/org/roles");
  revalidatePath("/org/members");
  revalidatePath("/org/invitations");
};

/**
 * Makes a role (`POST /organization_role/add`) or edits one (`PUT /organization_role/edit`; a template makes the copy of
 * this company). The editor already narrows the choices, but this is the closed door: the backend checks the level,
 * every permission and the switch again, and its answer is the text shown.
 */
export async function saveRoleAction(input: unknown): Promise<RoleState> {
  const door = await openDoor();
  if ("error" in door) return { view: door.error };
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) {
    const name = z.object({ name: z.string().trim().min(1) }).safeParse(input);
    return refusedField("name", name.success ? "too_long" : "required");
  }
  const { code, name, description, level, permissions } = parsed.data;
  const text = description.trim() === "" ? null : description.trim();
  if (code !== null) {
    const known = readCode(code);
    if (known === null) return { view: NOT_FOUND };
    const result = await editCompanyRole(door.session, known, {
      name,
      description: text,
      ...(level === null ? {} : { level }),
      permissions,
    });
    if (!result.ok) return { view: errorViewOf(result.error) };
    revalidateRoles();
    return { ok: true };
  }
  const range = levelRange(door.context.role.level);
  if (level === null || level < range.min || level > range.max)
    return refusedField("level", "out_of_range");
  const listed = await listCompanyRoles(door.session);
  const taken = listed.ok ? listed.value.map((role) => role.code) : [];
  for (let attempt = 0; attempt < CODE_TRIES; attempt += 1) {
    const result = await addCompanyRole(door.session, {
      code: codeFromName(name, taken),
      name,
      description: text,
      level,
      permissions,
    });
    if (result.ok) {
      revalidateRoles();
      return { ok: true };
    }
    const view = errorViewOf(result.error);
    if (view.reason !== "code_taken") return { view };
    taken.push(codeFromName(name, taken));
  }
  return { view: { kind: "refused", reason: "code_taken" } };
}

/** Takes a copy back to its template (`POST /organization_role/reset`): the people who had it keep the role. */
export async function resetRoleAction(code: unknown): Promise<RoleState> {
  const door = await openDoor();
  if ("error" in door) return { view: door.error };
  const known = readCode(code);
  if (known === null) return { view: NOT_FOUND };
  const result = await resetCompanyRole(door.session, known);
  if (!result.ok) return { view: errorViewOf(result.error) };
  revalidateRoles();
  return { ok: true };
}

/**
 * Deletes a role of the company's own (`DELETE /organization_role/delete`). The typed name is checked here too (the
 * dialog is a comfort, this is the closed door). The backend refuses while people hold the role or an invitation offers
 * it (`role_in_use`).
 */
export async function deleteRoleAction(code: unknown, typedName: unknown): Promise<RoleState> {
  const door = await openDoor();
  if ("error" in door) return { view: door.error };
  const known = readCode(code);
  if (known === null) return { view: NOT_FOUND };
  const listed = await listCompanyRoles(door.session);
  const role = listed.ok ? listed.value.find((item) => item.code === known) : undefined;
  if (role === undefined) return { view: NOT_FOUND };
  if (typeof typedName !== "string" || typedName.trim() !== role.name.trim())
    return { view: { kind: "refused", issues: [{ field: "name", code: "invalid" }] } };
  const result = await deleteCompanyRole(door.session, known);
  if (!result.ok) return { view: errorViewOf(result.error) };
  revalidateRoles();
  return { ok: true };
}
