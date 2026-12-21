import type { NavEntry } from "@/lib/session";

/** "Connect your AI" of each person: a tab of their account. */
export const CONNECT_AI_HREF = "/account/connect-ai";
/** The switch of a company (its owner and admins): a tab of the company page, in its Integrations. */
export const ORG_CONNECT_AI_HREF = "/org/connect-ai";
/** The MCP servers the agents of the app may use: the Integrations of the platform. */
export const AI_TOOLS_HREF = "/platform/ai-tools";

/**
 * Step 8 of phase 4 (spec 130, 5.8 d15). Everything needs the backend module `mcp` (off by default). The backend checks
 * each call again: `mcp.connect` for the keys of a person, `mcp.organization` for the switch of the company of the
 * session, `mcp.manage` for the servers.
 */
export const mcpNav: NavEntry[] = [
  {
    id: "account.connect-ai",
    area: "account",
    labelKey: "mcp.nav.account",
    icon: "plug",
    href: CONNECT_AI_HREF,
    module: "mcp",
    requires: { anyOf: ["mcp.connect"] },
    order: 60,
    mobile: "more",
    parent: "account.home",
  },
  {
    id: "org.connect-ai",
    area: "org",
    group: "integrations",
    labelKey: "mcp.nav.company",
    icon: "plug",
    href: ORG_CONNECT_AI_HREF,
    module: "mcp",
    requires: { anyOf: ["mcp.organization"] },
    // Only a company has a switch: an app without companies has none
    visible: (context) => context.tenancy === "multi" && context.organization !== null,
    order: 81,
    mobile: "more",
    parent: "org.home",
  },
  {
    id: "platform.mcp",
    area: "platform",
    group: "integrations",
    labelKey: "mcp.nav.tools",
    icon: "server",
    href: AI_TOOLS_HREF,
    module: "mcp",
    requires: { anyOf: ["mcp.manage"] },
    order: 91,
    mobile: "more",
  },
];
