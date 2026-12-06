import type { MockUser } from "./users";

/**
 * The roles of the companies in the mock, as backend 2.1j has them: only the owner and the member are in every
 * company. Acme (org-1) also has a manager, a support role and a billing role that the company cannot give. There is
 * NO administrator anywhere: the web must never assume one exists.
 */
export interface MockRole {
  code: string;
  name: string;
  level: number;
  /** The company can give it to members and in invitations. */
  assignable: boolean;
  /** The code and system key that `/me/context` shows for a person who holds it. */
  contextCode: string;
  systemKey: "owner" | null;
  permissions: readonly string[];
}

const OWNER_PERMISSIONS = [
  "organization.update",
  "organization.close",
  "organization.member_read",
  "organization.member_manage",
  "organization.invite",
  "organization.transfer",
] as const;

export const OWNER: MockRole = {
  code: "owner",
  name: "Owner",
  level: 70,
  assignable: false,
  contextCode: "org_owner",
  systemKey: "owner",
  permissions: OWNER_PERMISSIONS,
};
export const MEMBER: MockRole = {
  code: "member",
  name: "Member",
  level: 20,
  assignable: true,
  contextCode: "member",
  systemKey: null,
  permissions: [],
};
const MANAGER: MockRole = {
  code: "manager",
  name: "Manager",
  level: 50,
  assignable: true,
  contextCode: "manager",
  systemKey: null,
  permissions: ["organization.member_read", "organization.member_manage", "organization.invite"],
};
const SUPPORT: MockRole = {
  code: "support",
  name: "Support",
  level: 30,
  assignable: true,
  contextCode: "support",
  systemKey: null,
  permissions: ["organization.member_read"],
};
const BILLING: MockRole = {
  code: "billing",
  name: "Billing viewer",
  level: 25,
  assignable: false,
  contextCode: "billing",
  systemKey: null,
  permissions: [],
};

/** The roles a company has. */
export const rolesOf = (organizationId: string): readonly MockRole[] =>
  organizationId === "org-1" ? [OWNER, MANAGER, SUPPORT, BILLING, MEMBER] : [OWNER, MEMBER];

export const roleOf = (organizationId: string, code: string): MockRole | undefined =>
  rolesOf(organizationId).find((role) => role.code === code);

/**
 * What `/me/context` says for a person working in a company: the role they hold there and what it allows. Someone
 * with no membership (the people who run the platform) keeps what their account has.
 */
export function effectiveOf(
  user: MockUser,
  organizationId: string | null,
  membershipRole: string | null,
): { role: MockUser["role"]; permissions: Record<string, "all" | "own"> } {
  const role =
    organizationId === null || membershipRole === null
      ? undefined
      : roleOf(organizationId, membershipRole);
  if (user.tenancy !== "multi" || role === undefined)
    return { role: user.role, permissions: user.permissions };
  return {
    role: {
      code: role.contextCode,
      name: role.name,
      level: role.level,
      system_key: role.systemKey,
    },
    permissions: Object.fromEntries(role.permissions.map((key) => [key, "all" as const])),
  };
}
