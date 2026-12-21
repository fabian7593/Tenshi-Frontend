/**
 * The rules of "Connect your AI" and "AI tools" (spec 130, 5.8 d15), without React and without the network: the end date
 * of a key, the blocks a person pastes into each assistant, the friendly name of where a key was last used, and the
 * choice of the tools of a server. The backend checks all of it again.
 */

export const TOKEN_STATUSES = ["active", "expired", "revoked"] as const;
export type TokenStatus = (typeof TOKEN_STATUSES)[number];

/** One key of a person (`GET /mcp/tokens`), never its secret. */
export interface TokenView {
  id: number;
  name: string;
  status: TokenStatus;
  expiresAt: string;
  lastUsedAt: string | null;
  /** The name its assistant gave when it connected (`claude-ai`), or null. */
  lastClient: string | null;
  createdAt: string;
}

/** What the screen of a person needs (`GET /mcp/connect`). */
export interface ConnectView {
  /** The address the assistants use. */
  serverUrl: string;
  tokenDays: number;
  maxTokens: number;
  inUse: number;
  /** The switch of the company of the session; null outside a company. */
  companyAllows: boolean | null;
}

export const AUTH_TYPES = ["none", "bearer", "header"] as const;
export type AuthType = (typeof AUTH_TYPES)[number];

/** A tool the agents may call. `synced`: the last check of the server saw it (only those reach the agents). */
export interface AllowedTool {
  name: string;
  approval: boolean;
  synced: boolean;
  description: string | null;
}

/** A tool the server offered at its last check. `refused`: why it can never be allowed (English, for "Technical details"). */
export interface OfferedTool {
  name: string;
  description: string | null;
  refused: string | null;
  allowed: boolean;
}

/** An external MCP server of the platform (`GET /mcp/servers`); its secret is never answered. */
export interface ServerView {
  id: number;
  name: string;
  url: string;
  description: string | null;
  authType: AuthType;
  authHeader: string | null;
  hasCredentials: boolean;
  tools: AllowedTool[];
  offered: OfferedTool[];
  syncedAt: string | null;
  timeoutMs: number;
  active: boolean;
}

const DAY = 86_400_000;
/** The end of the chosen day stays this much before the most the backend accepts, for the clocks that differ. */
const MARGIN = 60_000;
/** The end date a new key gets when the person does not change it. */
const DEFAULT_DAYS = 30;

const two = (value: number) => String(value).padStart(2, "0");

/** `YYYY-MM-DD` of [date] on the clock of the browser. */
export function dayOf(date: Date): string {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** The first and the last day a key may end on. */
export function endDayLimits(now: Date, maxDays: number): { min: string; max: string } {
  return { min: dayOf(now), max: dayOf(new Date(now.getTime() + maxDays * DAY)) };
}

/** The end date offered first: 30 days, or less when the app allows less. */
export function defaultEndDay(now: Date, maxDays: number): string {
  return dayOf(new Date(now.getTime() + Math.min(DEFAULT_DAYS, maxDays) * DAY));
}

/**
 * The moment a key chosen to end on [day] ends: the end of that day on the clock of the person, never more than the app
 * allows. Null when the day is not a day, is in the past, or is too far.
 */
export function expiresAtOf(day: string, now: Date, maxDays: number): string | null {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (parts === null) return null;
  const end = new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]), 23, 59, 59);
  if (Number.isNaN(end.getTime()) || dayOf(end) !== day) return null;
  if (end.getTime() <= now.getTime() || day > endDayLimits(now, maxDays).max) return null;
  const latest = now.getTime() + maxDays * DAY - MARGIN;
  return new Date(Math.min(end.getTime(), latest)).toISOString();
}

/** The address of the server of the app for the assistants: the one the backend says, else the API the web calls. */
export function mcpUrlOf(serverUrl: string | null, apiUrl: string): string {
  return serverUrl ?? `${apiUrl.replace(/\/+$/, "")}/mcp`;
}

const COMMON_LABELS = new Set(["api", "www", "app", "mcp", "backend"]);

/** The short name the assistants show for this app (`acme` for `https://api.acme.com/mcp`). */
export function serverLabelOf(url: string): string {
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return "my-app";
  }
  const labels = host.split(".").filter((label) => label !== "");
  const named = labels.length > 1 ? labels.slice(0, -1) : labels;
  const first = named.find((label) => !COMMON_LABELS.has(label)) ?? named[0] ?? "";
  const slug = first.replace(/[^a-z0-9-]/g, "").replace(/^-+|-+$/g, "");
  return slug === "" || /^\d+$/.test(slug) ? "my-app" : slug.slice(0, 30);
}

/** The block each assistant needs, with the key inside. */
export interface PasteBlocks {
  claude: string;
  cursor: string;
  openai: string;
}

/**
 * The blocks to paste. Claude Desktop starts a small helper (`mcp-remote`) that sends the key in a header; Cursor reads
 * the address and the header itself; the ChatGPT app only takes OAuth today, so its block is for the OpenAI API.
 */
export function pasteBlocksOf(url: string, token: string, label: string): PasteBlocks {
  const bearer = `Bearer ${token}`;
  const json = (value: unknown) => JSON.stringify(value, null, 2);
  return {
    claude: json({
      mcpServers: {
        [label]: {
          command: "npx",
          args: ["-y", "mcp-remote", url, "--header", "Authorization:${AUTH_HEADER}"],
          env: { AUTH_HEADER: bearer },
        },
      },
    }),
    cursor: json({ mcpServers: { [label]: { url, headers: { Authorization: bearer } } } }),
    openai: json({
      type: "mcp",
      server_label: label,
      server_url: url,
      headers: { Authorization: bearer },
      require_approval: "always",
    }),
  };
}

const KNOWN_CLIENTS: readonly [RegExp, string][] = [
  [/claude/i, "Claude"],
  [/cursor/i, "Cursor"],
  [/chatgpt|openai/i, "ChatGPT"],
  [/windsurf|codeium/i, "Windsurf"],
  [/copilot|vscode|visual studio code/i, "VS Code"],
  [/zed/i, "Zed"],
  [/inspector/i, "MCP Inspector"],
];

/** How a person reads where a key was last used: the product, else the name the assistant gave. */
export function clientLabelOf(client: string | null): string | null {
  if (client === null || client.trim() === "") return null;
  const known = KNOWN_CLIENTS.find(([pattern]) => pattern.test(client));
  return known === undefined ? client.trim().slice(0, 60) : known[1];
}

/** Keys that still count toward the limit of the person. */
export const usableCount = (tokens: readonly TokenView[]): number =>
  tokens.filter((token) => token.status === "active").length;

/** The name of a server: lowercase letters, digits and `_`, starting with a letter, at most 20 (it never changes). */
export const SERVER_NAME = /^[a-z][a-z0-9_]{0,19}$/;

/** A name typed by the super admin, turned into a name the backend accepts (`Our docs` → `our_docs`). */
export function serverNameOf(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^[^a-z]+/, "")
    .replace(/_+/g, "_")
    .slice(0, 20)
    .replace(/_+$/, "");
}

/** An address the backend may accept: http or https, absolute, without a user or a password. */
export function isServerUrl(text: string): boolean {
  try {
    const url = new URL(text.trim());
    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      url.username === "" &&
      url.password === ""
    );
  } catch {
    return false;
  }
}

/** The headers the protocol itself uses (the same list as the backend). */
const RESERVED_HEADERS = [
  "content-type",
  "accept",
  "content-length",
  "host",
  "mcp-protocol-version",
  "mcp-session-id",
  "idempotency-key",
];

/** The name of a header for the key (letters, digits and `-`), not one the protocol uses. */
export function isHeaderName(text: string): boolean {
  const name = text.trim();
  return /^[A-Za-z0-9-]{1,100}$/.test(name) && !RESERVED_HEADERS.includes(name.toLowerCase());
}

/** One line of the choice of the tools of a server. */
export interface ToolChoice {
  name: string;
  description: string | null;
  /** It can never be allowed (its English reason goes under "Technical details"). */
  refused: string | null;
  /** Allowed before, but the server did not offer it at its last check. */
  gone: boolean;
  allowed: boolean;
  approval: boolean;
}

/**
 * The choice as it is now: every tool the server offered, and the allowed ones it did not offer any more (kept, so saving
 * never drops one by surprise). A tool chosen for the first time asks a person first: the safe start.
 */
export function choicesOf(server: Pick<ServerView, "tools" | "offered">): ToolChoice[] {
  const allowed = new Map(server.tools.map((tool) => [tool.name, tool]));
  const offered = server.offered.map((tool) => ({
    name: tool.name,
    description: tool.description,
    refused: tool.refused,
    gone: false,
    allowed: tool.refused === null && allowed.has(tool.name),
    approval: allowed.get(tool.name)?.approval ?? true,
  }));
  const seen = new Set(offered.map((tool) => tool.name));
  const gone = server.tools
    .filter((tool) => !seen.has(tool.name))
    .map((tool) => ({
      name: tool.name,
      description: tool.description,
      refused: null,
      gone: true,
      allowed: true,
      approval: tool.approval,
    }));
  return [...offered, ...gone];
}

/** The body of `PUT /mcp/servers/:id` for a choice: the allowed tools and whether a person approves each call. */
export function toolsBodyOf(choices: readonly ToolChoice[]): { name: string; approval: boolean }[] {
  return choices
    .filter((choice) => choice.allowed && choice.refused === null)
    .map((choice) => ({ name: choice.name, approval: choice.approval }));
}

/** How many tools reach the agents, of how many the server offers. */
export function toolCountOf(server: Pick<ServerView, "tools" | "offered">): {
  allowed: number;
  offered: number;
} {
  return {
    allowed: server.tools.filter((tool) => tool.synced).length,
    offered: server.offered.filter((tool) => tool.refused === null).length,
  };
}
