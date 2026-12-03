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
}

const base = {
  ui: [],
  modules: ["users", "documents", "roles", "audit", "privacy", "notification"],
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

export const USERS: readonly MockUser[] = [
  {
    ...base,
    email: "ana.client@example.com",
    name: "Ana Rojas",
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
    permissions: platformPermissions,
    ui: ["ui.users"],
  },
  {
    ...base,
    email: "adam.admin@example.com",
    name: "Adam Admin",
    role: { code: "admin", name: "Administrator", level: 80, system_key: "admin" },
    tenancy: "single",
    permissions: platformPermissions,
  },
  {
    ...base,
    email: "olga.owner@example.com",
    name: "Olga Owner",
    role: { code: "org_owner", name: "Owner", level: 70, system_key: "owner" },
    tenancy: "multi",
    organizations: [
      { id: "org-1", name: "Acme Inc.", role: "org_owner" },
      { id: "org-2", name: "Globex", role: "org_owner" },
    ],
    permissions: { "organization_member.get_all": "all" },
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
];

export const findUser = (email: string): MockUser | undefined =>
  USERS.find((user) => user.email === email.trim().toLowerCase());
