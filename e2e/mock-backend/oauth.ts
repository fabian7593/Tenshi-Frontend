import { randomBytes } from "node:crypto";
import type { Reply } from "./platform";

/**
 * The social login of the mock backend, with the rules of Tenshi 2.1 (ADR 0023): the login is tied to the browser by
 * `client_state`, a link is confirmed by the session that started it, one account per provider, and every refusal
 * carries a stable `data.reason` (the `info` is a text the web must never show). Test-only.
 */

/** Providers the mock lists in `GET /app/capabilities`; `keycloak` is one a project registered (no icon of its own). */
export const OAUTH_PROVIDERS = ["github", "google", "keycloak"];

const CLIENT_STATE = /^[A-Za-z0-9._~-]{16,128}$/;
const INTERNAL_INFO = "INTERNAL-ONLY oauth detail";

const envelope = (status: number, message: string, data: unknown) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info: INTERNAL_INFO,
});
const reason = (status: number, code: string): Reply => ({
  status,
  body: envelope(status, status === 401 ? "Unauthorized" : "Refused", { reason: code }),
});

/** What the fake provider does the next time the browser reaches it (set with `POST /__oauth`). */
export interface OAuthScenario {
  /** The callback comes back with `?error=<code>`. */
  error: string | null;
  /** The account the provider signs in (a login) or the email it reports (a link). */
  user: string;
  /** The code of the login is bound to another browser's `client_state` (a code someone else started). */
  foreign: boolean;
}

const DEFAULT_SCENARIO: OAuthScenario = {
  error: null,
  user: "ana.client@example.com",
  foreign: false,
};

type Started = { provider: string; clientState: string | null; linkSid: string | null };
type Code =
  | { kind: "login"; provider: string; email: string; clientState: string | null }
  | { kind: "link"; provider: string; sid: string; email: string };

export function createOAuthMock() {
  const scenario: OAuthScenario = { ...DEFAULT_SCENARIO };
  const started = new Map<string, Started>();
  const codes = new Map<string, Code>();
  const identities = new Map<string, Map<string, string>>(); // user email -> provider -> email of the provider

  const known = (provider: string) => OAUTH_PROVIDERS.includes(provider);
  const next = (prefix: string) => `${prefix}-${randomBytes(9).toString("hex")}`;

  const begin = (provider: string, clientState: string | null, linkSid: string | null) => {
    const id = next("st");
    started.set(id, { provider, clientState, linkSid });
    return `/__provider?s=${id}`;
  };

  return {
    scenario,
    reset() {
      Object.assign(scenario, DEFAULT_SCENARIO);
      started.clear();
      codes.clear();
      identities.clear();
    },

    /** `GET /auth/oauth/{provider}/start?client_state=`: 302 to the (fake) page of the provider. */
    start(provider: string, clientState: string | null, origin: string): Reply {
      if (!known(provider)) return reason(404, "unknown_provider");
      if (clientState !== null && !CLIENT_STATE.test(clientState))
        return reason(400, "invalid_client_state");
      return {
        status: 302,
        body: null,
        headers: { location: `${origin}${begin(provider, clientState, null)}` },
      };
    },

    /** `POST /auth/oauth/{provider}/link` (JWT of session `sid`): the address the browser opens. */
    link(provider: string, sid: string, origin: string): Reply {
      if (!known(provider)) return reason(404, "unknown_provider");
      return {
        status: 200,
        body: {
          status: { id: 1, message: "Success", http_code: 200 },
          data: { authorization_url: `${origin}${begin(provider, null, sid)}` },
          info: "Link started",
        },
      };
    },

    /**
     * The page of the provider and the callback of the backend in one step: where the browser goes next (the web's
     * `/oauth/callback`), or null when the state is unknown.
     */
    callback(stateId: string, webOrigin: string): string | null {
      const state = started.get(stateId);
      if (state === undefined) return null;
      started.delete(stateId);
      const target = new URL("/oauth/callback", webOrigin);
      target.searchParams.set("provider", state.provider);
      if (scenario.error !== null) {
        target.searchParams.set("error", scenario.error);
        return target.toString();
      }
      if (state.linkSid !== null) {
        const code = next("lk");
        codes.set(code, {
          kind: "link",
          provider: state.provider,
          sid: state.linkSid,
          email: scenario.user,
        });
        target.searchParams.set("code", code);
        target.searchParams.set("mode", "link");
        return target.toString();
      }
      const code = next("lg");
      codes.set(code, {
        kind: "login",
        provider: state.provider,
        email: scenario.user,
        // A code that someone else's browser started: it is bound to a state this browser never had
        clientState: scenario.foreign ? "another-browsers-state-0000" : state.clientState,
      });
      target.searchParams.set("code", code);
      return target.toString();
    },

    /** `POST /auth/oauth/exchange { code, client_state }`: the email of the login, or the refusal. A code works once. */
    exchange(body: Record<string, unknown>): Reply | { email: string } {
      const entry = typeof body.code === "string" ? codes.get(body.code) : undefined;
      if (typeof body.code === "string") codes.delete(body.code);
      if (entry === undefined || entry.kind !== "login") return reason(401, "invalid_code");
      if (entry.clientState !== null && body.client_state !== entry.clientState)
        return reason(401, "invalid_code");
      return { email: entry.email };
    },

    /** `POST /auth/oauth/link/confirm { code }` (JWT of session `sid` of the user `email`). */
    confirm(body: Record<string, unknown>, sid: string, email: string): Reply {
      const entry = typeof body.code === "string" ? codes.get(body.code) : undefined;
      if (typeof body.code === "string") codes.delete(body.code);
      if (entry === undefined || entry.kind !== "link") return reason(401, "invalid_code");
      if (entry.sid !== sid) return reason(403, "link_session_mismatch");
      const mine = identities.get(email) ?? new Map<string, string>();
      if (mine.has(entry.provider)) return reason(409, "provider_already_linked");
      mine.set(entry.provider, entry.email);
      identities.set(email, mine);
      return {
        status: 200,
        body: {
          status: { id: 1, message: "Success", http_code: 200 },
          data: { provider: entry.provider },
          info: "Provider linked",
        },
      };
    },

    identities(email: string): Reply {
      const rows = [...(identities.get(email) ?? new Map<string, string>())].map(
        ([provider, providerEmail]) => ({
          provider,
          email: providerEmail,
          email_verified: true,
          created_date: "2026-12-01T10:00:00Z",
          last_login_at: null,
        }),
      );
      return {
        status: 200,
        body: {
          status: { id: 1, message: "Success", http_code: 200 },
          data: rows,
          info: "Get Entries Successful",
        },
      };
    },

    unlink(email: string, provider: string): Reply {
      const mine = identities.get(email);
      if (mine === undefined || !mine.delete(provider)) return reason(404, "not_linked");
      return {
        status: 200,
        body: {
          status: { id: 1, message: "Success", http_code: 200 },
          data: null,
          info: "Unlinked",
        },
      };
    },
  };
}
