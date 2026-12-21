"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type z } from "zod";
import { reasonOfError } from "@/lib/api-error";
import { codeFromName } from "@/lib/code-from-name";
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
    name: text(formData.get("name")),
    description: text(formData.get("description")),
    level: text(formData.get("level")),
    isPublic: formData.get("isPublic") === "on",
    isDefault: formData.get("isDefault") === "on",
    isOrgAssignable:
      formData.get("marksCompanies") === "on"
        ? formData.get("isOrgAssignable") === "on"
        : undefined,
  });
}

/** How many numbered codes are tried when a role with the same name exists. */
const CODE_ATTEMPTS = 20;

/** Creates a role (`role.manage`). Its code comes from the name; a taken one gets `_2`, `_3`... */
export async function createRoleAction(
  _previous: RolesState,
  formData: FormData,
): Promise<RolesState> {
  const access = await allowed("role.manage");
  if (access === null) return { error: "forbidden" };
  const parsed = parseRole(formData);
  if (!parsed.success) return { fields: fieldsOf(parsed.error) };
  for (let attempt = 1; ; attempt += 1) {
    const code = codeFromName(parsed.data.name, "role", attempt);
    const result = await createRole(access.session, { ...parsed.data, code });
    if (result.ok) {
      revalidatePath("/platform/roles");
      return redirect(`/platform/roles/${encodeURIComponent(code)}?created=1`);
    }
    if (reasonOfError(result.error) !== "code_taken" || attempt === CODE_ATTEMPTS)
      return stateOf(result.error);
  }
}

/** Edits the details of a role; the code never changes. */
export async function updateRoleAction(
  _previous: RolesState,
  formData: FormData,
): Promise<RolesState> {
  const access = await allowed("role.manage");
  if (access === null) return { error: "forbidden" };
  const parsed = parseRole(formData);
  const code = text(formData.get("code"));
  if (!parsed.success) return { fields: fieldsOf(parsed.error) };
  if (!ROLE_CODE.test(code)) return { error: "invalid" };
  const result = await updateRole(access.session, code, parsed.data);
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
