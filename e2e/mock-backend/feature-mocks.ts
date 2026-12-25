import type { Reply } from "./platform";
import type { MockUser } from "./users";
import { createModulesMock } from "./modules";
import { createWebhooksMock } from "./webhooks";
import { createAiMemoryMock } from "./ai-memory";
import { createCustomerChatMock } from "./customer-chat";
import { createUploadsMock } from "./uploads";
import { createImportsMock } from "./imports";
import { createJobsMock } from "./jobs";
import { createEmailMock } from "./email";
import { createSystemMock } from "./system";
import { createListsMock } from "./lists";
import { createMcpMock } from "./mcp";
import { createLeadsMock } from "./leads";

/**
 * Phase 4 (spec 130): each feature of the phase keeps its part of the mock backend in its own file and plugs in here,
 * so two features never edit the same file. `server.ts` asks every one of them, in this order. Test-only.
 */

/** A call to the mock, as `server.ts` builds it. */
export interface FeatureMockCall {
  method: string;
  path: string;
  query: URLSearchParams;
  body: Record<string, unknown>;
  raw?: Buffer;
  contentType?: string;
  headers: Record<string, string | string[] | undefined>;
}

/** Who calls, for a route that needs a session. */
export interface FeatureMockContext {
  user: MockUser;
  /** The company the person works in now (null: none, or a SaaS without companies). */
  organizationId: string | null;
  /** The role of the person in that company (null outside one). */
  role: string | null;
  /** A permission the person holds where they are now (the company's, or the platform's). */
  can: (permission: string) => boolean;
}

export interface FeatureMock {
  /** `POST /__<control>`: what a test turns on or changes. Off by default, so the other suites see the app without it. */
  control: string;
  setup: (body: Record<string, unknown>) => unknown;
  /** `POST /__reset`. */
  reset: () => void;
  /** The modules this feature adds to `/me/context` now. */
  modules: () => string[];
  /** `GET /app/capabilities` fails: the backend does not say what it offers at this moment. */
  silent?: () => boolean;
  /** Modules a test turned off: `/me/context` leaves them out, whoever added them (the test of the switches). */
  hides?: () => string[];
  /** The permissions this feature adds to the person in `/me/context`. */
  permissions: (
    user: MockUser,
    organizationId: string | null,
  ) => { key: string; scope: "all" | "own" }[];
  /** Routes that need no session (a public door); null when the call is not one of them. */
  publicRoute?: (call: FeatureMockCall) => Reply | null;
  /** Its routes; null when the call is not one of them. */
  route: (call: FeatureMockCall, context: FeatureMockContext) => Reply | null;
}

/** Every feature mock of phase 4, built once per mock backend. */
export function createFeatureMocks(): FeatureMock[] {
  return [
    createModulesMock(),
    createWebhooksMock(),
    createAiMemoryMock(),
    createCustomerChatMock(),
    createUploadsMock(),
    createImportsMock(),
    createJobsMock(),
    createEmailMock(),
    createSystemMock(),
    createListsMock(),
    createMcpMock(),
    createLeadsMock(),
  ];
}

/** A mock that does nothing yet: the starting point of each file. */
export function emptyFeatureMock(control: string): FeatureMock {
  return {
    control,
    setup: () => ({ ok: true }),
    reset: () => undefined,
    modules: () => [],
    permissions: () => [],
    route: () => null,
  };
}
