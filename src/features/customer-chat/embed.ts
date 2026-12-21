import "server-only";
import { getPublicChat } from "./dal/visitor";
import { keyOfPath, WIDGET_PATH } from "./rules";

/**
 * The headers of the pages of the chat for the customers (spec 130, 5.10), for the proxy. The script of a website is
 * loaded by other websites (`Cross-Origin-Resource-Policy: cross-origin`); the page of a chat may be framed only by the
 * websites its company listed (`frame-ancestors`). Every other address keeps the strict headers.
 */

export interface EmbedPolicy {
  frameAncestors: readonly string[] | null;
  crossOrigin: boolean;
}

/** How long the websites of a chat are kept before asking again: a change made in another server shows in a minute. */
const KEEP_MS = 60_000;
/** A chat with no websites (or closed) is asked again soon: its company is probably setting it up right now. */
const KEEP_EMPTY_MS = 5_000;
const MAX_KEPT = 1000;

interface KeptChat {
  origins: readonly string[];
  until: number;
}
type Kept = Map<string, KeptChat>;
// The proxy and the actions are built apart: they share the process, not the variables of a module
const MEMORY = Symbol.for("tenshi-web.chat-embeds");
const shared = globalThis as typeof globalThis & { [MEMORY]?: Kept };
const kept: Kept = (shared[MEMORY] ??= new Map<string, KeptChat>());

/** The websites of the chat of [key]; none when the key is not an open chat (or the backend does not answer). */
async function websitesOf(key: string, clientIp: string | undefined): Promise<readonly string[]> {
  const now = Date.now();
  const known = kept.get(key);
  if (known !== undefined && known.until > now) return known.origins;
  const chat = await getPublicChat(key, clientIp);
  // A failing backend is not kept: the next request asks again
  if (!chat.ok)
    return chat.error.kind === "http" && chat.error.status === 404 ? remember(key, [], now) : [];
  return remember(key, chat.value.origins, now);
}

function remember(key: string, origins: readonly string[], now: number): readonly string[] {
  if (kept.size >= MAX_KEPT) kept.delete(kept.keys().next().value ?? "");
  kept.set(key, { origins, until: now + (origins.length === 0 ? KEEP_EMPTY_MS : KEEP_MS) });
  return origins;
}

/** The company saved its chat: its websites count from the next visit, not from the next minute. */
export function forgetEmbed(key: string | null): void {
  if (key !== null) kept.delete(key);
}

/** For tests. */
export function forgetEmbedsForTests(): void {
  kept.clear();
}

/** The policy of [pathname], or null for an address that is not of the chat. */
export async function embedPolicyOf(request: {
  pathname: string;
  method: string;
  clientIp: string | undefined;
}): Promise<EmbedPolicy | null> {
  if (request.pathname === WIDGET_PATH) return { frameAncestors: null, crossOrigin: true };
  const key = keyOfPath(request.pathname);
  // Only the page itself is framed; its questions (Server Actions) are not documents
  if (key === null || (request.method !== "GET" && request.method !== "HEAD")) return null;
  return { frameAncestors: await websitesOf(key, request.clientIp), crossOrigin: false };
}
