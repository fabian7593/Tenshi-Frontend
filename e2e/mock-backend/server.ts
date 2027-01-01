import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { randomBytes } from "node:crypto";
import type { BackendClaims } from "../../src/lib/session/claims";
import { createCompaniesMock, forbidden, invalid, ok, refuse } from "./companies";
import { createMembersMock } from "./members";
import { createOAuthMock } from "./oauth";
import { createIntentsMock } from "./intents";
import { createBillingExtrasMock } from "./billing-extras";
import { createAiMock } from "./ai";
import { createAutoPayMock } from "./auto-pay";
import { createCreditsMock } from "./credits";
import { createPaymentMethodsMock } from "./payment-methods";
import { createMetricsMock } from "./metrics";
import { createReportsMock } from "./reports";
import { createNoticeChoicesMock } from "./notice-choices";
import { createAiPromptsMock } from "./ai-prompts";
import { createSchedulesMock } from "./schedules";
import { createFeatureMocks } from "./feature-mocks";
import { createPaymentsMock } from "./payments";
import { createPlansMock } from "./plans";
import { enforce } from "./plan-fit";
import { createPlatformMock, type Reply } from "./platform";
import { createSubscriptionsMock } from "./subscriptions";
import { createAgencyMock } from "./agency";
import { createBrandingMock } from "./branding";
import { createDomainsMock } from "./domains";
import { setCustomRoles } from "./roles";
import { resetTenancyState, tenancyState } from "./tenancy-state";
import { createSupportMock, supportAccess, type Visit } from "./support";
import { languageOf, roleNameIn } from "./texts";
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
  /** `languages` of `GET /app/capabilities`: the ones the emails and the receipts of the backend are written in. */
  languages: string[];
}
const DEFAULT_CONFIG: MockConfig = {
  accessTtl: 900,
  rotate: true,
  down: false,
  maxSessions: 0,
  languages: ["en", "es", "pt-BR", "zh-CN", "ja"],
};

export interface CallRecord {
  method: string;
  path: string;
  status: number;
  /** `x-forwarded-for` as the backend received it. */
  forwardedFor: string | null;
  hasBearer: boolean;
  /** `accept-language` as the backend received it: the language of what it writes for people. */
  language: string | null;
}

interface Session {
  sid: string;
  user: MockUser;
  org: string | null;
  revoked: boolean;
  /** Why the whole company ended this session (`organization_suspended` or `organization_closed`), if it did. */
  endReason?: string;
  /** Set when the session is a support visit of the platform inside `org`. */
  visit?: Visit;
}

/** The routes a person may use to leave a suspended company, or to end or switch out of a support visit. */
const SWITCH_OUT = [
  { method: "GET", path: "/me/context" },
  { method: "GET", path: "/me/organizations" },
  { method: "GET", path: "/me/organizations/by-domain" },
  { method: "POST", path: "/me/organization" },
];
/** What a support visit in `write` mode may never do (`organization.transfer` and `organization.close`). */
const NEVER_BY_SUPPORT = [
  { method: "DELETE", path: "/organization/delete" },
  { method: "POST", path: "/organization/close_undo" },
  { method: "POST", path: /^\/organization_member\/[^/]+\/transfer_ownership$/ },
];

const envelope = (status: number, message: string, data: unknown, info: string | null = null) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info,
});

const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

/** A small stand-in for the Tenshi backend with the routes that phase 1a uses. Test-only. */
export function createMockBackend(options: MockOptions) {
  const config: MockConfig = { ...DEFAULT_CONFIG };
  const calls: CallRecord[] = [];
  const sessions = new Map<string, Session>(); // sid -> session
  const refreshTokens = new Map<string, { sid: string; used: boolean }>();
  const challenges = new Map<string, { user: MockUser; wrong: number }>();
  const preferences = new Map<string, Record<string, unknown>>();
  const extras = createBillingExtrasMock();
  const payments = createPaymentsMock(extras);
  const credits = createCreditsMock(payments, extras, () => config.languages);
  // The sources read the uploads of the tus server of the mock, which lives with the brand (the logo uses it too)
  const ai = createAiMock(
    (id, owner) => branding.finishedUpload(id, owner),
    () => config.languages,
  );
  const autoPay = createAutoPayMock();
  const methods = createPaymentMethodsMock();
  const metrics = createMetricsMock();
  const reports = createReportsMock();
  const schedules = createSchedulesMock(ai.taskTitle);
  // Phase 4: one file per feature (feature-mocks.ts)
  const features = createFeatureMocks();
  const withoutHidden = (modules: string[]): string[] => {
    const hidden = new Set(features.flatMap((feature) => feature.hides?.() ?? []));
    return modules.filter((name) => !hidden.has(name));
  };
  const aiPrompts = createAiPromptsMock();
  const noticeChoices = createNoticeChoicesMock();
  const plans = createPlansMock(payments.providers, () => config.languages);
  const intents = createIntentsMock(plans);
  const platform = createPlatformMock(plans.capability, () => config.languages);
  const companies = createCompaniesMock();
  const domains = createDomainsMock(companies, () => branding);
  const branding = createBrandingMock(companies, domains.view);
  const agency = createAgencyMock(companies);
  const subscriptions = createSubscriptionsMock(plans, companies, payments, extras);
  const people = createMembersMock(companies, (id) =>
    plans.isOn() ? subscriptions.seatsHeld(id) : null,
  );
  const oauth = createOAuthMock();
  const support = createSupportMock();

  const issue = (session: Session) => {
    // The claims of the real backend: a name it does not write does not compile
    const claims: BackendClaims = {
      id: session.user.email,
      email: session.user.email,
      role: session.user.role.code,
      sid: session.sid,
      ...(session.org === null ? {} : { org: session.org, org_role: "member" }),
      ...(session.visit === undefined
        ? {}
        : {
            sup: {
              m: session.visit.mode,
              v: session.visit.id,
              u: Math.floor(session.visit.endsAt / 1000),
            },
          }),
      exp: Math.floor(Date.now() / 1000) + config.accessTtl,
    };
    const accessToken = `${part({ alg: "none", typ: "JWT" })}.${part(claims)}.${randomBytes(6).toString("hex")}`;
    const refreshToken = `rt-${randomBytes(12).toString("hex")}`;
    refreshTokens.set(refreshToken, { sid: session.sid, used: false });
    return { accessToken, refreshToken };
  };

  const startSession = (user: MockUser, org: string | null = null, visit?: Visit): Session => {
    const session: Session = {
      sid: randomBytes(6).toString("hex"),
      user,
      org: org ?? companies.firstOrganizationOf(user.email),
      revoked: false,
      ...(visit === undefined ? {} : { visit }),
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

  const visitEnded: Reply = {
    status: 401,
    body: envelope(
      401,
      "Unauthorized",
      { reason: "support_visit_ended" },
      "INTERNAL-ONLY visit over",
    ),
  };
  const isRoute = (
    list: readonly { method: string; path: string | RegExp }[],
    method: string,
    path: string,
  ): boolean =>
    list.some(
      (item) =>
        item.method === method &&
        (typeof item.path === "string" ? item.path === path : item.path.test(path)),
    );

  /** The door of the platform before any route: a support visit (its mode and its end) and a suspended company. */
  const doorOf = (session: Session, method: string, path: string): Reply | null => {
    const visit = session.visit;
    if (visit !== undefined) {
      if (support.isOver(visit)) return visitEnded;
      const reads = method === "GET" || method === "HEAD";
      const leaving =
        path === "/organization/support_session/end" || isRoute(SWITCH_OUT, method, path);
      if (support.modeOf(visit) === "read" && !reads && !leaving)
        return refuse(403, "support_read_only");
      if (isRoute(NEVER_BY_SUPPORT, method, path)) return refuse(403, "support_not_allowed");
      return null;
    }
    if (
      session.org !== null &&
      companies.statusOf(session.org) === "suspended" &&
      !isRoute(SWITCH_OUT, method, path)
    )
      return refuse(403, "organization_suspended");
    return null;
  };

  /** `POST /organization/support_session`: new tokens inside the company, marked as a visit. */
  const beginVisit = (session: Session, id: string, body: Record<string, unknown>): Reply => {
    if (supportAccess() === "off") return refuse(404, "not_found");
    const allowed =
      companies.effective(session.user, null).permissions["organization.support_access"] !==
      undefined;
    if (!allowed || session.visit !== undefined) return forbidden();
    const status = companies.statusOf(id);
    if (status === null) return refuse(404, "not_found");
    if (status === "closed") return refuse(409, "organization_closed");
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    if (reason === "") return invalid("reason", "required");
    if (reason.length < 3) return invalid("reason", "too_short", { min: 3 });
    if (reason.length > 500) return invalid("reason", "too_long", { max: 500 });
    const visit = support.begin({
      organizationId: id,
      userEmail: session.user.email,
      userName: session.user.name,
      reason,
    });
    session.revoked = true;
    const tokens = issue(startSession(session.user, id, visit));
    return ok(
      {
        access_token: tokens.accessToken,
        refresh_token: tokens.refreshToken,
        screens_access: [],
        organization_id: id,
        organization_role: "org_owner",
        support: {
          visit_id: visit.id,
          mode: visit.mode,
          reason,
          until: support.iso(visit.endsAt),
        },
      },
      "Enter a company as support (the platform super admin)",
    );
  };

  /** `POST /organization/support_session/end`: new tokens without a company. */
  const endVisit = (session: Session): Reply => {
    if (supportAccess() === "off") return refuse(404, "not_found");
    if (session.visit === undefined) return refuse(409, "not_in_support");
    support.end(session.visit);
    session.revoked = true;
    const tokens = issue(startSession(session.user, null));
    return ok(
      { access_token: tokens.accessToken, refresh_token: tokens.refreshToken },
      "End the support visit of this session",
    );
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

  /** `language`: the one of the request; the roles the framework ships come with their name in it. */
  const contextOf = (session: Session, language: string) => {
    const visit = session.visit;
    const organization =
      visit !== undefined && session.org !== null
        ? companies.supportOrganization(session.org)
        : companies.contextOrganization(session.user.email, session.org);
    // The role and permissions are the ones of the person in the company they work in (a visit: the owner's)
    const effective = companies.effective(session.user, session.org, visit !== undefined);
    return {
      user: { id: session.user.email, email: session.user.email, name: session.user.name },
      role: { ...effective.role, name: roleNameIn(effective.role.name, language) },
      organization,
      agency_access:
        visit === undefined ? companies.agencyAccessOf(session.user.email, session.org) : null,
      branding: branding.appliedOf(session.org),
      can_create_organization: companies.canCreate(session.user),
      create_organization_denied: companies.createDenied(session.user),
      pending_invitations: companies.pendingInvitations(session.user),
      support:
        visit === undefined
          ? null
          : {
              mode: support.modeOf(visit),
              until: support.iso(visit.endsAt),
              reason: visit.reason,
              organization_id: visit.organizationId,
            },
      permissions: [
        ...Object.entries(effective.permissions).map(([key, scope]) => ({ key, scope })),
        ...(reports.uses(session.user.email) ? [{ key: "report.use", scope: "all" }] : []),
        ...(schedules.isOn() ? [{ key: "schedule.use", scope: "own" }] : []),
        ...features.flatMap((feature) => feature.permissions(session.user, session.org)),
        ...aiPrompts.given(session.user.email).map((key) => ({ key, scope: "all" })),
        ...ai.givenTo(session.user.email).map((key) => ({ key, scope: "all" })),
        // The AI of every member of the company (`team` of `/__ai`)
        ...(session.org === null ? [] : ai.given())
          .filter((key) => effective.permissions[key] === undefined)
          .map((key) => ({ key, scope: "own" })),
      ],
      ...intents.context(session.user.email, session.user.role.system_key !== "super_admin"),
      ui: session.user.ui,
      modules: withoutHidden([
        // The routes of `/me/preferences` are always here: without this name the web keeps the theme in the browser only
        "preferences",
        ...session.user.modules.filter(
          (name) => (name !== "billing" || plans.isOn()) && (name !== "credits" || credits.isOn()),
        ),
        // The AI and its sources (the module rag) go together in the mock
        ...(ai.isOn() ? ["ai", "rag"] : []),
        ...(reports.isOn() ? ["reports"] : []),
        ...(schedules.isOn() ? ["schedules"] : []),
        ...aiPrompts.modules(),
        ...features.flatMap((feature) => feature.modules()),
      ]),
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
      plans.reset();
      payments.reset();
      extras.reset();
      methods.reset();
      credits.reset();
      ai.reset();
      reports.reset();
      schedules.reset();
      for (const feature of features) feature.reset();
      aiPrompts.reset();
      noticeChoices.reset();
      autoPay.reset();
      metrics.reset();
      intents.reset();
      subscriptions.reset();
      companies.reset();
      support.reset();
      resetTenancyState();
      branding.reset();
      domains.reset();
      oauth.reset();
      Object.assign(config, DEFAULT_CONFIG);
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
    // Turns the module billing off (`on: false`), picks when a trial asks for a payment method (`trial`: end or start),
    // and puts the subscriptions in a state of the screens (`sub`, `owner`, `trialAvailable`, `usage`)
    if (path === "/__billing") {
      const body = await readBody(request);
      return send(response, 200, {
        ...plans.control(body),
        ...subscriptions.control(body),
        ...payments.control(body),
        ...extras.control(body),
      });
    }
    // The wallets, packs and rates of the credits (`on`, `owner` + `balance`/`reserved`/`expiring`/`history`, `refuse`)
    if (path === "/__credits") {
      const body = await readBody(request);
      return send(response, 200, credits.control(body));
    }
    // The AI (`on`): off until a test turns it on
    if (path === "/__ai") {
      const body = await readBody(request);
      return send(response, 200, ai.control(body));
    }
    // The reports and the dashboards (`on`): off until a test turns them on
    if (path === "/__reports") {
      const body = await readBody(request);
      return send(response, 200, reports.control(body));
    }
    // Phase 4: what each feature turns on for a test (`/__<control>`)
    const featureControl = features.find((feature) => path === `/__${feature.control}`);
    if (featureControl !== undefined) {
      const body = await readBody(request);
      return send(response, 200, featureControl.setup(body));
    }
    // What runs by itself (`on`): off until a test turns it on
    if (path === "/__schedules") {
      const body = await readBody(request);
      return send(response, 200, schedules.control(body));
    }
    // The prompts of the AI and the index of the search (`on`): off until a test turns them on
    if (path === "/__prompts") {
      const body = await readBody(request);
      return send(response, 200, aiPrompts.control(body));
    }
    // What a wallet does when the credits run out (`card`, `overage`, `pause`, `fail`)
    if (path === "/__auto-pay") {
      const body = await readBody(request);
      return send(response, 200, autoPay.control(body));
    }
    // The saved payment methods (`owner` + `methods`, `renews`, `providers`)
    if (path === "/__methods") {
      const body = await readBody(request);
      return send(response, 200, methods.control(body));
    }
    // The business metrics: `empty` answers no data at all
    if (path === "/__metrics") {
      const body = await readBody(request);
      return send(response, 200, metrics.control(body));
    }
    // The consents the sign-up asks (`consents`: off, on or newTerms) and the people who accepted them
    if (path === "/__intents") {
      const body = await readBody(request);
      return send(response, 200, intents.control(body));
    }
    if (path === "/__config") {
      Object.assign(config, await readBody(request));
      return send(response, 200, config);
    }
    // What the project allows as support (`access`: off, read or write) and minutes to move the clock of the visits forward
    if (path === "/__support") {
      const body = await readBody(request);
      return send(response, 200, support.control(body));
    }
    // Adds a membership (for a test that needs a person inside two companies), as `{email, id, role}`
    if (path === "/__member") {
      const body = await readBody(request);
      const user = findUser(String(body.email));
      const done =
        user !== undefined &&
        companies.addPerson(user.email, String(body.id), String(body.role ?? "member"));
      return send(response, done ? 200 : 404, { ok: done });
    }
    // Gives a person `count` more companies (as `{email, count}`), to try the search of the switcher
    if (path === "/__companies") {
      const body = await readBody(request);
      const user = findUser(String(body.email));
      if (user === undefined) return send(response, 404, { ok: false });
      companies.addCompanies(
        user.email,
        typeof body.count === "number" ? Math.min(60, body.count) : 0,
      );
      return send(response, 200, { ok: true });
    }
    // The switches of the tenancy: `sub_accounts`, `billing` (parent or each), `branding` (off, basic or white_label),
    // the `client_limit` of the plan, the plan level of a company (`plan`: {id: none|basic|white_label}) or of all of them
    // (`default_plan`) and whether uploads work. The first time the agency is turned on, Acme gets two client workspaces.
    if (path === "/__tenancy") {
      const body = await readBody(request);
      if (body.billing === "parent" || body.billing === "each") tenancyState.billing = body.billing;
      if (body.branding === "off" || body.branding === "basic" || body.branding === "white_label")
        tenancyState.branding = body.branding;
      if (typeof body.client_limit === "number" || body.client_limit === null)
        tenancyState.clientLimit = body.client_limit;
      if (typeof body.uploads === "boolean") tenancyState.uploads = body.uploads;
      const levels = ["none", "basic", "white_label"];
      if (typeof body.default_plan === "string" && levels.includes(body.default_plan))
        tenancyState.defaultPlan = body.default_plan as typeof tenancyState.defaultPlan;
      if (typeof body.plan === "object" && body.plan !== null)
        for (const [id, level] of Object.entries(body.plan))
          if (typeof level === "string" && levels.includes(level))
            tenancyState.plan[id] = level as typeof tenancyState.defaultPlan;
      if (typeof body.sub_accounts === "boolean") {
        tenancyState.subAccounts = body.sub_accounts;
        if (body.sub_accounts) agency.seed();
      }
      return send(response, 200, tenancyState);
    }
    // The own domains: the switch, the domain of a company with its state, what the DNS says and a plan without them
    if (path === "/__domain") return send(response, 200, domains.control(await readBody(request)));
    // 2.1p, what a smaller plan pauses: `{id, plan}` pauses what does not fit the plan of that code (as the backend does
    // when a cancel ends); `{pause: name, reason}` pauses one client workspace; `{suspend: email, id}` suspends one
    // member because of the plan. The sessions inside end, and a refresh says why.
    if (path === "/__plan_fit") {
      const body = await readBody(request);
      const end = (organizationId: string, email?: string) => {
        for (const other of sessions.values())
          if (other.org === organizationId && (email === undefined || other.user.email === email)) {
            other.revoked = true;
            if (email === undefined) other.endReason = "workspace_paused";
          }
      };
      if (typeof body.id === "string" && typeof body.plan === "string") {
        const plan = plans.lookup.plan(body.plan);
        if (plan === undefined || companies.store.company(body.id) === undefined)
          return send(response, 404, { ok: false });
        const done = enforce(companies.store, body.id, plan);
        for (const member of done.members) end(member.organizationId, member.email);
        for (const id of done.workspaces) end(id);
        return send(response, 200, done);
      }
      if (typeof body.pause === "string") {
        const workspace = companies.store
          .all()
          .find((item) => item.name === body.pause && (item.parentId ?? null) !== null);
        if (workspace === undefined) return send(response, 404, { ok: false });
        workspace.paused = true;
        workspace.pausedReason = body.reason === "manual" ? "manual" : "plan_limit";
        end(workspace.id);
        return send(response, 200, { ok: true, id: workspace.id });
      }
      if (typeof body.suspend === "string" && typeof body.id === "string") {
        const member = companies.store
          .members()
          .find(
            (item) =>
              item.email === body.suspend &&
              item.organizationId === body.id &&
              item.status === "active",
          );
        if (member === undefined) return send(response, 404, { ok: false });
        member.status = "suspended";
        member.suspendedReason = "plan_limit";
        end(member.organizationId, member.email);
        return send(response, 200, { ok: true });
      }
      return send(response, 400, { ok: false });
    }
    // Puts the notices of a smaller plan (`PLAN_FIT_*`) at the top of the bell, or the ones of the billing (`billing: true`)
    if (path === "/__bell") {
      const body = await readBody(request);
      platform.addNotices(body.billing === true ? "billing" : "plan_fit");
      return send(response, 200, { ok: true });
    }
    // Puts the notices the platform sends by itself in the list of notifications, one version per active language
    if (path === "/__notices") {
      platform.addSystemNotices();
      return send(response, 200, { ok: true });
    }
    // Writes a version of a notification template, as someone else would while a page is open
    if (path === "/__template") {
      platform.addTemplate(await readBody(request));
      return send(response, 200, { ok: true });
    }
    // Turns `ORG_CUSTOM_ROLES` on or off (the roles of a company can be edited, or they are fixed)
    if (path === "/__custom_roles") {
      const body = await readBody(request);
      setCustomRoles(body.on === true);
      return send(response, 200, { ok: true, on: body.on === true });
    }

    // The pages of the test provider (served by the backend itself, with no API key: a browser opens them)
    if (path.startsWith("/payments/fake/checkout")) {
      payments.setOrigin(origin);
      const chunks: Buffer[] = [];
      if (method !== "GET") for await (const chunk of request) chunks.push(chunk as Buffer);
      const page = payments.page(
        method,
        path,
        url.searchParams,
        Buffer.concat(chunks).toString("utf8"),
      );
      response.writeHead(page.status, {
        "content-type": "text/html; charset=utf-8",
        ...(page.location === undefined ? {} : { location: page.location }),
      });
      response.end(page.html);
      return;
    }

    // The logo of a company: public, with no key and no token, so an image tag can load it
    if (method === "GET" && path.startsWith("/organization/branding/logo_file/")) {
      const logo = branding.logoFile(path);
      response.writeHead(logo?.status ?? 404, {
        "content-type": logo?.raw?.type ?? "application/json",
        "x-content-type-options": "nosniff",
      });
      response.end(logo?.raw?.bytes ?? JSON.stringify(logo?.body ?? null));
      return;
    }

    const record: CallRecord = {
      method,
      path,
      status: 0,
      forwardedFor: (request.headers["x-forwarded-for"] as string | undefined) ?? null,
      hasBearer: request.headers.authorization?.startsWith("Bearer ") === true,
      language: request.headers["accept-language"] ?? null,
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
    payments.setOrigin(origin);
    // A file (multipart) is kept as it came; everything else is JSON
    const contentType = request.headers["content-type"] ?? "";
    let raw: Buffer | undefined;
    if (
      method !== "GET" &&
      (contentType.startsWith("multipart/form-data") ||
        contentType.startsWith("application/offset+octet-stream"))
    ) {
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(chunk as Buffer);
      raw = Buffer.concat(chunks);
    }
    const body = method === "GET" || raw !== undefined ? {} : await readBody(request);
    const idempotencyKey = request.headers["idempotency-key"];
    const call = {
      method,
      path,
      query: url.searchParams,
      body,
      ...(raw === undefined ? {} : { raw, contentType }),
      ...(typeof idempotencyKey === "string" ? { idempotencyKey } : {}),
      headers: Object.fromEntries(
        Object.entries(request.headers).filter(
          (entry): entry is [string, string] => typeof entry[1] === "string",
        ),
      ),
    };
    const language = languageOf(call, config.languages);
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
          for (const other of sessions.values()) {
            // A suspension leaves the visits of the platform alone (they may still look at the company)
            if (other.visit !== undefined && value.headers?.["x-keep-support"] !== undefined)
              continue;
            if (
              other.org === organizationId &&
              (email === undefined || other.user.email === email)
            ) {
              other.revoked = true;
              // A suspended, closed or paused company says so when the session tries to renew
              if (email === undefined)
                other.endReason =
                  value.headers?.["x-end-reason"] ??
                  (value.headers?.["x-keep-support"] === undefined
                    ? "organization_closed"
                    : "organization_suspended");
            }
          }
        }
      }
      record.status = value.status;
      if (value.stream !== undefined) {
        const live = value.stream;
        response.writeHead(value.status, {
          "content-type": "text/event-stream; charset=utf-8",
          "cache-control": "no-cache",
        });
        let written = 0;
        const next = () => {
          // (a write after the client left is ignored: the answer goes on to its end)
          if (live.stopped?.() === true) {
            response.end(live.ended?.(written) ?? "");
            return;
          }
          if (written === live.pieces.length) {
            response.end(live.last?.() ?? "");
            return;
          }
          response.write(live.pieces[written] ?? "");
          written += 1;
          setTimeout(next, live.delayMs);
        };
        next();
        return;
      }
      if (value.raw !== undefined) {
        response.writeHead(value.status, {
          "content-type": value.raw.type,
          ...(value.raw.disposition === undefined
            ? {}
            : { "content-disposition": value.raw.disposition }),
        });
        response.end(value.raw.bytes);
        return;
      }
      response.writeHead(value.status, {
        "content-type": "application/json",
        ...(value.headers?.location === undefined ? {} : { location: value.headers.location }),
        ...(value.headers?.["upload-offset"] === undefined
          ? {}
          : { "upload-offset": value.headers["upload-offset"] }),
        ...(value.headers?.["tus-resumable"] === undefined
          ? {}
          : { "tus-resumable": value.headers["tus-resumable"] }),
        ...(value.headers?.["retry-after"] === undefined
          ? {}
          : { "retry-after": value.headers["retry-after"] }),
      });
      response.end(value.body === null ? "" : JSON.stringify(value.body));
    };
    const oauthStart = /^\/auth\/oauth\/([^/]+)\/start$/.exec(path);
    if (method === "GET" && oauthStart)
      return reply(oauth.start(oauthStart[1] ?? "", url.searchParams.get("client_state"), origin));
    const refused = intents.guardRegister(call);
    if (refused !== null) return reply(refused);
    if (call.path === "/app/capabilities" && features.some((feature) => feature.silent?.()))
      return reply({ status: 503, body: null });
    const publicReply =
      platform.publicRoute(call) ??
      companies.publicRoute(call) ??
      plans.publicRoute(call) ??
      branding.publicRoute(call) ??
      domains.publicRoute(call);
    if (publicReply !== null) {
      intents.afterRegister(call, publicReply);
      const caps = publicReply.body as { data?: Record<string, unknown> } | null;
      if (
        call.path === "/app/capabilities" &&
        caps?.data !== undefined &&
        intents.required().length > 0
      )
        caps.data.required_consents = intents.required();
      if (call.path === "/app/capabilities" && caps?.data !== undefined)
        caps.data.newsletter = intents.newsletter();
      if (call.path === "/app/capabilities" && caps?.data !== undefined)
        caps.data.leads = features.some((feature) => feature.modules().includes("leads"));
      return reply(publicReply);
    }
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
      if (session?.revoked === true && session.endReason !== undefined)
        return send(
          response,
          401,
          envelope(
            401,
            "Unauthorized",
            { reason: session.endReason },
            "INTERNAL-ONLY company over",
          ),
          record,
        );
      if (entry === undefined || session === undefined || session.revoked)
        return unauthorized(response, record);
      if (session.visit !== undefined && support.isOver(session.visit))
        return send(response, visitEnded.status, visitEnded.body, record);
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

    // Phase 4: the public doors of a feature (no session)
    for (const feature of features) {
      const answer = feature.publicRoute?.(call) ?? null;
      if (answer !== null) return reply(answer);
    }
    const session = sessionOf(request);
    if (session === null) return unauthorized(response, record);

    // The door of the platform (support visits and suspended companies), before any route
    const door = doorOf(session, method, path);
    if (door !== null) return reply(door);
    // A payment started at the own domain of the company comes back to it; any other name is the main address
    payments.setReturnHost(domains.returnHost(body.return_host, session.org));
    if (method === "POST" && path === "/organization/support_session") {
      const outcome = beginVisit(session, url.searchParams.get("id") ?? "", body);
      return reply(outcome);
    }
    if (method === "POST" && path === "/organization/support_session/end") {
      const outcome = endVisit(session);
      return reply(outcome);
    }
    if (method === "GET" && path === "/organization/support_visits") {
      const can =
        companies.effective(session.user, session.org, session.visit !== undefined).permissions[
          "organization.update"
        ] !== undefined;
      if (!can || session.org === null)
        return reply({ status: 403, body: envelope(403, "Forbidden", null, "Forbidden") });
      return reply(
        support.list(
          session.org,
          Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1),
          Math.min(200, Math.max(1, Number(url.searchParams.get("size") ?? 50) || 50)),
        ),
      );
    }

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
    // A path the control made answer a 402 or a quota 429 (the one sheet of the app is tested with it)
    const needful = credits.refusal(call.path, call.method);
    if (needful !== null) return reply(needful);
    const companyReply = companies.route(call, {
      user: session.user,
      organizationId: session.org,
      support: session.visit !== undefined,
    });
    if (companyReply !== null) return reply(companyReply);
    const who = {
      user: session.user,
      organizationId: session.org,
      support: session.visit !== undefined,
    };
    const agencyReply =
      agency.route(call, who) ?? domains.route(call, who) ?? branding.route(call, who);
    if (agencyReply !== null) return reply(agencyReply);
    const peopleReply = people.route(call, {
      user: session.user,
      organizationId: session.org,
      support: session.visit !== undefined,
      origin: options.webOrigin ?? origin,
    });
    if (method === "PUT" && path === "/me/profile" && typeof body.news_emails === "boolean")
      intents.answerNews(session.user.email, body.news_emails);
    const intentReply = intents.route(call, session.user);
    if (intentReply !== null) return reply(intentReply);
    const subscriptionReply = subscriptions.route(call, {
      user: session.user,
      organizationId: session.org,
      can: (permission) =>
        companies.effective(session.user, session.org, session.visit !== undefined).permissions[
          permission
        ] !== undefined,
    });
    // `/me/usage` has the seats of the company (people) and the limits of the plan (subscriptions): one list of both
    if (call.path === "/me/usage" && peopleReply !== null && subscriptionReply?.status === 200) {
      const seats = (peopleReply.body as { data?: { metrics?: unknown[] } } | null)?.data?.metrics;
      const plan = subscriptionReply.body as { data?: { metrics?: unknown[] } } | null;
      const clients = agency.usageMetric(session.org);
      if (plan?.data?.metrics !== undefined && seats !== undefined)
        plan.data.metrics = [
          ...seats,
          ...(clients === null ? [] : [clients]),
          ...plan.data.metrics,
        ];
      return reply(subscriptionReply);
    }
    if (peopleReply !== null) return reply(peopleReply);
    const planReply = plans.route(call, session.user);
    if (planReply !== null) return reply(planReply);
    // The payments and the coupons of the platform: what the person may do is what its role holds
    const holds = (permission: string): boolean =>
      session.user.permissions[permission] !== undefined;
    const paymentReply = payments.adminRoute(call, holds, plans.isOn() && payments.offered());
    if (paymentReply !== null) return reply(paymentReply);
    const couponReply = plans.isOn() ? extras.adminRoute(call, holds) : null;
    if (couponReply !== null) return reply(couponReply);
    const company = () =>
      companies.effective(session.user, session.org, session.visit !== undefined);
    const promptsReply = aiPrompts.route(call, session.user.email);
    if (promptsReply !== null) return reply(promptsReply);
    const aiReply = ai.route(call, {
      user: session.user,
      organizationId: session.org,
      level: company().role.level,
      can: (permission) =>
        company().permissions[permission] !== undefined ||
        ai.givenTo(session.user.email).includes(permission) ||
        (session.org !== null && ai.given().includes(permission)),
      roleOf: (email) =>
        companies.store
          .members()
          .find(
            (member) =>
              member.email === email &&
              member.organizationId === session.org &&
              member.status !== "removed",
          )?.role ?? null,
    });
    if (aiReply !== null) return reply(aiReply);
    const member = companies.store
      .members()
      .find((one) => one.email === session.user.email && one.organizationId === session.org);
    const reportReply = reports.route(method, path, call.body, {
      email: session.user.email,
      organizationId: session.org,
      role: member?.role ?? null,
      manages: session.org !== null && company().permissions["ai.tasks"] !== undefined,
    });
    if (reportReply !== null) return reply(reportReply);
    // What the features themselves give (`permissions()`) counts too, as in `/me/context`
    const featureGiven = new Set(
      features.flatMap((feature) =>
        feature.permissions(session.user, session.org).map((given) => given.key),
      ),
    );
    for (const feature of features) {
      const answer = feature.route(call, {
        user: session.user,
        organizationId: session.org,
        role: member?.role ?? null,
        can: (permission) =>
          company().permissions[permission] !== undefined ||
          session.user.permissions[permission] !== undefined ||
          featureGiven.has(permission),
      });
      if (answer !== null) return reply(answer);
    }
    const scheduleReply = schedules.route(method, path, call.body, {
      email: session.user.email,
      organizationId: session.org,
    });
    if (scheduleReply !== null) return reply(scheduleReply);
    const autoPayReply = autoPay.route(
      call,
      {
        user: session.user,
        organizationId: session.org,
        can: (permission) => company().permissions[permission] !== undefined,
      },
      credits.isOn(),
    );
    if (autoPayReply !== null) return reply(autoPayReply);
    const creditsReply = credits.route(
      call,
      { user: session.user, organizationId: session.org },
      holds,
    );
    if (creditsReply !== null) return reply(creditsReply);
    const methodsReply = plans.isOn()
      ? methods.route(
          call,
          session.org === null ? `user:${session.user.email}` : `organization:${session.org}`,
        )
      : null;
    if (methodsReply !== null) return reply(methodsReply);
    const metricsReply = plans.isOn() ? metrics.route(call, holds) : null;
    if (metricsReply !== null) return reply(metricsReply);
    if (subscriptionReply !== null) return reply(subscriptionReply);
    const actorReply = platform.actorRoute(call, { user: session.user, sid: session.sid });
    if (actorReply !== null) return reply(actorReply);
    if (method === "GET" && path === "/me/context") {
      return send(response, 200, envelope(200, "Success", contextOf(session, language)), record);
    }
    if (method === "POST" && path === "/auth/logout") {
      session.revoked = true;
      return send(response, 200, envelope(200, "Success", null), record);
    }
    if (method === "POST" && path === "/auth/logout_all") {
      for (const other of sessions.values()) if (other.user === session.user) other.revoked = true;
      return send(response, 200, envelope(200, "Success", null), record);
    }
    const choicesReply = noticeChoices.route(method, path, body, session.user.email);
    if (choicesReply !== null) {
      return send(response, choicesReply.status, choicesReply.body, record);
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
        envelope(
          200,
          "Success",
          companies.organizationsOf(session.user.email, session.org, language),
        ),
        record,
      );
    }
    if (method === "POST" && path === "/me/organization") {
      // 2.1p: a client workspace its agency paused is there, but nobody enters it (its people and the agency alike)
      const target = body.organization_id;
      if (
        companies.isPaused(target) &&
        (companies.isMemberOf(session.user.email, target) ||
          companies.accessRole(session.user.email, String(target)) !== null)
      )
        return reply(refuse(409, "workspace_paused"));
      if (!companies.canEnter(session.user.email, body.organization_id)) {
        // A company that is suspended is there, but nobody enters it
        if (companies.isMemberOf(session.user.email, body.organization_id))
          return reply(refuse(403, "organization_suspended"));
        // A person of an agency who is not assigned to the workspace
        if (companies.notAssigned(session.user.email, body.organization_id))
          return reply(refuse(403, "not_member"));
        return send(response, 404, envelope(404, "Not Found", null), record);
      }
      if (session.visit !== undefined) support.end(session.visit);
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
