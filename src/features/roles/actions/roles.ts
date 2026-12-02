"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type z } from "zod";
import { createRole, deleteRole, saveGrants, updateRole } from "../dal/roles";
import { ROLE_CODE, permissionGrantsSchema, roleSchema, type RolesState } from "../schemas";
import { allowed, stateOf, text } from "./state";

const fieldsOf = (error: z.ZodError): RolesState["fields"] => {
  const result: Record<string, string> = {};
  for (const issue of error.issues) result[String(issue.path[0] ?? "")] ??= issue.message;
  return result;
};

function parseRole(formData: FormData) {
  return roleSchema.safeParse({
    code: text(formData.get("code")),
    name: text(formData.get("name")),
    description: text(formData.get("description")),
    level: text(formData.get("level")),
    isPublic: formData.get("isPublic") === "on",
    isDefault: formData.get("isDefault") === "on",
    isOrgAssignable: formData.get("isOrgAssignable") === "on",
  });
}

/** Creates a role (`role.manage`). */
export async function createRoleAction(
  _previous: RolesState,
  formData: FormData,
): Promise<RolesState> {
  const access = await allowed("role.manage");
  if (access === null) return { error: "forbidden" };
  const parsed = parseRole(formData);
  if (!parsed.success) return { fields: fieldsOf(parsed.error) };
  const result = await createRole(access.session, parsed.data);
  if (!result.ok) return stateOf(result.error);
  revalidatePath("/platform/roles");
  return redirect(`/platform/roles/${encodeURIComponent(parsed.data.code)}`);
}

/** Edits the details of a role; the code never changes. */
export async function updateRoleAction(
  _previous: RolesState,
  formData: FormData,
): Promise<RolesState> {
  const access = await allowed("role.manage");
  if (access === null) return { error: "forbidden" };
  const parsed = parseRole(formData);
  if (!parsed.success) return { fields: fieldsOf(parsed.error) };
  const result = await updateRole(access.session, parsed.data.code, parsed.data);
  if (!result.ok) return stateOf(result.error);
  revalidatePath("/platform/roles");
  return { ok: true };
}

/** Replaces the permissions of a role. The backend refuses what the actor does not fully hold (anti-escalation). */
export async function savePermissionsAction(
  code: string,
  grants: readonly { key: string; scope: "all" | "own" }[],
): Promise<RolesState> {
  const access = await allowed("role.manage");
  if (access === null) return { error: "forbidden" };
  const parsed = permissionGrantsSchema.safeParse(grants);
  if (!parsed.success || !ROLE_CODE.test(code)) return { error: "invalid" };
  const result = await saveGrants(access.session, code, parsed.data);
  if (!result.ok) return stateOf(result.error);
  revalidatePath(`/platform/roles/${code}`);
  return { ok: true };
}

export async function deleteRoleAction(code: string): Promise<RolesState> {
  const access = await allowed("role.manage");
  if (access === null) return { error: "forbidden" };
  if (!ROLE_CODE.test(code)) return { error: "invalid" };
  const result = await deleteRole(access.session, code);
  if (!result.ok) return stateOf(result.error);
  revalidatePath("/platform/roles");
  return { ok: true };
}
