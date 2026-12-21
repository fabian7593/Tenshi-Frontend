/** Invented users of the mock backend. The password is a test value that exists only in this mock. */
export const TEST_PASSWORD = "Correct-horse-battery-1";
export const TEST_CODE = "123456";
export const TEST_RECOVERY_CODE = "AAAA-BBBB-CCCC";

export interface MockUser {
  email: string;
  name: string;
  role: { code: string; name: string; level: number; system_key: string | null };
  tenancy: "single" | "multi";
  organizations: { id: string; name: string; role: string }[];
  permissions: Record<string, "all" | "own">;
  ui: string[];
  modules: string[];
  twoFactor: boolean;
  /** Multi-tenant accounts only: false when the platform role or the app does not let the account create a company. */
  canCreateCompany?: boolean;
  /** The email of the account is proven (`verified_at`): only then the backend lists its invitations. */
  emailVerified?: boolean;
}

const base = {
  ui: [],
  modules: ["users", "documents", "roles", "audit", "privacy", "notification", "organizations"],
  twoFactor: false,
  organizations: [],
};

const platformPermissions: Record<string, "all" | "own"> = {
  "user.get_all": "all",
  "user.create": "all",
  "user.update": "all",
  "user.delete": "all",
  "role.assign": "all",
  "role.get_all": "all",
  "role.manage": "all",
  "session.read": "all",
  "session.revoke": "all",
  "audit.get_all": "all",
  "notification.get_all": "all",
  "notification.get_by_id": "all",
  "notification.create": "all",
  "notification.update": "all",
  "notification.delete": "all",
};

/** The subscriptions of everyone: platform permissions (a company never holds them). */
const subscriptionPermissions: Record<string, "all" | "own"> = {
  "subscription.get_all": "all",
  "subscription.create": "all",
  "subscription.update": "all",
};

/** The payments of everyone (read and decide) and the coupons: platform permissions (a company never holds them). */
const paymentPermissions: Record<string, "all" | "own"> = {
  "payment.get_all": "all",
  "payment.get_by_id": "all",
  "payment.update": "all",
};
const couponPermissions: Record<string, "all" | "own"> = {
  "coupon.get_all": "all",
  "coupon.get_by_id": "all",
  "coupon.create": "all",
  "coupon.update": "all",
  "coupon.delete": "all",
};

/** The credits of the platform (packs, rates, wallets) and the business metrics: platform permissions. */
const creditPermissions: Record<string, "all" | "own"> = {
  "credit_pack.get_all": "all",
  "credit_pack.get_by_id": "all",
  "credit_pack.create": "all",
  "credit_pack.update": "all",
  "credit_pack.delete": "all",
  "ai_credit_rate.get_all": "all",
  "ai_credit_rate.get_by_id": "all",
  "ai_credit_rate.create": "all",
  "ai_credit_rate.update": "all",
  "ai_credit_rate.delete": "all",
  "credit_action_price.get_all": "all",
  "credit_action_price.get_by_id": "all",
  "credit_action_price.update": "all",
  "credits.read": "all",
  "credits.adjust": "all",
  "subscription.metrics_read": "all",
};

const ownerPermissions: Record<string, "all" | "own"> = {
  "organization.update": "all",
  "organization.close": "all",
};
const ownerRole = { code: "owner", name: "Owner", level: 70, system_key: "owner" };
const clientRole = { code: "client", name: "Client", level: 10, system_key: "client" };

export const USERS: readonly MockUser[] = [
  {
    ...base,
    email: "ana.client@example.com",
    name: "Ana Rojas",
    modules: [...base.modules, "oauth", "billing", "credits"],
    role: { code: "client", name: "Client", level: 10, system_key: "client" },
    tenancy: "single",
    permissions: { "document.get_one": "own", "user.update": "all" },
  },
  {
    ...base,
    email: "sam.super@example.com",
    name: "Sam Super",
    role: { code: "super_admin", name: "Super admin", level: 100, system_key: "super_admin" },
    tenancy: "single",
    modules: [...base.modules, "billing", "credits"],
    permissions: {
      ...platformPermissions,
      ...creditPermissions,
      "plan.get_all": "all",
      "plan.create": "all",
      "plan.update": "all",
      "plan_price.create": "all",
      "plan_price.update": "all",
      ...subscriptionPermissions,
      ...paymentPermissions,
      ...couponPermissions,
    },
    ui: ["ui.users"],
  },
  {
    ...base,
    email: "paula.payments@example.com",
    name: "Paula Payments",
    role: { code: "admin", name: "Administrator", level: 80, system_key: "admin" },
    tenancy: "single",
    modules: [...base.modules, "billing"],
    // Reads the payments and the coupons, and decides nothing
    permissions: {
      ...platformPermissions,
      "payment.get_all": "all",
      "payment.get_by_id": "all",
      "coupon.get_all": "all",
      "coupon.get_by_id": "all",
    },
  },
  {
    ...base,
    email: "adam.admin@example.com",
    name: "Adam Admin",
    role: { code: "admin", name: "Administrator", level: 80, system_key: "admin" },
    tenancy: "single",
    permissions: platformPermissions,
    // The modules of the backend are the project's, the same for everybody: billing is on here too (spec 130, rule 1:
    // a page of a module that is off answers 404, and one without the permission says "no access")
    modules: [...base.modules, "billing"],
  },
  {
    ...base,
    email: "olga.owner@example.com",
    name: "Olga Owner",
    role: { code: "org_owner", name: "Owner", level: 70, system_key: "owner" },
    tenancy: "multi",
    modules: [...base.modules, "billing", "credits"],
    organizations: [
      { id: "org-1", name: "Acme Inc.", role: "owner" },
      { id: "org-2", name: "Globex", role: "owner" },
    ],
    permissions: { ...ownerPermissions, "organization_member.get_all": "all" },
  },
  {
    ...base,
    email: "rita.reader@example.com",
    name: "Rita Reader",
    role: { code: "admin", name: "Administrator", level: 80, system_key: "admin" },
    tenancy: "single",
    permissions: { "notification.get_all": "all", "notification.get_by_id": "all" },
  },
  {
    ...base,
    email: "tessa.twofactor@example.com",
    name: "Tessa Two",
    role: { code: "client", name: "Client", level: 10, system_key: "client" },
    tenancy: "single",
    permissions: {},
    twoFactor: true,
  },
  {
    ...base,
    email: "mia.member@example.com",
    name: "Mia Member",
    role: { code: "member", name: "Member", level: 20, system_key: null },
    tenancy: "multi",
    modules: [...base.modules, "billing", "credits"],
    organizations: [{ id: "org-1", name: "Acme Inc.", role: "member" }],
    permissions: {},
    canCreateCompany: false,
  },
  {
    ...base,
    email: "mara.manager@example.com",
    name: "Mara Manager",
    role: { code: "manager", name: "Manager", level: 50, system_key: null },
    tenancy: "multi",
    organizations: [{ id: "org-1", name: "Acme Inc.", role: "manager" }],
    permissions: {},
  },
  {
    ...base,
    email: "sol.support@example.com",
    name: "Sol Support",
    role: { code: "support", name: "Support", level: 30, system_key: null },
    tenancy: "multi",
    organizations: [{ id: "org-1", name: "Acme Inc.", role: "support" }],
    permissions: {},
  },
  {
    ...base,
    email: "omar.owner@example.com",
    name: "Omar Owner",
    role: ownerRole,
    tenancy: "multi",
    organizations: [{ id: "org-3", name: "Initech", role: "owner" }],
    permissions: ownerPermissions,
  },
  {
    ...base,
    email: "carl.closer@example.com",
    name: "Carl Closer",
    role: ownerRole,
    tenancy: "multi",
    modules: [...base.modules, "billing"],
    organizations: [{ id: "org-5", name: "Hooli", role: "owner" }],
    permissions: ownerPermissions,
  },
  {
    ...base,
    email: "nora.nocompany@example.com",
    name: "Nora New",
    role: clientRole,
    tenancy: "multi",
    permissions: {},
    emailVerified: true,
  },
  {
    ...base,
    email: "ivan.invited@example.com",
    name: "Ivan Invited",
    role: clientRole,
    tenancy: "multi",
    permissions: {},
    emailVerified: true,
  },
  {
    ...base,
    email: "wes.waiting@example.com",
    name: "Wes Waiting",
    role: clientRole,
    tenancy: "multi",
    permissions: {},
    canCreateCompany: false,
  },
  {
    ...base,
    email: "sue.super@example.com",
    name: "Sue Super",
    role: { code: "super_admin", name: "Super admin", level: 100, system_key: "super_admin" },
    tenancy: "multi",
    permissions: {
      ...platformPermissions,
      "organization.get_all": "all",
      "organization.update": "all",
      "organization.close": "all",
      "organization.suspend": "all",
      "organization.support_access": "all",
      ...subscriptionPermissions,
      ...paymentPermissions,
      ...creditPermissions,
    },
    modules: [...base.modules, "billing", "credits"],
    ui: ["ui.users"],
  },
];

export const findUser = (email: string): MockUser | undefined =>
  USERS.find((user) => user.email === email.trim().toLowerCase());
