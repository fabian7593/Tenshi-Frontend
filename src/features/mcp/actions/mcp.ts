"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { can, hasModule } from "@/lib/session";
import type { SessionData } from "@/lib/session/payload";
import { requireContext } from "@/features/auth/server";
import {
  createToken,
  removeServer,
  revokeToken,
  saveServer,
  setCompanySwitch,
  syncServer,
  type ServerBody,
} from "../dal/mcp";
import { AI_TOOLS_HREF, CONNECT_AI_HREF, ORG_CONNECT_AI_HREF } from "../nav";
import { AUTH_TYPES, SERVER_NAME, type ServerView, type TokenView } from "../rules";

/** What an action answers: its value, or why not (codes only: the browser writes the text). */
export type Answer<T = null> = { ok: true; value: T } | { ok?: false; view: ErrorView };

const FORBIDDEN = { view: { kind: "forbidden" } } as const;
const INVALID = { view: { kind: "refused" } } as const;

type Failure = Parameters<typeof errorViewOf>[0];
/** What a call of the dal answers. */
type Called<T> = { ok: true; value: T } | { ok: false; error: Failure };

/** Runs [work] for who holds [permission] where they are now, with the module on. */
async function asHolder<T>(
  permission: string,
  work: (session: SessionData) => Promise<Called<T>>,
): Promise<Answer<T>> {
  const { session, context } = await requireContext();
  if (!hasModule(context, "mcp") || !can(context, permission)) return FORBIDDEN;
  const result = await work(session);
  return result.ok ? { ok: true, value: result.value } : { view: errorViewOf(result.error) };
}

const id = z.number().int().positive();
const tokenSchema = z
  .object({ name: z.string().trim().min(1).max(100), expires_at: z.iso.datetime() })
  .strict();

/** A new key of the person in the company of the session; its secret comes back only here. */
export async function createTokenAction(
  body: unknown,
): Promise<Answer<{ token: TokenView; secret: string }>> {
  const parsed = tokenSchema.safeParse(body);
  if (!parsed.success) return INVALID;
  const answer = await asHolder("mcp.connect", (session) => createToken(session, parsed.data));
  if (answer.ok === true) revalidatePath(CONNECT_AI_HREF);
  return answer;
}

/** Revokes one key of the person: the assistant that uses it stops at once. */
export async function revokeTokenAction(tokenId: unknown): Promise<Answer> {
  const parsed = id.safeParse(tokenId);
  if (!parsed.success) return INVALID;
  const answer = await asHolder("mcp.connect", (session) => revokeToken(session, parsed.data));
  if (answer.ok === true) revalidatePath(CONNECT_AI_HREF);
  return answer;
}

/** The switch of the company of the session (its owner and admins). */
export async function setCompanySwitchAction(allowed: unknown): Promise<Answer<boolean>> {
  const parsed = z.boolean().safeParse(allowed);
  if (!parsed.success) return INVALID;
  const answer = await asHolder("mcp.organization", (session) =>
    setCompanySwitch(session, parsed.data),
  );
  if (answer.ok === true) {
    revalidatePath(ORG_CONNECT_AI_HREF);
    revalidatePath(CONNECT_AI_HREF);
  }
  return answer;
}

const text = (max: number) => z.string().trim().max(max);
const serverSchema = z
  .object({
    name: z.string().regex(SERVER_NAME),
    url: text(2000).min(1),
    description: text(2000).nullable(),
    auth_type: z.enum(AUTH_TYPES),
    auth_header: text(100).nullable(),
    credentials: z.string().min(1).max(4000).nullable(),
  })
  .partial()
  .strict();
const toolsSchema = z
  .array(z.object({ name: z.string().min(1).max(64), approval: z.boolean() }).strict())
  .max(100);

/** Who manages the servers asks for each change, and the page is drawn again. */
async function forServers<T>(
  work: (session: SessionData) => Promise<Called<T>>,
): Promise<Answer<T>> {
  const answer = await asHolder("mcp.manage", work);
  if (answer.ok === true) revalidatePath(AI_TOOLS_HREF);
  return answer;
}

/**
 * Adds a server ([serverId] null) or changes its address, description or key, and checks its tools right after: the
 * super admin then chooses among the ones it offers. A server added but not reached is kept, and says so.
 */
export async function saveServerAction(
  serverId: unknown,
  body: unknown,
): Promise<Answer<{ server: ServerView; checked: boolean }>> {
  const parsed = serverSchema.safeParse(body);
  const which = serverId === null ? null : id.safeParse(serverId);
  if (!parsed.success || (which !== null && !which.success)) return INVALID;
  if (which === null && (parsed.data.name === undefined || parsed.data.url === undefined))
    return INVALID;
  const values: ServerBody = parsed.data;
  return forServers(async (session) => {
    const saved = await saveServer(session, which === null ? null : which.data, values);
    if (!saved.ok) return saved;
    const synced = await syncServer(session, saved.value.id);
    return {
      ok: true as const,
      value: synced.ok
        ? { server: synced.value, checked: true }
        : { server: saved.value, checked: false },
    };
  });
}

/** Keeps the tools the agents may call (and which ones ask a person first), then checks the server so they are offered. */
export async function chooseToolsAction(
  serverId: unknown,
  tools: unknown,
): Promise<Answer<ServerView>> {
  const which = id.safeParse(serverId);
  const chosen = toolsSchema.safeParse(tools);
  if (!which.success || !chosen.success) return INVALID;
  return forServers(async (session) => {
    const saved = await saveServer(session, which.data, { tools: chosen.data });
    if (!saved.ok) return saved;
    return syncServer(session, which.data);
  });
}

/** Asks the server its tools again. */
export async function syncServerAction(serverId: unknown): Promise<Answer<ServerView>> {
  const which = id.safeParse(serverId);
  if (!which.success) return INVALID;
  return forServers((session) => syncServer(session, which.data));
}

/** Turns a server on or off for the agents. */
export async function turnServerAction(
  serverId: unknown,
  active: unknown,
): Promise<Answer<ServerView>> {
  const which = id.safeParse(serverId);
  const on = z.boolean().safeParse(active);
  if (!which.success || !on.success) return INVALID;
  return forServers((session) => saveServer(session, which.data, { is_active: on.data }));
}

/** Removes a server: the agents stop using its tools at once. */
export async function removeServerAction(serverId: unknown): Promise<Answer> {
  const which = id.safeParse(serverId);
  if (!which.success) return INVALID;
  return forServers((session) => removeServer(session, which.data));
}
