import "server-only";
import { z } from "zod";
import { envelope, listEnvelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import {
  SHARE_AUDIENCES,
  SHARED_PAGE,
  type SharedPage,
  type SharePerson,
  type ShareState,
} from "../sharing-rules";

/**
 * Sharing a conversation inside the company (backend 3.1.11): who reads one of mine, the ones others share with me, and
 * my own copy of one. Only its owner shares it; the backend answers 404 to anybody else, 403 (`not_in_plan`) when the
 * plan does not include it (except to stop sharing, 3.2.3), and 400 when one of the people is not an active member.
 */

const pathOf = (conversationId: string) =>
  `/ai/conversations/${encodeURIComponent(conversationId)}`;

const sharedWire = z.object({
  id: z.string(),
  title: z.string(),
  owner: z.object({ name: z.string().nullish() }).nullish(),
});

/** `GET /ai/conversations/shared`: the conversations of others that I may read, the last shared first. */
export async function listShared(
  session: SessionData,
  page = 1,
): Promise<Result<SharedPage, ApiError>> {
  const result = await tenshi().request({
    path: "/ai/conversations/shared",
    query: { page, size: SHARED_PAGE },
    accessToken: session.at,
    schema: listEnvelope(sharedWire),
  });
  if (!result.ok) return result;
  const rows = result.value.data.map((wire) => ({
    id: wire.id,
    title: wire.title,
    owner: ownerName(wire.owner),
  }));
  return ok({ rows, total: result.value.pagination?.total ?? rows.length });
}

/** The name of who shares, or `null` when the backend has none. */
export const ownerName = (owner: { name?: string | null | undefined } | null | undefined) =>
  owner?.name === undefined || owner.name === null || owner.name.trim() === "" ? null : owner.name;

const stateWire = z.object({
  audience: z.enum(SHARE_AUDIENCES),
  people: z.array(z.object({ id: z.string(), name: z.string() })),
});

/** `GET /ai/conversations/{id}/share`: who reads one of my conversations. */
export async function getShare(
  session: SessionData,
  conversationId: string,
): Promise<Result<ShareState, ApiError>> {
  const result = await tenshi().request({
    path: `${pathOf(conversationId)}/share`,
    accessToken: session.at,
    schema: envelope(stateWire),
  });
  return result.ok ? ok(result.value.data) : result;
}

/**
 * `GET /ai/conversations/people` (3.2.3): the people of the company to choose from, only by their names, so every member
 * may choose (at most `PEOPLE_FOUND_MAX`; never me).
 */
export async function findPeople(
  session: SessionData,
  query: string,
): Promise<Result<SharePerson[], ApiError>> {
  const result = await tenshi().request({
    path: "/ai/conversations/people",
    ...(query === "" ? {} : { query: { q: query } }),
    accessToken: session.at,
    schema: envelope(z.array(z.object({ id: z.string(), name: z.string() }))),
  });
  return result.ok ? ok(result.value.data) : result;
}

/**
 * `PUT /ai/conversations/{id}/share`: who reads it from now on (`none`: only me again). The people added by name get a
 * notice in the app and by email.
 */
export async function putShare(
  session: SessionData,
  conversationId: string,
  { audience, userIds }: { audience: ShareState["audience"]; userIds: readonly string[] },
): Promise<Result<ShareState, ApiError>> {
  const result = await tenshi().request({
    method: "PUT",
    path: `${pathOf(conversationId)}/share`,
    accessToken: session.at,
    // The backend refuses a list of people next to another audience
    body: audience === "people" ? { audience, user_ids: userIds } : { audience },
    schema: envelope(stateWire),
  });
  return result.ok ? ok(result.value.data) : result;
}

/** `POST /ai/conversations/{id}/copy`: a new conversation of mine with its messages (free). Answers its id. */
export async function copyConversation(
  session: SessionData,
  conversationId: string,
): Promise<Result<string, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: `${pathOf(conversationId)}/copy`,
    accessToken: session.at,
    schema: envelope(z.object({ id: z.string() })),
  });
  return result.ok ? ok(result.value.data.id) : result;
}
