"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { closeSession, listSessions } from "../dal/security";
import type { AccountState } from "../schemas";
import { actionContext, stateOf } from "./state";

const idSchema = z.string().min(1).max(100);

/** Closes one of the user's sessions (never the current one: that is "sign out"). */
export async function closeSessionAction(id: string): Promise<AccountState> {
  const access = await actionContext();
  const parsed = idSchema.safeParse(id);
  if (access === null || !parsed.success) return { error: "invalid" };
  const result = await closeSession(access.session, parsed.data);
  if (!result.ok) return stateOf(result.error);
  revalidatePath("/account/sessions");
  return { ok: true };
}

/** Closes every session except the current one. */
export async function closeOtherSessionsAction(): Promise<AccountState> {
  const access = await actionContext();
  if (access === null) return { error: "forbidden" };
  const listed = await listSessions(access.session);
  if (!listed.ok) return stateOf(listed.error);
  for (const row of listed.value.filter((item) => !item.current)) {
    const result = await closeSession(access.session, row.id);
    if (!result.ok) return stateOf(result.error);
  }
  revalidatePath("/account/sessions");
  return { ok: true };
}
