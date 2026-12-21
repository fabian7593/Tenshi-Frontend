import { EMAIL_REGEX } from "../../src/lib/validation";
import { createTemplatesMock, TEMPLATE_OPTIONS } from "./notification-templates";
import { OAUTH_PROVIDERS } from "./oauth";
import { customRolesOn } from "./roles";
import { supportAccess, VISIT_MINUTES } from "./support";
import { tenancyState } from "./tenancy-state";
import { TEST_CODE, TEST_PASSWORD, TEST_RECOVERY_CODE, USERS, type MockUser } from "./users";

/** Data and routes of phase 1b for the mock backend: users, roles, permissions, audit, 2FA, privacy, recovery. */

export interface Reply {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
  /** A file, not JSON (the PDF of a receipt). */
  raw?: { type: string; bytes: Buffer; disposition?: string };
  /**
   * A live answer (Server-Sent Events): the pieces are written [delayMs] apart, then what [last] gives; when the client
   * leaves, it goes on to its end. [stopped] (the "Stop" of the chat) ends it where it is: what [ended] gives, with how
   * many pieces were written, is the last event.
   */
  stream?: {
    pieces: string[];
    delayMs: number;
    last?: () => string;
    stopped?: () => boolean;
    ended?: (written: number) => string;
  };
}
export interface Call {
  method: string;
  path: string;
  query: URLSearchParams;
  body: Record<string, unknown>;
  /** The `Idempotency-Key` header of the request, when it had one. */
  idempotencyKey?: string;
  /** The bytes of a multipart request (a receipt uploaded), which `body` cannot hold. */
  raw?: Buffer;
  contentType?: string;
  /** The request headers a route may read (lower case): the tus upload sends its length and offset in them. */
  headers?: Record<string, string>;
}
export interface Actor {
  user: MockUser;
  sid: string;
}

const envelope = (
  status: number,
  message: string,
  data: unknown,
  info: string | null = null,
  extra = {},
) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info,
  ...extra,
});
const ok = (data: unknown, info = "Success", extra = {}): Reply => ({
  status: 200,
  body: envelope(200, "Success", data, info, extra),
});
/** A bad field of the body: 400 with `data: { field }`, as the backend answers. */
const reply400 = (info: string, field: string): Reply => ({
  status: 400,
  body: envelope(400, "Bad Request", { field }, info),
});
/** A refusal with a machine-readable reason (`data: { reason }`), as backend 2.1e answers. */
const reason = (
  status: number,
  code: string,
  info: string,
  headers?: Record<string, string>,
): Reply => ({
  status,
  body: envelope(status, status === 403 ? "Forbidden" : "Bad Request", { reason: code }, info),
  ...(headers === undefined ? {} : { headers }),
});
const UNSUBSCRIBE_TOKEN = "unsub-good-token-abcdefghij";
const refuse = (status: number, info: string): Reply => ({
  status,
  body: envelope(status, status === 403 ? "Forbidden" : "Bad Request", null, info),
});
/** What the mock backend offers (`GET /app/capabilities`, Tenshi 2.1): everything the web can show. */
const CAPABILITIES = {
  registration: true,
  require_email_confirmation: true,
  password_recovery: true,
  two_factor: true,
  oauth_providers: OAUTH_PROVIDERS,
  tenancy: "single",
  saas: {
    shape: "team",
    signup_creates_organization: false,
    users_can_create_organizations: true,
    max_owned_organizations: 2,
    seats: true,
    org_custom_roles: false,
    members_direct_add: false,
    org_branding: "off",
    sub_accounts: false,
  },
  sessions: { max_per_user: 0, on_limit: "close_oldest" },
  news_emails: true,
  notifications: TEMPLATE_OPTIONS,
};
/** What the backend puts in the bell: when a plan shrank, and what happened with the billing (backend 2.1p and 2.1p2). */
const notice = (code: string, type: string, subject: string, url: string, text: string) => ({
  notification_code: code,
  type,
  subject,
  action_url: url,
  action_text: text,
});
const NOTICES = {
  plan_fit: [
    notice(
      "PLAN_FIT_PAUSED",
      "BILLING",
      "What did not fit the Free plan of Acme Inc. is on pause",
      "/billing/plans",
      "See the plans",
    ),
    notice(
      "PLAN_FIT_MEMBER_PAUSED",
      "SYSTEM",
      "Your access to Acme Inc. is on pause because of the plan of the company",
      "/account/companies",
      "See my companies",
    ),
  ],
  billing: [
    ["SUBSCRIPTION_ACTIVATED", "Your Pro plan is active", "Open billing"],
    ["SUBSCRIPTION_CHANGED", "Your plan changed to Agency", "Open billing"],
    ["SUBSCRIPTION_CANCELED", "Your Pro plan ends on January 9", "Resume the plan"],
    ["SUBSCRIPTION_RESUMED", "Your Pro plan goes on", "Open billing"],
    ["SUBSCRIPTION_ENDED", "Your Pro plan ended", "See the plans"],
    ["PAYMENT_REFUNDED", "We refunded $10.00", "Open billing"],
    ["TRANSFER_APPROVED", "We received your transfer of $10.00", "Open billing"],
    ["TRANSFER_REJECTED", "We could not confirm your transfer of $10.00", "Open billing"],
    ["SUBSCRIPTION_ENDS_SOON", "Your Pro plan ends on January 9", "See the plans"],
    ["SUBSCRIPTION_RENEWS_SOON", "Your Pro plan renews on January 9", "Open billing"],
  ].map(([code = "", subject = "", text = ""]) =>
    notice(code, "BILLING", subject, "/billing", text),
  ),
};
/** Policy of the mock (`GET /auth/password-policy`): the standard rule plus the two rules only the server can judge. */
const POLICY = {
  min_length: 8,
  max_length: 128,
  require_lowercase: true,
  require_uppercase: true,
  require_digit: true,
  require_symbol: true,
  blocks_personal_info: true,
  blocks_common_passwords: true,
};
const COMMON = ["password1!", "qwerty123!", "welcome1!"];

/** Rules a password fails, with the codes of the backend; `personal` are words of the person (name, email). */
function failedRules(password: string, personal: string[]): string[] {
  const rules: string[] = [];
  const length = Array.from(password).length;
  if (length < POLICY.min_length) rules.push("too_short");
  if (length > POLICY.max_length) rules.push("too_long");
  if (!/\p{Ll}/u.test(password)) rules.push("missing_lowercase");
  if (!/\p{Lu}/u.test(password)) rules.push("missing_uppercase");
  if (!/\p{Nd}/u.test(password)) rules.push("missing_digit");
  if (!/[^\p{L}\p{M}\p{Nd}\s]/u.test(password)) rules.push("missing_symbol");
  const lower = password.toLowerCase();
  if (personal.some((word) => word.length >= 3 && lower.includes(word.toLowerCase())))
    rules.push("contains_personal_info");
  if (COMMON.includes(lower)) rules.push("common_password");
  return rules;
}
const policyRefusal = (rules: string[]): Reply => ({
  status: 400,
  body: envelope(
    400,
    "Incorrect Regex Validation",
    { field: "password", rules },
    "The password does not meet the policy",
  ),
});

const page = (rows: unknown[], total: number, number: number, size: number): Reply =>
  ok(rows, "Get Entries Successful", {
    pagination: { total, page: number, size, total_pages: Math.max(1, Math.ceil(total / size)) },
  });

interface Row {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
  account_status: string;
  language: string;
  created: number;
}
interface Role {
  code: string;
  name: string;
  description: string;
  level: number;
  system_key: string | null;
  is_public: boolean;
  is_default: boolean;
  is_org_assignable: boolean;
  grants: { key: string; scope: "all" | "own" }[];
}

const CATALOG = [
  {
    key: "user.get_all",
    module: "users",
    description: "List users",
    scoped: false,
    scope: "platform",
    is_ui: false,
  },
  {
    key: "user.create",
    module: "users",
    description: "Create users",
    scoped: false,
    scope: "platform",
    is_ui: false,
  },
  {
    key: "user.update",
    module: "users",
    description: "Edit users",
    scoped: false,
    scope: "platform",
    is_ui: false,
  },
  {
    key: "document.get_all",
    module: "documents",
    description: "List documents",
    scoped: true,
    scope: "platform",
    is_ui: false,
  },
  {
    key: "audit.get_all",
    module: "audit",
    description: "Read the audit log",
    scoped: false,
    scope: "platform",
    is_ui: false,
  },
  {
    key: "credit.adjust",
    module: "credits",
    description: "Adjust credits",
    scoped: false,
    scope: "platform",
    is_ui: false,
  },
  {
    key: "billing.refund",
    module: "documents",
    description: "Refund a payment",
    scoped: false,
    scope: "platform",
    is_ui: false,
  },
];

/** The names that are not the English one: `GET /permissions` answers in the language of `Accept-Language`. */
const PERMISSION_NAMES: Record<string, Record<string, string>> = {
  es: { "user.get_all": "Ver los usuarios" },
  ja: { "user.get_all": "ユーザーの一覧を見る" },
};

const names = ["Ana", "Beto", "Carla", "Diego", "Elena", "Fabio", "Gina", "Hugo"];

export function createPlatformMock(
  billing: () => { trial_payment_method: string } | null,
  languages: () => string[],
) {
  let rows: Row[] = [];
  /** The templates of the notifications, one version per language (`/Notification/*`). */
  const templates = createTemplatesMock(languages);
  /** The bell of the person who is signed in (`/usernotification/*`), the newest first; `reset` fills it again. */
  let bell: Record<string, unknown>[] = [];
  let roles: Role[] = [];
  let audit: {
    id: number;
    created_date: string;
    action: string;
    actor_id: string;
    entity: string;
    entity_id: string;
    is_security: boolean;
    ip_address: string;
  }[] = [];
  let tokens = {
    register: [] as { token: string; email: string; used: boolean }[],
    forgot: [] as { token: string; email: string; used: boolean }[],
    emailChange: [] as { token: string; from: string; to: string; used: boolean }[],
  };
  /** Pending email changes, delivery state of the email (news) and the resends asked, by email. */
  let pendingEmail = new Map<string, string>();
  let emailStatus = new Map<string, string>();
  let resends: string[] = [];
  let unsubscribeStatus = "ok";
  let consents: {
    type: string;
    version: string;
    granted_at: string;
    revoked_at: string | null;
    active: boolean;
  }[] = [];
  let twoFactor = new Map<string, { enabled: boolean; pending: boolean }>();
  /** What `/me/profile` keeps beyond the row (phone and picture) and the passwords changed through `/me/password`. */
  let selfExtras = new Map<string, { phone: string | null; picture: string | null }>();
  let passwords = new Map<string, string>();
  let failedCurrent = new Map<string, number>();
  /** The `language` of the last sign-up: the one of its emails and of the new account. */
  let registerLanguage: string | null = null;
  let counter = 0;

  const reset = () => {
    counter = 0;
    registerLanguage = null;
    tokens = { register: [], forgot: [], emailChange: [] };
    pendingEmail = new Map();
    emailStatus = new Map();
    resends = [];
    unsubscribeStatus = "ok";
    consents = [];
    twoFactor = new Map();
    selfExtras = new Map();
    passwords = new Map();
    failedCurrent = new Map();
    bell = Array.from({ length: 14 }, (_, index) => ({
      id: 100 + index,
      notification_code: `notice_${String((index % 12) + 1).padStart(2, "0")}`,
      type: index % 2 === 0 ? "GENERAL" : "SECURITY",
      subject: `Bell ${String(index + 1)}`,
      notification_message: `Bell message ${String(index + 1)}`,
      action_url:
        index === 0 ? "/account/security" : index === 1 ? "https://example.com/away" : null,
      action_text: null,
      is_read: index >= 11,
      created_date: new Date(Date.UTC(2026, 10, 30, 12) - index * 3_600_000).toISOString(),
    }));
    templates.reset();
    rows = Array.from({ length: 45 }, (_, index) => ({
      id: `u-${index + 1}`,
      first_name: names[index % names.length] ?? "Pat",
      last_name: `Persona${String(index + 1).padStart(2, "0")}`,
      email: `person${String(index + 1).padStart(2, "0")}@example.com`,
      role: index % 5 === 0 ? "admin" : "client",
      account_status: index % 7 === 0 ? "suspended" : "active",
      language: "en",
      created: Date.UTC(2026, 0, 1) + index * 86_400_000,
    }));
    for (const user of USERS) {
      rows.push({
        id: `m-${user.email}`,
        first_name: user.name.split(" ")[0] ?? "",
        last_name: user.name.split(" ")[1] ?? "",
        email: user.email,
        role: user.role.code,
        account_status: "active",
        language: "en",
        created: Date.UTC(2025, 11, 1),
      });
    }
    roles = [
      {
        code: "super_admin",
        name: "Super administrator",
        description: "Everything",
        level: 100,
        system_key: "super_admin",
        is_public: false,
        is_default: false,
        is_org_assignable: false,
        grants: [],
      },
      {
        code: "admin",
        name: "Administrator",
        description: "Manages the application",
        level: 80,
        system_key: "admin",
        is_public: false,
        is_default: false,
        is_org_assignable: false,
        grants: [
          { key: "user.get_all", scope: "all" },
          { key: "credit.adjust", scope: "all" },
        ],
      },
      {
        code: "client",
        name: "Client",
        description: "Accounts that register",
        level: 10,
        system_key: "client",
        is_public: true,
        is_default: true,
        is_org_assignable: true,
        grants: [{ key: "document.get_all", scope: "own" }],
      },
    ];
    audit = Array.from({ length: 30 }, (_, index) => ({
      id: index + 1,
      created_date: new Date(Date.UTC(2026, 10, 1) + index * 3_600_000).toISOString(),
      action:
        index % 3 === 0 ? "user.logged_in" : index % 3 === 1 ? "user.updated" : "role.changed",
      actor_id: `actor-${(index % 4) + 1}0000000`,
      entity: index % 3 === 2 ? "Role" : "User",
      entity_id: String(index + 1),
      is_security: index % 3 === 0,
      ip_address: "127.0.0.1",
    }));
  };
  reset();

  const nextToken = (kind: string) => `${kind}-token-${(counter += 1)}-abcdefghij`;
  const levelOf = (code: string) => roles.find((role) => role.code === code)?.level ?? 0;

  function listRows(query: URLSearchParams): Reply {
    const q = (query.get("q") ?? "").toLowerCase();
    let list = rows.filter(
      (row) =>
        (q === "" || `${row.first_name} ${row.last_name} ${row.email}`.toLowerCase().includes(q)) &&
        (query.get("role_code") === null || row.role === query.get("role_code")) &&
        (query.get("account_status") === null ||
          row.account_status === query.get("account_status")),
    );
    const sort = query.get("sort") ?? "created_date";
    const dir = query.get("order") === "asc" ? 1 : -1;
    const key = (row: Row): string | number =>
      sort === "email"
        ? row.email
        : sort === "first_name"
          ? row.first_name
          : sort === "last_name"
            ? row.last_name
            : sort === "role_code"
              ? row.role
              : sort === "account_status"
                ? row.account_status
                : row.created;
    list = [...list].sort((a, b) => (key(a) < key(b) ? -dir : key(a) > key(b) ? dir : 0));
    const size = Number(query.get("size") ?? 50);
    const number = Number(query.get("page") ?? 1);
    const slice = list.slice((number - 1) * size, number * size).map((row) => ({
      id: row.id,
      first_name: row.first_name,
      lastName: row.last_name,
      full_name: `${row.first_name} ${row.last_name}`,
      email: row.email,
      role: row.role,
      account_status: row.account_status,
      language: row.language,
      // Like the backend: whether the actor may change this account (nobody manages their level or above)
      can_manage: row.role !== "super_admin",
    }));
    return page(slice, list.length, number, size);
  }
  const wire = (row: Row) => ({
    id: row.id,
    first_name: row.first_name,
    lastName: row.last_name,
    full_name: `${row.first_name} ${row.last_name}`,
    email: row.email,
    role: row.role,
    account_status: row.account_status,
    language: row.language,
    can_manage: row.role !== "super_admin",
  });

  /** Public routes (no session). `null`: not a route of this file. */
  function publicRoute(call: Call): Reply | null {
    const { method, path, body } = call;
    if (method === "GET" && path === "/app/capabilities")
      return ok(
        {
          ...CAPABILITIES,
          languages: languages(),
          notifications: { ...CAPABILITIES.notifications, languages: languages() },
          saas: {
            ...CAPABILITIES.saas,
            org_custom_roles: customRolesOn(),
            org_branding: tenancyState.branding,
            custom_domains: tenancyState.customDomains,
            sub_accounts: tenancyState.subAccounts,
            sub_account_billing: tenancyState.billing,
            support_access: supportAccess(),
            support_session_minutes: VISIT_MINUTES,
          },
          billing: billing(),
        },
        "What the backend offers (before the sign-in)",
      );
    if (method === "GET" && path === "/auth/password-policy")
      return ok(POLICY, "Get Entry Successful");
    if (method === "POST" && path === "/auth/register") {
      const email = String(body.email ?? "");
      const rules = failedRules(String(body.password ?? ""), [
        String(body.first_name ?? ""),
        String(body.last_name ?? ""),
        email.split("@")[0] ?? "",
      ]);
      if (rules.length > 0) return policyRefusal(rules);
      if (!EMAIL_REGEX.test(email)) return refuse(400, "Message Missed : email is not valid");
      tokens.register.push({ token: nextToken("reg"), email, used: false });
      registerLanguage = typeof body.language === "string" ? body.language : null;
      return ok({ email }, "Check your email to activate the account");
    }
    if (method === "POST" && path === "/auth/resend_confirmation") {
      const email = String(body.email ?? "").toLowerCase();
      resends.push(email);
      if (tokens.register.some((item) => item.email === email && !item.used))
        tokens.register.push({ token: nextToken("reg"), email, used: false });
      return ok(null, "If the account is waiting to be confirmed, an email was sent");
    }
    const changeLink = /^\/me\/email\/confirm\/(.+)$/.exec(path);
    if (method === "GET" && changeLink) {
      const entry = tokens.emailChange.find((item) => item.token === changeLink[1] && !item.used);
      if (entry === undefined)
        return reason(401, "link_invalid", "The link is not valid or expired");
      entry.used = true;
      const row = rows.find((item) => item.email === entry.from);
      if (row !== undefined) row.email = entry.to;
      pendingEmail.delete(entry.from);
      return {
        status: 200,
        body: envelope(200, "Success", null),
        headers: { "x-end-sessions": entry.from },
      };
    }
    const unsubscribe = /^\/email\/(unsubscribe|resubscribe)\/(.+)$/.exec(path);
    if (unsubscribe) {
      if (unsubscribe[2] !== UNSUBSCRIBE_TOKEN)
        return reason(401, "link_invalid", "The link is not valid");
      if (method === "POST")
        unsubscribeStatus = unsubscribe[1] === "resubscribe" ? "ok" : "unsubscribed";
      return ok({
        email_status: unsubscribeStatus,
        subscribed: unsubscribeStatus === "ok",
        language: "en",
      });
    }
    const confirm = /^\/confirmation_register\/(.+)$/.exec(path);
    if (method === "GET" && confirm) {
      const entry = tokens.register.find((item) => item.token === confirm[1] && !item.used);
      if (entry === undefined) return refuse(400, "The link is not valid or expired");
      entry.used = true;
      return ok({ email: entry.email }, "Register Successful");
    }
    if (method === "POST" && path === "/forgot_password") {
      const email = String(body.email ?? "").toLowerCase();
      if (USERS.some((user) => user.email === email))
        tokens.forgot.push({ token: nextToken("rst"), email, used: false });
      return ok(null, "If the account exists, an email was sent with the next steps");
    }
    const verify = /^\/verify_forgot_password\/(.+)$/.exec(path);
    if (method === "GET" && verify) {
      const entry = tokens.forgot.find((item) => item.token === verify[1] && !item.used);
      return entry === undefined
        ? refuse(400, "The link is not valid or expired")
        : ok({ email: entry.email });
    }
    const resetPath = /^\/reset_password\/(.+)$/.exec(path);
    if (method === "POST" && resetPath) {
      const entry = tokens.forgot.find((item) => item.token === resetPath[1] && !item.used);
      if (entry === undefined) return refuse(400, "The link is not valid or expired");
      const rules = failedRules(String(body.password ?? ""), [entry.email.split("@")[0] ?? ""]);
      if (rules.length > 0) return policyRefusal(rules);
      entry.used = true;
      return {
        status: 200,
        body: envelope(200, "Success", { email: entry.email }),
        headers: { "x-end-sessions": entry.email },
      };
    }
    return null;
  }

  function permissionsFor(role: Role) {
    return role.grants;
  }

  /** Routes of a signed-in user. `null`: not a route of this file. */
  function actorRoute(call: Call, actor: Actor): Reply | null {
    const { method, path, query, body } = call;
    const email = actor.user.email;

    if (method === "GET" && path === "/auth/2fa/status") {
      const state = twoFactor.get(email);
      return ok({
        enabled: state?.enabled ?? actor.user.twoFactor,
        required_by_role: false,
        recovery_codes_left: state?.enabled ? 10 : 0,
      });
    }
    if (method === "POST" && path === "/auth/2fa/setup") {
      twoFactor.set(email, { enabled: false, pending: true });
      return ok({
        otpauth_uri: `otpauth://totp/Tenshi:${email}?secret=JBSWY3DPEHPK3PXP&issuer=Tenshi`,
        secret: "JBSWY3DPEHPK3PXP",
        issuer: "Tenshi",
        account: email,
      });
    }
    if (method === "POST" && path === "/auth/2fa/confirm") {
      if (body.code !== TEST_CODE) return refuse(401, "Incorrect or expired code");
      twoFactor.set(email, { enabled: true, pending: false });
      return ok(
        {
          recovery_codes: Array.from(
            { length: 10 },
            (_, index) => `ABCD-${String(index).padStart(4, "0")}-WXYZ`,
          ),
        },
        "Two-factor authentication is on",
      );
    }
    if (method === "POST" && path === "/auth/2fa/disable") {
      if (
        body.password !== TEST_PASSWORD ||
        (body.code !== TEST_CODE && body.code !== TEST_RECOVERY_CODE)
      )
        return refuse(401, "Confirm it is you: the password and a valid code");
      twoFactor.set(email, { enabled: false, pending: false });
      return ok(null, "Two-factor authentication is off");
    }
    if (method === "GET" && path === "/privacy/consents")
      return ok(consents, "Get Entries Successful");
    if (method === "POST" && path === "/privacy/consents") {
      const entry = {
        type: String(body.type),
        version: String(body.version),
        granted_at: new Date().toISOString(),
        revoked_at: null,
        active: true,
      };
      consents = [...consents.filter((item) => item.type !== entry.type), entry];
      return ok(entry, "Consent saved");
    }
    const revoke = /^\/privacy\/consents\/(.+)$/.exec(path);
    if (method === "DELETE" && revoke) {
      consents = consents.map((item) =>
        item.type === revoke[1]
          ? { ...item, active: false, revoked_at: new Date().toISOString() }
          : item,
      );
      return ok({ type: revoke[1], revoked: 1 }, "Consent revoked");
    }
    if (method === "GET" && path === "/privacy/export") {
      return ok(
        {
          generated_at: new Date().toISOString(),
          user_id: email,
          sections: {
            profile: {
              first_name: actor.user.name.split(" ")[0],
              last_name: actor.user.name.split(" ")[1],
              email,
            },
          },
        },
        "Get Entry Successful",
      );
    }
    if (method === "DELETE" && path === "/privacy/account") {
      if (actor.user.role.system_key === "super_admin")
        return reason(409, "last_super_admin", "The last active super admin cannot be deleted");
      if (body.password !== TEST_PASSWORD && body.code !== TEST_CODE)
        return refuse(401, "Confirm it is you: send your password");
      return {
        status: 200,
        body: envelope(200, "Success", null, "The account was closed and its personal data erased"),
        headers: { "x-end-sessions": email },
      };
    }

    // The profile and the password of the signed-in user (backend 2.1d): no permission, always about the token
    if (path === "/me/profile" && (method === "GET" || method === "PUT")) {
      const row = rows.find((item) => item.email === email);
      if (row === undefined) return refuse(400, "The account does not exist");
      const extras = selfExtras.get(email) ?? { phone: null, picture: null };
      if (method === "PUT") {
        const text = (value: unknown, max: number) =>
          typeof value === "string" && value.trim().length <= max ? value.trim() : undefined;
        for (const field of ["first_name", "last_name"] as const) {
          if (field in body && (text(body[field], 250) ?? "") === "")
            return reply400("The field is not valid", field);
        }
        if ("language" in body && (text(body.language, 10) ?? "") === "")
          return reply400("The field is not valid", "language");
        const picture = body.profile_picture_url;
        if (
          typeof picture === "string" &&
          picture !== "" &&
          !/^(https?:\/\/|\/(?!\/))/.test(picture)
        )
          return reply400("The picture must be an http(s) link or a path", "profile_picture_url");
        if ("news_emails" in body) {
          if (typeof body.news_emails !== "boolean")
            return reply400("Not a boolean", "news_emails");
          const status = emailStatus.get(email) ?? "ok";
          if (body.news_emails && (status === "bounced" || status === "complained"))
            return reason(409, "email_undeliverable", "The address cannot receive email");
          emailStatus.set(email, body.news_emails ? "ok" : "unsubscribed");
        }
        if (typeof body.first_name === "string") row.first_name = body.first_name.trim();
        if (typeof body.last_name === "string") row.last_name = body.last_name.trim();
        if (typeof body.language === "string") row.language = body.language.trim();
        if ("phone_number" in body) extras.phone = text(body.phone_number, 250) || null;
        if ("profile_picture_url" in body) extras.picture = text(picture, 500) || null;
        selfExtras.set(email, extras);
      }
      return ok(
        {
          id: row.id,
          first_name: row.first_name,
          last_name: row.last_name,
          full_name: `${row.first_name} ${row.last_name}`,
          email: row.email,
          user_name: row.email.split("@")[0],
          phone_number: extras.phone,
          pending_email: pendingEmail.get(email) ?? null,
          email_status: emailStatus.get(email) ?? "ok",
          news_emails: (emailStatus.get(email) ?? "ok") === "ok",
          language: row.language,
          profile_picture_url: extras.picture,
          role: row.role,
          account_status: row.account_status,
        },
        method === "PUT" ? "Profile updated" : "Get Entry Successful",
      );
    }
    if (method === "POST" && path === "/me/email") {
      const target = String(body.new_email ?? "").toLowerCase();
      if (body.current_password !== (passwords.get(email) ?? TEST_PASSWORD))
        return reason(400, "current_password_wrong", "The current password is not correct");
      if (!EMAIL_REGEX.test(target))
        return {
          status: 400,
          body: envelope(
            400,
            "Bad Request",
            { field: "new_email", reason: "invalid_email" },
            "The email is not valid",
          ),
        };
      if (target === email)
        return reason(400, "same_as_current_email", "That is already your email");
      if (rows.some((item) => item.email === target) || USERS.some((user) => user.email === target))
        return reason(409, "email_in_use", "That email is already in use");
      pendingEmail.set(email, target);
      tokens.emailChange.push({ token: nextToken("eml"), from: email, to: target, used: false });
      return ok({ pending_email: target }, "A link was sent to the new email");
    }
    if (method === "POST" && path === "/me/password") {
      const current = passwords.get(email) ?? TEST_PASSWORD;
      if (typeof body.current_password !== "string" || typeof body.new_password !== "string")
        return refuse(400, "The required fields are missing");
      if ((failedCurrent.get(email) ?? 0) >= 5)
        return {
          status: 429,
          body: envelope(429, "Too Many Requests", null, "The account is locked for a while"),
          headers: { "retry-after": "60" },
        };
      if (body.current_password !== current) {
        failedCurrent.set(email, (failedCurrent.get(email) ?? 0) + 1);
        return reason(400, "current_password_wrong", "The current password is not correct");
      }
      const rules = failedRules(body.new_password, [email.split("@")[0] ?? ""]);
      if (rules.length > 0) return policyRefusal(rules);
      if (body.new_password === current)
        return reason(
          400,
          "same_as_current",
          "The new password must be different from the current one",
        );
      passwords.set(email, body.new_password);
      failedCurrent.set(email, 0);
      return ok(null, "Your password was changed. Your other sessions were closed");
    }
    // Users
    if (method === "GET" && path === "/User/get_all") return listRows(query);
    if (method === "GET" && path === "/User/get") {
      const row = rows.find((item) => item.id === query.get("id"));
      return row === undefined ? refuse(400, "The account does not exist") : ok(wire(row));
    }
    if (method === "POST" && path === "/User/add") {
      const rules = failedRules(String(body.password ?? ""), [
        String(body.first_name ?? ""),
        String(body.last_name ?? ""),
      ]);
      if (rules.length > 0) return policyRefusal(rules);
      const role = String(body.role_code ?? "client");
      if (levelOf(role) >= actor.user.role.level && actor.user.role.system_key !== "super_admin")
        return refuse(403, "The role is not below the level of the actor");
      const row: Row = {
        id: `n-${(counter += 1)}`,
        first_name: String(body.first_name),
        last_name: String(body.last_name),
        email: String(body.email),
        role,
        account_status: "active",
        language: "en",
        created: Date.now(),
      };
      rows.push(row);
      return ok(wire(row));
    }
    if (method === "PUT" && path === "/User/edit") {
      if (typeof body.password === "string") {
        const rules = failedRules(body.password, [email.split("@")[0] ?? ""]);
        if (rules.length > 0) return policyRefusal(rules);
        return ok(null, "Password changed");
      }
      const row = rows.find((item) => item.id === query.get("id"));
      if (row === undefined) return refuse(400, "The account does not exist");
      if (typeof body.first_name === "string") row.first_name = body.first_name;
      if (typeof body.last_name === "string") row.last_name = body.last_name;
      if (typeof body.email === "string") row.email = body.email;
      if (typeof body.account_status === "string") row.account_status = body.account_status;
      return ok(wire(row));
    }
    if (method === "DELETE" && path === "/User/delete") {
      const row = rows.find((item) => item.id === query.get("id"));
      if (row === undefined) return refuse(400, "The account does not exist");
      rows = rows.filter((item) => item !== row);
      return ok(wire(row));
    }
    const roleOf = /^\/users\/([^/]+)\/role$/.exec(path);
    if (method === "PUT" && roleOf) {
      const row = rows.find((item) => item.id === roleOf[1]);
      const code = String(body.role_code ?? "");
      if (row === undefined) return refuse(400, "The account does not exist");
      if (levelOf(code) >= actor.user.role.level && actor.user.role.system_key !== "super_admin")
        return reason(
          403,
          "permission_not_held",
          "You cannot give a role whose permissions you do not fully hold",
        );
      row.role = code;
      return ok(null, "Role changed");
    }
    const sessionsOf = /^\/users\/([^/]+)\/sessions(?:\/([^/]+))?$/.exec(path);
    if (sessionsOf && method === "GET") {
      return page(
        [
          {
            id: "s-1",
            method: "password",
            ip_address: "10.0.0.7",
            user_agent: "Mock browser",
            started_at: "2026-11-30T10:00:00.000Z",
            last_activity_at: "2026-11-30T11:00:00.000Z",
            active: true,
          },
        ],
        1,
        1,
        100,
      );
    }
    if (sessionsOf && method === "DELETE") return ok(null, "Sessions closed");

    // Roles and permissions
    if (method === "GET" && path === "/permissions") {
      const texts = PERMISSION_NAMES[call.headers?.["accept-language"] ?? "en"];
      // `audit.get_all` declares no text: its name is null and the web shows the key
      return ok(
        CATALOG.map((row) => ({
          ...row,
          name: row.key === "audit.get_all" ? null : (texts?.[row.key] ?? row.description),
        })),
        "Get Entries Successful",
      );
    }
    if (method === "GET" && path === "/roles") {
      const q = (query.get("q") ?? "").toLowerCase();
      let list = roles.filter(
        (role) => q === "" || `${role.code} ${role.name}`.toLowerCase().includes(q),
      );
      for (const flag of ["is_public", "is_default"] as const) {
        const wanted = query.get(flag);
        if (wanted !== null) list = list.filter((role) => String(role[flag]) === wanted);
      }
      const sort = query.get("sort") ?? "level";
      const dir = query.get("order") === "asc" ? 1 : -1;
      list = [...list].sort((a, b) => {
        const left = sort === "name" ? a.name : sort === "code" ? a.code : a.level;
        const right = sort === "name" ? b.name : sort === "code" ? b.code : b.level;
        return left < right ? -dir : left > right ? dir : 0;
      });
      return page(
        // Like the backend: the roles the actor may give (never the super admin)
        list.map((role) => ({
          ...role,
          permission_count: role.grants.length,
          can_assign: role.system_key !== "super_admin",
        })),
        list.length,
        1,
        Number(query.get("size") ?? 50),
      );
    }
    if (method === "POST" && path === "/roles") {
      if (roles.some((role) => role.code === body.code))
        return refuse(400, "A role with that code already exists");
      roles.push({
        code: String(body.code),
        name: String(body.name),
        description: String(body.description ?? ""),
        level: Number(body.level),
        system_key: null,
        is_public: body.is_public === true,
        is_default: body.is_default === true,
        is_org_assignable: body.is_org_assignable === true,
        grants: [],
      });
      return ok(null, "Role created");
    }
    const roleRoute = /^\/roles\/([^/]+)(\/permissions)?$/.exec(path);
    if (roleRoute) {
      const role = roles.find((item) => item.code === decodeURIComponent(roleRoute[1] ?? ""));
      if (role === undefined)
        return { status: 404, body: envelope(404, "Not Found", null, "The role does not exist") };
      if (method === "GET")
        return ok({
          ...role,
          permission_count: role.grants.length,
          permissions: permissionsFor(role),
        });
      if (method === "PUT" && roleRoute[2] !== undefined) {
        const wanted = Array.isArray(body.permissions)
          ? (body.permissions as { key: string; scope: "all" | "own" }[])
          : [];
        if (wanted.some((item) => item.key === "billing.refund"))
          return reason(
            403,
            "permission_not_held",
            "You cannot give a permission you do not fully hold: billing.refund",
          );
        role.grants = wanted;
        return ok(null, "Permissions saved");
      }
      if (method === "PUT") {
        role.name = String(body.name ?? role.name);
        role.description = String(body.description ?? role.description);
        role.level = Number(body.level ?? role.level);
        return ok(null, "Role updated");
      }
      if (method === "DELETE") {
        roles = roles.filter((item) => item !== role);
        return ok(null, "Role deleted");
      }
    }

    if (method === "GET" && path === "/audit") {
      let list = audit.filter(
        (row) =>
          (query.get("security") === null || String(row.is_security) === query.get("security")) &&
          // The topic "access" is the one of the sign-ins and the security events
          (query.get("topic") === null ||
            (query.get("topic") === "access") === row.action.startsWith("user.logged")) &&
          (query.get("q") === null ||
            `${row.action} ${row.entity}`
              .toLowerCase()
              .includes((query.get("q") ?? "").toLowerCase())) &&
          (query.get("from") === null || row.created_date >= (query.get("from") ?? "")) &&
          (query.get("to") === null ||
            row.created_date <= `${query.get("to") ?? ""}T23:59:59.999Z`),
      );
      const dir = query.get("order") === "asc" ? 1 : -1;
      list = [...list].sort((a, b) =>
        a.created_date < b.created_date ? -dir : a.created_date > b.created_date ? dir : 0,
      );
      const size = Number(query.get("size") ?? 50);
      const number = Number(query.get("page") ?? 1);
      return page(list.slice((number - 1) * size, number * size), list.length, number, size);
    }
    const templateReply = templates.route(call);
    if (templateReply !== null) return templateReply;
    if (method === "GET" && path === "/usernotification/mine") {
      const size = Number(query.get("size") ?? 10);
      const number = Number(query.get("page") ?? 1);
      return page(bell.slice((number - 1) * size, number * size), bell.length, number, size);
    }
    if (method === "GET" && path === "/usernotification/unread_count")
      return ok({ unread: bell.filter((row) => row.is_read !== true).length });
    if (method === "PUT" && path === "/usernotification/mark_read") {
      const mine = bell.find((row) => row.id === Number(query.get("id")));
      if (mine === undefined) return refuse(404, "Does not exist");
      mine.is_read = true;
      return ok(mine);
    }
    if (method === "PUT" && path === "/usernotification/read_all") {
      const marked = bell.filter((row) => row.is_read !== true).length;
      for (const row of bell) row.is_read = true;
      return ok({ marked });
    }
    return null;
  }

  return {
    reset,
    publicRoute,
    actorRoute,
    /** Test control: the notices the platform sends by itself are in the list too. */
    addSystemNotices: templates.addSystemNotices,
    /** Test control: someone else writes a version of a template (`POST /Notification/add`). */
    addTemplate: (body: Record<string, unknown>) => {
      templates.route({
        method: "POST",
        path: "/Notification/add",
        query: new URLSearchParams(),
        body,
      });
    },
    /**
     * Test control: the notices of a smaller plan (`plan_fit`) or the ones of what happened with the billing (`billing`), at
     * the top of the bell. Like the backend, each one says where its button goes and what it says.
     */
    addNotices: (kind: "plan_fit" | "billing") => {
      const now = Date.now();
      bell.unshift(
        ...NOTICES[kind].map((notice, index) => ({
          id: (kind === "billing" ? 800 : 900) + index,
          ...notice,
          notification_message: notice.subject,
          is_read: false,
          created_date: new Date(now - (index + 1) * 60_000).toISOString(),
        })),
      );
    },
    tokens: () => ({
      register: tokens.register.at(-1)?.token ?? null,
      registerLanguage,
      forgot: tokens.forgot.at(-1)?.token ?? null,
      emailChange: tokens.emailChange.at(-1)?.token ?? null,
      unsubscribe: UNSUBSCRIBE_TOKEN,
      resends,
    }),
    sessionRow: (sid: string, current: boolean, agent: string) => ({
      id: sid,
      method: "password",
      provider: null,
      two_factor: false,
      ip_address: "10.0.0.9",
      user_agent: agent,
      device: agent,
      started_at: "2026-11-30T10:00:00.000Z",
      last_activity_at: "2026-11-30T11:00:00.000Z",
      active: true,
      current,
    }),
  };
}
