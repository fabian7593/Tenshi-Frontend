"use server";

import { z } from "zod";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { can, hasModule } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { CONVERSATION_ID } from "../chat-rules";
import { copyConversation, findPeople, getShare, listShared, putShare } from "../dal/sharing";
import {
  SHARE_AUDIENCES,
  SHARE_MAX_PEOPLE,
  type SharedPage,
  type SharePerson,
  type ShareState,
} from "../sharing-rules";

/** Sharing a conversation inside the company entered. The backend decides again whose it is and who may read it. */

type Failed = { ok?: false; view: ErrorView };

const FORBIDDEN: ErrorView = { kind: "forbidden" };
const INVALID: ErrorView = { kind: "refused" };

const conversationId = z.string().regex(CONVERSATION_ID);

/** Who may use the sharing here: the module `ai`, a company and the permission of the AI. */
async function sharer(permission: string) {
  const access = await requireContext();
  const { context } = access;
  return hasModule(context, "ai") && context.organization !== null && can(context, permission)
    ? access
    : null;
}

/** Who reads one of my conversations, read when the window opens. */
export async function shareStateAction(
  id: unknown,
): Promise<{ ok: true; share: ShareState } | Failed> {
  const access = await sharer("ai.get_by_id");
  if (access === null) return { view: FORBIDDEN };
  const parsed = conversationId.safeParse(id);
  if (!parsed.success) return { view: INVALID };
  const result = await getShare(access.session, parsed.data);
  return result.ok ? { ok: true, share: result.value } : { view: errorViewOf(result.error) };
}

const shareSchema = z.object({
  audience: z.enum(SHARE_AUDIENCES),
  userIds: z.array(z.string().min(1).max(100)).max(SHARE_MAX_PEOPLE),
});

/** Who reads one of my conversations from now on. */
export async function saveShareAction(
  id: unknown,
  share: unknown,
): Promise<{ ok: true; share: ShareState } | Failed> {
  const access = await sharer("ai.update");
  if (access === null) return { view: FORBIDDEN };
  const parsedId = conversationId.safeParse(id);
  const parsed = shareSchema.safeParse(share);
  if (!parsedId.success || !parsed.success) return { view: INVALID };
  const result = await putShare(access.session, parsedId.data, parsed.data);
  return result.ok ? { ok: true, share: result.value } : { view: errorViewOf(result.error) };
}

/** The people of the company to choose from, by name (never me, nor somebody suspended). */
export async function findPeopleAction(
  query: unknown,
): Promise<{ ok: true; people: SharePerson[] } | Failed> {
  const access = await sharer("ai.update");
  if (access === null) return { view: FORBIDDEN };
  const parsed = z.string().trim().max(100).safeParse(query);
  if (!parsed.success) return { view: INVALID };
  const result = await findPeople(access.session, parsed.data);
  return result.ok ? { ok: true, people: result.value } : { view: errorViewOf(result.error) };
}

/** The next conversations shared with me ("See more"). */
export async function sharedAction(
  page: unknown,
): Promise<{ ok: true; page: SharedPage } | Failed> {
  const access = await sharer("ai.get_all");
  if (access === null) return { view: FORBIDDEN };
  const parsed = z.number().int().min(1).max(10_000).safeParse(page);
  if (!parsed.success) return { view: INVALID };
  const result = await listShared(access.session, parsed.data);
  return result.ok ? { ok: true, page: result.value } : { view: errorViewOf(result.error) };
}

/** "Continue in my copy": a conversation of mine with the messages of the one shared with me. It is free. */
export async function copyConversationAction(
  id: unknown,
): Promise<{ ok: true; id: string } | Failed> {
  const access = await sharer("ai.create");
  if (access === null) return { view: FORBIDDEN };
  const parsed = conversationId.safeParse(id);
  if (!parsed.success) return { view: INVALID };
  const result = await copyConversation(access.session, parsed.data);
  return result.ok ? { ok: true, id: result.value } : { view: errorViewOf(result.error) };
}
