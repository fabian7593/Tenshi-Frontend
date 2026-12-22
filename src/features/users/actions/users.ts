"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { failedRulesOf, fieldErrorsOf } from "@/lib/validation";
import {
  changeUserRole,
  closeUserSessions,
  createUser,
  deleteUser,
  updateUser,
} from "../dal/users";
import { createUserSchema, editUserSchema, idSchema, type UsersState } from "../schemas";
import { allowed, stateOf, text } from "./state";

/** Creates a user; the backend checks the role against the level and the permissions of the actor. */
export async function createUserAction(
  _previous: UsersState,
  formData: FormData,
): Promise<UsersState> {
  const access = await allowed("user.create");
  if (access === null) return { error: "forbidden" };
  const parsed = createUserSchema.safeParse({
    firstName: text(formData.get("firstName")),
    lastName: text(formData.get("lastName")),
    email: text(formData.get("email")),
    password: text(formData.get("password")),
    roleCode: text(formData.get("roleCode")),
    language: text(formData.get("language")),
  });
  if (!parsed.success) return { fields: fieldErrorsOf(parsed.error) };
  const result = await createUser(access.session, parsed.data);
  if (!result.ok) {
    const rules = result.error.kind === "http" ? failedRulesOf(result.error.body) : null;
    return rules === null
      ? stateOf(result.error)
      : { fields: { password: "weakPassword" }, passwordRules: rules };
  }
  revalidatePath("/platform/users");
  return redirect(`/platform/users/${result.value.id}?created=1`);
}

/** Edits name, email and status; a changed role goes through `changeRoleAction`. */
export async function updateUserAction(
  _previous: UsersState,
  formData: FormData,
): Promise<UsersState> {
  const access = await allowed("user.update");
  if (access === null) return { error: "forbidden" };
  const parsed = editUserSchema.safeParse({
    id: text(formData.get("id")),
    firstName: text(formData.get("firstName")),
    lastName: text(formData.get("lastName")),
    email: text(formData.get("email")),
    roleCode: text(formData.get("roleCode")),
    status: text(formData.get("status")),
  });
  if (!parsed.success) return { fields: fieldErrorsOf(parsed.error) };
  const result = await updateUser(access.session, parsed.data.id, parsed.data);
  if (!result.ok) return stateOf(result.error);
  revalidatePath("/platform/users");
  return { ok: true };
}

/** Activates or deactivates (suspends) users: one id from a row, or many from a bulk action. */
export async function setStatusAction(
  ids: readonly string[],
  active: boolean,
): Promise<UsersState> {
  const access = await allowed("user.update");
  const parsed = z.array(idSchema).min(1).max(100).safeParse(ids);
  if (access === null) return { error: "forbidden" };
  if (!parsed.success) return { error: "invalid" };
  for (const id of parsed.data) {
    const result = await updateUser(access.session, id, {
      status: active ? "active" : "suspended",
    });
    if (!result.ok) return stateOf(result.error);
  }
  revalidatePath("/platform/users");
  return { ok: true };
}

/** Deletes users (the backend closes their sessions and never deletes the last active super admin). */
export async function deleteUsersAction(ids: readonly string[]): Promise<UsersState> {
  const access = await allowed("user.delete");
  const parsed = z.array(idSchema).min(1).max(100).safeParse(ids);
  if (access === null) return { error: "forbidden" };
  if (!parsed.success) return { error: "invalid" };
  for (const id of parsed.data) {
    const result = await deleteUser(access.session, id);
    if (!result.ok) return stateOf(result.error);
  }
  revalidatePath("/platform/users");
  return { ok: true };
}

/** Changes the role of one user. Giving a role the actor does not fully hold is refused: the message is shown. */
export async function changeRoleAction(id: string, roleCode: string): Promise<UsersState> {
  const access = await allowed("role.assign");
  const parsed = z
    .object({ id: idSchema, roleCode: z.string().min(1).max(100) })
    .safeParse({ id, roleCode });
  if (access === null) return { error: "forbidden" };
  if (!parsed.success) return { error: "invalid" };
  const result = await changeUserRole(access.session, parsed.data.id, parsed.data.roleCode);
  if (!result.ok) return stateOf(result.error);
  revalidatePath("/platform/users");
  return { ok: true };
}

/** Closes one session of a user, or all of them when no `sessionId` is given. */
export async function closeUserSessionsAction(id: string, sessionId?: string): Promise<UsersState> {
  const access = await allowed("session.revoke");
  const parsed = z
    .object({ id: idSchema, sessionId: z.string().max(100).optional() })
    .safeParse({ id, sessionId });
  if (access === null) return { error: "forbidden" };
  if (!parsed.success) return { error: "invalid" };
  const result = await closeUserSessions(access.session, parsed.data.id, parsed.data.sessionId);
  if (!result.ok) return stateOf(result.error);
  revalidatePath(`/platform/users/${parsed.data.id}`);
  return { ok: true };
}
