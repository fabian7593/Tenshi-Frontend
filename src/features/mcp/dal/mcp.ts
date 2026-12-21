import "server-only";
import { z } from "zod";
import { getConfig } from "@/lib/config/server";
import { envelope, listEnvelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import {
  AUTH_TYPES,
  TOKEN_STATUSES,
  mcpUrlOf,
  type ConnectView,
  type ServerView,
  type TokenView,
} from "../rules";

/**
 * Step 8 of phase 4 (spec 130, 5.8 d15), module `mcp` of the backend. The keys of a person are the ones of the company of
 * the session (`/mcp/tokens`); the switch is of that company (`/mcp/organization`); the servers are of the platform
 * (`/mcp/servers`, `mcp.manage`). The backend checks every call again.
 */

const tokenWire = z.object({
  id: z.number(),
  name: z.string(),
  status: z.enum(TOKEN_STATUSES).catch("revoked"),
  expires_at: z.string(),
  last_used_at: z.string().nullish(),
  last_client: z.string().nullish(),
  created_date: z.string(),
});

const tokenOf = (wire: z.infer<typeof tokenWire>): TokenView => ({
  id: wire.id,
  name: wire.name,
  status: wire.status,
  expiresAt: wire.expires_at,
  lastUsedAt: wire.last_used_at ?? null,
  lastClient: wire.last_client ?? null,
  createdAt: wire.created_date,
});

const connectWire = z.object({
  server_url: z.string().nullish(),
  token_days: z.number(),
  max_tokens: z.number(),
  tokens_in_use: z.number(),
  organization: z.object({ tokens_allowed: z.boolean() }).nullish(),
});

const serverWire = z.object({
  id: z.number(),
  name: z.string(),
  url: z.string(),
  description: z.string().nullish(),
  auth_type: z.enum(AUTH_TYPES).catch("none"),
  auth_header: z.string().nullish(),
  has_credentials: z.boolean(),
  tools: z.array(
    z.object({
      name: z.string(),
      approval: z.boolean(),
      synced: z.boolean(),
      description: z.string().nullish(),
    }),
  ),
  offered: z
    .array(
      z.object({
        name: z.string(),
        description: z.string().nullish(),
        refused: z.string().nullish(),
        allowed: z.boolean(),
      }),
    )
    .catch([]),
  synced_date: z.string().nullish(),
  timeout_ms: z.number(),
  is_active: z.boolean(),
});

const serverOf = (wire: z.infer<typeof serverWire>): ServerView => ({
  id: wire.id,
  name: wire.name,
  url: wire.url,
  description: wire.description ?? null,
  authType: wire.auth_type,
  authHeader: wire.auth_header ?? null,
  hasCredentials: wire.has_credentials,
  tools: wire.tools.map((tool) => ({ ...tool, description: tool.description ?? null })),
  offered: wire.offered.map((tool) => ({
    name: tool.name,
    description: tool.description ?? null,
    refused: tool.refused ?? null,
    allowed: tool.allowed,
  })),
  syncedAt: wire.synced_date ?? null,
  timeoutMs: wire.timeout_ms,
  active: wire.is_active,
});

/** `GET /mcp/connect`: the address for the assistants, the limits, and the switch of the company of the session. */
export async function getConnect(session: SessionData): Promise<Result<ConnectView, ApiError>> {
  const result = await tenshi().request({
    path: "/mcp/connect",
    accessToken: session.at,
    schema: envelope(connectWire),
  });
  if (!result.ok) return result;
  const wire = result.value.data;
  return ok({
    serverUrl: mcpUrlOf(wire.server_url ?? null, getConfig().apiUrl),
    tokenDays: wire.token_days,
    maxTokens: wire.max_tokens,
    inUse: wire.tokens_in_use,
    companyAllows: wire.organization?.tokens_allowed ?? null,
  });
}

/** `GET /mcp/tokens`: the keys of the person in the company of the session, the newest first. */
export async function getTokens(session: SessionData): Promise<Result<TokenView[], ApiError>> {
  const result = await tenshi().request({
    path: "/mcp/tokens",
    accessToken: session.at,
    schema: listEnvelope(tokenWire),
  });
  return result.ok ? ok(result.value.data.map(tokenOf)) : result;
}

/** `POST /mcp/tokens`: the new key and its secret, which no other answer has. */
export async function createToken(
  session: SessionData,
  body: { name: string; expires_at: string },
): Promise<Result<{ token: TokenView; secret: string }, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/mcp/tokens",
    accessToken: session.at,
    body,
    schema: envelope(tokenWire.extend({ token: z.string() })),
  });
  return result.ok
    ? ok({ token: tokenOf(result.value.data), secret: result.value.data.token })
    : result;
}

/** `DELETE /mcp/tokens/:id`: it stops at once. */
export async function revokeToken(
  session: SessionData,
  id: number,
): Promise<Result<null, ApiError>> {
  const result = await tenshi().request({
    method: "DELETE",
    path: `/mcp/tokens/${id}`,
    accessToken: session.at,
  });
  return result.ok ? ok(null) : result;
}

const switchWire = z.object({ tokens_allowed: z.boolean() });

/** `GET /mcp/organization`: may the people of the company of the session connect their own AI? */
export async function getCompanySwitch(session: SessionData): Promise<Result<boolean, ApiError>> {
  const result = await tenshi().request({
    path: "/mcp/organization",
    accessToken: session.at,
    schema: envelope(switchWire),
  });
  return result.ok ? ok(result.value.data.tokens_allowed) : result;
}

/** `PUT /mcp/organization`: off stops every key made in the company at once; on again, they work again. */
export async function setCompanySwitch(
  session: SessionData,
  allowed: boolean,
): Promise<Result<boolean, ApiError>> {
  const result = await tenshi().request({
    method: "PUT",
    path: "/mcp/organization",
    accessToken: session.at,
    body: { tokens_allowed: allowed },
    schema: envelope(switchWire),
  });
  return result.ok ? ok(result.value.data.tokens_allowed) : result;
}

/** The most servers one page shows: a platform has a few. */
const SERVERS_PAGE = 100;

/** `GET /mcp/servers`. */
export async function getServers(session: SessionData): Promise<Result<ServerView[], ApiError>> {
  const result = await tenshi().request({
    path: `/mcp/servers?page=1&size=${SERVERS_PAGE}`,
    accessToken: session.at,
    schema: listEnvelope(serverWire),
  });
  return result.ok ? ok(result.value.data.map(serverOf)) : result;
}

/** The fields a server is saved with (only the ones sent change). */
export interface ServerBody {
  name?: string;
  url?: string;
  description?: string | null;
  auth_type?: string;
  auth_header?: string | null;
  credentials?: string | null;
  tools?: { name: string; approval: boolean }[];
  is_active?: boolean;
}

/** `POST /mcp/servers`, or `PUT /mcp/servers/:id`. */
export async function saveServer(
  session: SessionData,
  id: number | null,
  body: ServerBody,
): Promise<Result<ServerView, ApiError>> {
  const result = await tenshi().request({
    method: id === null ? "POST" : "PUT",
    path: id === null ? "/mcp/servers" : `/mcp/servers/${id}`,
    accessToken: session.at,
    body,
    schema: envelope(serverWire),
  });
  return result.ok ? ok(serverOf(result.value.data)) : result;
}

/** `POST /mcp/servers/:id/sync`: asks the server its tools again; only the allowed ones it still offers reach the agents. */
export async function syncServer(
  session: SessionData,
  id: number,
): Promise<Result<ServerView, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: `/mcp/servers/${id}/sync`,
    accessToken: session.at,
    schema: envelope(z.object({ server: serverWire })),
  });
  return result.ok ? ok(serverOf(result.value.data.server)) : result;
}

/** `DELETE /mcp/servers/:id`: the agents stop using its tools at once. */
export async function removeServer(
  session: SessionData,
  id: number,
): Promise<Result<null, ApiError>> {
  const result = await tenshi().request({
    method: "DELETE",
    path: `/mcp/servers/${id}`,
    accessToken: session.at,
  });
  return result.ok ? ok(null) : result;
}
