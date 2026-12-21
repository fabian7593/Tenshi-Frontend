import { emptyFeatureMock, type FeatureMock } from "./feature-mocks";
import type { Reply } from "./platform";

/**
 * Phase 4 (spec 130, step 1): `GET /app/modules` for the super admin, and the switches of the test of the switches.
 * `POST /__modules` with `{ on: true }` gives `module.read` to the super admin; `{ hide: ["audit"] }` turns modules off
 * in `/me/context` (the menu and the pages must forget them). Test-only.
 */

interface MockModule {
  name: string;
  description: string;
  core: boolean;
  state: "on" | "off" | "needs_restart" | "not_in_mode";
  depends_on: string[];
  has_data: boolean;
  since: string | null;
}

const LIST: MockModule[] = [
  {
    name: "users",
    description: "Accounts",
    core: true,
    state: "on",
    depends_on: [],
    has_data: true,
    since: "2026-12-01T15:00:00.000Z",
  },
  {
    name: "config",
    description: "Settings",
    core: true,
    state: "on",
    depends_on: [],
    has_data: true,
    since: "2026-12-01T15:00:00.000Z",
  },
  {
    name: "webhooks",
    description: "Signed notices",
    core: false,
    state: "on",
    depends_on: ["queue"],
    has_data: true,
    since: "2026-12-02T10:00:00.000Z",
  },
  {
    name: "queue",
    description: "Background work",
    core: false,
    state: "on",
    depends_on: [],
    has_data: true,
    since: "2026-12-01T15:00:00.000Z",
  },
  {
    name: "schedules",
    description: "Scheduled work",
    core: false,
    state: "needs_restart",
    depends_on: ["ai", "queue"],
    has_data: false,
    since: "2026-12-18T09:00:00.000Z",
  },
  {
    name: "mcp",
    description: "MCP server and clients",
    core: false,
    state: "off",
    depends_on: [],
    has_data: true,
    since: "2026-12-10T09:30:00.000Z",
  },
  {
    name: "organizations",
    description: "Companies",
    core: false,
    state: "not_in_mode",
    depends_on: [],
    has_data: false,
    since: null,
  },
  {
    name: "orders",
    description: "The orders of the shop",
    core: false,
    state: "off",
    depends_on: [],
    has_data: false,
    since: null,
  },
];

const reply = (status: number, data: unknown): Reply => ({
  status,
  body: {
    status: {
      id: status === 200 ? 1 : status,
      message: status === 200 ? "Success" : "Refused",
      http_code: status,
    },
    data,
    info: status === 200 ? "Success" : "INTERNAL-ONLY modules",
  },
});

export function createModulesMock(): FeatureMock {
  let on = false;
  let hidden: string[] = [];
  return {
    ...emptyFeatureMock("modules"),
    setup: (body) => {
      if (typeof body.on === "boolean") on = body.on;
      if (Array.isArray(body.hide))
        hidden = body.hide.filter((name): name is string => typeof name === "string");
      return { on, hidden };
    },
    reset: () => {
      on = false;
      hidden = [];
    },
    hides: () => hidden,
    permissions: (user) =>
      on && user.role.system_key === "super_admin"
        ? [{ key: "module.read", scope: "all" as const }]
        : [],
    route: (call, context) => {
      if (call.method !== "GET" || call.path !== "/app/modules") return null;
      if (!on) return reply(404, null);
      if (!context.can("module.read")) {
        return reply(403, null);
      }
      return reply(200, { modules: LIST });
    },
  };
}
