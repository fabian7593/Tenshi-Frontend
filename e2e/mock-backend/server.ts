import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { randomBytes } from "node:crypto";
import { createCompaniesMock } from "./companies";
import { createMembersMock } from "./members";
import { createOAuthMock } from "./oauth";
import { createPlatformMock, type Reply } from "./platform";
import { setCustomRoles } from "./roles";
import { findUser, TEST_CODE, TEST_PASSWORD, TEST_RECOVERY_CODE, type MockUser } from "./users";

export interface MockOptions {
  /** Value of the `x-api-key` header that the backend expects. */
  apiKey: string;
  /** Origin of the web: the fake provider of the social sign-in sends the browser back to it. */
  webOrigin?: string;
}

/** Accounts that answer a right password with a reason (backend 2.1e). */
const STATES: Record<string, { reason: string; info: string; retry?: string; status?: number }> = {
  "unconfirmed.client@example.com": { reason: "account_not_confirmed", info: "Confirm your email" },
  "locked.client@example.com": {
    reason: "account_locked",
    info: "Account locked",
    retry: "5",
    status: 401,
  },
  "suspended.client@example.com": { reason: "account_suspended", info: "Account suspended" },
};

export interface MockConfig {
  /** Seconds that an access token lives (the web renews it when it has less than 60 left). */
  accessTtl: number;
  /** Backend 2.1 behavior (a new refresh token each time) or 2.0 (the same one). */
  rotate: boolean;
  /** Simulates a backend that does not answer. */
  down: boolean;
  /** `sessions.max_per_user` of `/me/context` (0: no limit). */
  maxSessions: number;
}

export interface CallRecord {
  method: string;
  path: string;
  status: number;
  /** `x-forwarded-for` as the backend received it. */
  forwardedFor: string | null;
  hasBearer: boolean;
}

interface Session {
  sid: string;
  user: MockUser;
  org: string | null;
  revoked: boolean;
}

const envelope = (status: number, message: string, data: unknown, info: string | null = null) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info,
});

const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

/** A small stand-in for the Tenshi backend with the routes that phase 1a uses. Test-only. */
export function createMockBackend(options: MockOptions) {
  const config: MockConfig = { accessTtl: 900, rotate: true, down: false, maxSessions: 0 };
  const calls: CallRecord[] = [];
  const sessions = new Map<string, Session>(); // sid -> session
  const refreshTokens = new Map<string, { sid: string; used: boolean }>();
  const challenges = new Map<string, { user: MockUser; wrong: number }>();
  const preferences = new Map<string, Record<string, unknown>>();
  const platform = createPlatformMock();
  const companies = createCompaniesMock();
  const people = createMembersMock(companies);
  const oauth = createOAuthMock();

  const issue = (session: Session) => {
    const accessToken = `${part({ alg: "none", typ: "JWT" })}.${part({
      sub: session.user.email,
      sid: session.sid,
      org_id: session.org ?? undefined,
      exp: Math.floor(Date.now() / 1000) + config.accessTtl,
    })}.${randomBytes(6).toString("hex")}`;
    const refreshToken = `rt-${randomBytes(12).toString("hex")}`;
    refreshTokens.set(refreshToken, { sid: session.sid, used: false });
    return { accessToken, refreshToken };
  };

  const startSession = (user: MockUser, org: string | null = null): Session => {
    const session: Session = {
      sid: randomBytes(6).toString("hex"),
      user,
      org: org ?? companies.firstOrganizationOf(user.email),
      revoked: false,
    };
    sessions.set(session.sid, session);
    return session;
  };

  const sessionOf = (request: IncomingMessage): Session | null => {
    const token = /^Bearer (.+)$/.exec(request.headers.authorization ?? "")?.[1];
    const payload = token?.split(".")[1];
    if (payload === undefined) return null;
    try {
      const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
        sid: string;
        exp: number;
      };
      const session = sessions.get(claims.sid);
      if (session === undefined || session.revoked || claims.exp < Date.now() / 1000) return null;
      return session;
    } catch {
      return null;
    }
  };

  const readBody = async (request: IncomingMessage): Promise<Record<string, unknown>> => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    try {
      const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
      return typeof parsed === "object" && parsed !== null
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  };

  const contextOf = (session: Session) => {
    const organization = companies.contextOrganization(session.user.email, session.org);
    // The role and permissions are the ones of the person in the company they work in
    const effective = companies.effective(session.user, session.org);
    return {
      user: { id: session.user.email, email: session.user.email, name: session.user.name },
      role: effective.role,
      organization,
      can_create_organization: companies.canCreate(session.user),
      create_organization_denied: companies.createDenied(session.user),
      pending_invitations: companies.pendingInvitations(session.user),
      permissions: Object.entries(effective.permissions).map(([key, scope]) => ({ key, scope })),
      ui: session.user.ui,
      modules: session.user.modules,
      tenancy: session.user.tenancy,
      sessions: { max_per_user: config.maxSessions, on_limit: "close_oldest" },
      preferences: {
        locale: String(preferences.get(session.user.email)?.language ?? "en"),
        theme: String(preferences.get(session.user.email)?.theme ?? "system"),
      },
    };
  };

  const send = (response: ServerResponse, status: number, body: unknown, record?: CallRecord) => {
    if (record !== undefined) record.status = status;
    response.writeHead(status, { "content-type": "application/json" });
    response.end(JSON.stringify(body));
  };

  const unauthorized = (response: ServerResponse, record: CallRecord, info = "Unauthorized") =>
    send(response, 401, envelope(401, "Unauthorized", null, info), record);

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const url = new URL(request.url ?? "/", "http://mock.local");
    const path = url.pathname;
    const method = request.method ?? "GET";
    /** Where the browser reaches this mock: the fake provider pages are on it. */
    const origin = `http://${request.headers.host ?? "127.0.0.1"}`;

    // Control routes of the tests (not part of the Tenshi API)
    if (path === "/__calls") return send(response, 200, calls);
    if (path === "/__reset") {
      calls.length = 0;
      sessions.clear();
      refreshTokens.clear();
      challenges.clear();
      preferences.clear();
      platform.reset();
      companies.reset();
      oauth.reset();
      Object.assign(config, { accessTtl: 900, rotate: true, down: false, maxSessions: 0 });
      return send(response, 200, { ok: true });
    }
    // Sets the last paid day of a company, and schedules its closing for that day when `schedule` is true
    if (path === "/__paid_until") {
      const body = await readBody(request);
      const done = companies.setPaidUntil(
        String(body.id),
        typeof body.paid_until === "string" ? body.paid_until : null,
        body.schedule === true,
      );
      return send(response, done ? 200 : 404, { ok: done });
    }
    // Sets the plan limit of the seats of a company (`limit` null: no cap)
    if (path === "/__seats") {
      const body = await readBody(request);
      const done = companies.setSeatLimit(
        String(body.id),
        typeof body.limit === "number" ? body.limit : null,
      );
      return send(response, done ? 200 : 404, { ok: done });
    }
    // Adds `count` generated members to a company, and a member whose account was deleted when `deleted` is true
    if (path === "/__people") {
      const body = await readBody(request);
      const done = companies.addPeople(
        String(body.id),
        typeof body.count === "number" ? Math.min(200, body.count) : 0,
        body.deleted === true,
      );
      return send(response, done ? 200 : 404, { ok: done });
    }
    if (path === "/__tokens") return send(response, 200, platform.tokens());
    // The page of the fake provider and the callback of the backend, in one step: the browser ends on the web
    if (path === "/__provider") {
      const target = oauth.callback(url.searchParams.get("s") ?? "", options.webOrigin ?? "");
      if (target === null) {
        response.writeHead(404).end();
        return;
      }
      response.writeHead(302, { location: target });
      response.end();
      return;
    }
    // What the fake provider does next: an error code, the account it signs in, or a code of another browser
    if (path === "/__oauth") {
      const body = await readBody(request);
      if (typeof body.error === "string" || body.error === null) oauth.scenario.error = body.error;
      if (typeof body.user === "string") oauth.scenario.user = body.user;
      if (typeof body.foreign === "boolean") oauth.scenario.foreign = body.foreign;
      return send(response, 200, oauth.scenario);
    }
    if (path === "/__config") {
      Object.assign(config, await readBody(request));
      return send(response, 200, config);
    }
    // Turns `ORG_CUSTOM_ROLES` on or off (the roles of a company can be edited, or they are fixed)
    if (path === "/__custom_roles") {
      const body = await readBody(request);
      setCustomRoles(body.on === true);
      return send(response, 200, { ok: true, on: body.on === true });
    }

    const record: CallRecord = {
      method,
      path,
      status: 0,
      forwardedFor: (request.headers["x-forwarded-for"] as string | undefined) ?? null,
      hasBearer: request.headers.authorization?.startsWith("Bearer ") === true,
    };
    calls.push(record);

    if (config.down) {
      record.status = 503;
      request.socket.destroy();
      return;
    }
    if (request.headers["x-api-key"] !== options.apiKey) {
      return send(response, 401, envelope(401, "Unauthorized", null, "Invalid API key"), record);
    }
    const body = method === "GET" ? {} : await readBody(request);
    const call = { method, path, query: url.searchParams, body };
    const endSessionsOf = (email: string) => {
      for (const other of sessions.values()) if (other.user.email === email) other.revoked = true;
    };
    const reply = (value: Reply) => {
      const ended = value.headers?.["x-end-sessions"];
      if (ended !== undefined) endSessionsOf(ended);
      // A company closed or left: the sessions inside it end (one person, or all of them)
      const endedIn = value.headers?.["x-end-sessions-in"];
      if (endedIn !== undefined) {
        for (const entry of endedIn.split(",")) {
          const [organizationId, email] = entry.split("|");
          for (const other of sessions.values())
            if (other.org === organizationId && (email === undefined || other.user.email === email))
              other.revoked = true;
        }
      }
      record.status = value.status;
      response.writeHead(value.status, {
        "content-type": "application/json",
        ...(value.headers?.location === undefined ? {} : { location: value.headers.location }),
        ...(value.headers?.["retry-after"] === undefined
          ? {}
          : { "retry-after": value.headers["retry-after"] }),
      });
      response.end(value.body === null ? "" : JSON.stringify(value.body));
    };
    const oauthStart = /^\/auth\/oauth\/([^/]+)\/start$/.exec(path);
    if (method === "GET" && oauthStart)
      return reply(oauth.start(oauthStart[1] ?? "", url.searchParams.get("client_state"), origin));
    const publicReply = platform.publicRoute(call);
    if (publicReply !== null) return reply(publicReply);
    if (method === "POST" && path === "/auth/oauth/exchange") {
      const outcome = oauth.exchange(body);
      if ("status" in outcome) return reply(outcome);
      const user = findUser(outcome.email);
      if (user === undefined) return reply({ status: 401, body: null });
      const tokens = issue(startSession(user));
      return send(
        response,
        200,
        envelope(200, "Success", {
          access_token: tokens.accessToken,
          refresh_token: tokens.refreshToken,
        }),
        record,
      );
    }

    if (method === "POST" && path === "/auth/login") {
      const user = typeof body.email === "string" ? findUser(body.email) : undefined;
      if (user === undefined && body.password === TEST_PASSWORD) {
        const state = STATES[String(body.email).toLowerCase()];
        if (state !== undefined)
          return reply({
            status: state.status ?? 403,
            body: envelope(state.status ?? 403, "Forbidden", { reason: state.reason }, state.info),
            headers: state.retry === undefined ? undefined : { "retry-after": state.retry },
          });
      }
      if (user === undefined || body.password !== TEST_PASSWORD) {
        return unauthorized(response, record, "Email or password incorrect");
      }
      if (user.twoFactor) {
        const challenge = `ch-${randomBytes(10).toString("hex")}`;
        challenges.set(challenge, { user, wrong: 0 });
        return send(
          response,
          200,
          envelope(200, "Success", { two_factor_required: true, challenge, expires_in: 300 }),
          record,
        );
      }
      const tokens = issue(startSession(user));
      return send(
        response,
        200,
        envelope(200, "Success", {
          access_token: tokens.accessToken,
          refresh_token: tokens.refreshToken,
        }),
        record,
      );
    }

    if (method === "POST" && path === "/auth/2fa/verify") {
      const pending =
        typeof body.challenge === "string" ? challenges.get(body.challenge) : undefined;
      if (pending === undefined) {
        return unauthorized(
          response,
          record,
          "Incorrect or expired code: use the current code of your authenticator app or a recovery code",
        );
      }
      if (body.code !== TEST_CODE && body.code !== TEST_RECOVERY_CODE) {
        pending.wrong += 1;
        return unauthorized(
          response,
          record,
          "Incorrect or expired code: use the current code of your authenticator app or a recovery code",
        );
      }
      challenges.delete(String(body.challenge));
      const tokens = issue(startSession(pending.user));
      return send(
        response,
        200,
        envelope(200, "Success", {
          access_token: tokens.accessToken,
          refresh_token: tokens.refreshToken,
        }),
        record,
      );
    }

    if (method === "POST" && path === "/auth/refresh_token") {
      const entry =
        typeof body.refresh_token === "string" ? refreshTokens.get(body.refresh_token) : undefined;
      const session = entry === undefined ? undefined : sessions.get(entry.sid);
      if (entry === undefined || session === undefined || session.revoked)
        return unauthorized(response, record);
      if (config.rotate && entry.used) {
        session.revoked = true; // reuse of an old token: the whole session is revoked
        return unauthorized(response, record);
      }
      entry.used = true;
      const next = issue(session);
      if (!config.rotate) {
        refreshTokens.delete(next.refreshToken);
        entry.used = false;
        return send(
          response,
          200,
          envelope(200, "Success", { access_token: next.accessToken }),
          record,
        );
      }
      return send(
        response,
        200,
        envelope(200, "Success", {
          access_token: next.accessToken,
          refresh_token: next.refreshToken,
        }),
        record,
      );
    }

    const session = sessionOf(request);
    if (session === null) return unauthorized(response, record);

    if (method === "GET" && path === "/me/sessions") {
      const own = [...sessions.values()].filter(
        (item) => item.user === session.user && !item.revoked,
      );
      return send(
        response,
        200,
        envelope(
          200,
          "Success",
          own.map((item) =>
            platform.sessionRow(
              item.sid,
              item === session,
              item === session ? "Mock browser (this one)" : "Other device",
            ),
          ),
          "Get Entries Successful",
        ),
        record,
      );
    }
    const closeOne = /^\/me\/sessions\/([^/]+)$/.exec(path);
    if (method === "DELETE" && closeOne) {
      const target = sessions.get(closeOne[1] ?? "");
      if (target === undefined || target.user !== session.user)
        return send(response, 404, envelope(404, "Not Found", null), record);
      target.revoked = true;
      return send(response, 200, envelope(200, "Success", null), record);
    }
    if (method === "GET" && path === "/auth/oauth/identities")
      return reply(oauth.identities(session.user.email));
    if (method === "POST" && path === "/auth/oauth/link/confirm")
      return reply(oauth.confirm(body, session.sid, session.user.email));
    const oauthLink = /^\/auth\/oauth\/([^/]+)\/link$/.exec(path);
    if (method === "POST" && oauthLink)
      return reply(oauth.link(oauthLink[1] ?? "", session.sid, origin));
    const oauthUnlink = /^\/auth\/oauth\/([^/]+)$/.exec(path);
    if (method === "DELETE" && oauthUnlink)
      return reply(oauth.unlink(session.user.email, oauthUnlink[1] ?? ""));
    const companyReply = companies.route(call, {
      user: session.user,
      organizationId: session.org,
    });
    if (companyReply !== null) return reply(companyReply);
    const peopleReply = people.route(call, {
      user: session.user,
      organizationId: session.org,
      origin: options.webOrigin ?? origin,
    });
    if (peopleReply !== null) return reply(peopleReply);
    const actorReply = platform.actorRoute(call, { user: session.user, sid: session.sid });
    if (actorReply !== null) return reply(actorReply);
    if (method === "GET" && path === "/me/context") {
      return send(response, 200, envelope(200, "Success", contextOf(session)), record);
    }
    if (method === "POST" && path === "/auth/logout") {
      session.revoked = true;
      return send(response, 200, envelope(200, "Success", null), record);
    }
    if (method === "POST" && path === "/auth/logout_all") {
      for (const other of sessions.values()) if (other.user === session.user) other.revoked = true;
      return send(response, 200, envelope(200, "Success", null), record);
    }
    if (path === "/me/preferences" && method === "PUT") {
      preferences.set(session.user.email, { ...preferences.get(session.user.email), ...body });
      return send(
        response,
        200,
        envelope(200, "Success", preferences.get(session.user.email)),
        record,
      );
    }
    if (path === "/me/preferences") {
      return send(
        response,
        200,
        envelope(200, "Success", { preferences: preferences.get(session.user.email) ?? {} }),
        record,
      );
    }
    if (method === "GET" && path === "/me/organizations") {
      return send(
        response,
        200,
        envelope(200, "Success", companies.organizationsOf(session.user.email, session.org)),
        record,
      );
    }
    if (method === "POST" && path === "/me/organization") {
      if (!companies.canEnter(session.user.email, body.organization_id))
        return send(response, 404, envelope(404, "Not Found", null), record);
      session.revoked = true;
      const tokens = issue(startSession(session.user, String(body.organization_id)));
      return send(
        response,
        200,
        envelope(200, "Success", {
          access_token: tokens.accessToken,
          refresh_token: tokens.refreshToken,
        }),
        record,
      );
    }
    return send(response, 404, envelope(404, "Not Found", null, "Entry doesn't exists"), record);
  }

  let server: Server | null = null;
  return {
    config,
    calls,
    listen: (port: number): Promise<void> =>
      new Promise((resolve) => {
        server = createServer((request, response) => {
          void handle(request, response).catch(() => {
            response.writeHead(500).end();
          });
        });
        server.listen(port, "127.0.0.1", resolve);
      }),
    close: (): Promise<void> =>
      new Promise((resolve) => {
        if (server === null) resolve();
        else server.close(() => resolve());
      }),
  };
}
