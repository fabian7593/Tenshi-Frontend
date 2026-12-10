import { describe, expect, it } from "vitest";
import { makeContext } from "../../../test/helpers";
import { canOpen, filterNav, tabsOf, type SessionContext } from "@/lib/session";
import { parseTableState, toBackendQuery } from "@/lib/table";
import { allNav } from "../navigation";
import {
  MEMBERS_TABLE,
  canManageMember,
  canTransferTo,
  firstOrgTab,
  isAlone,
  memberEmail,
  memberName,
  offeredRoles,
  orgTabs,
  readId,
  readRoleCode,
  visibleRoleName,
  type MemberRow,
  type RoleOption,
} from "./members-rules";

// A company with NO administrator: only the owner, a support role and the member. Nothing assumes an admin exists.
const ROLES: RoleOption[] = [
  { code: "owner", name: "Owner", level: 70, assignable: false },
  { code: "support", name: "Support", level: 30, assignable: true },
  { code: "billing", name: "Billing viewer", level: 25, assignable: false },
  { code: "member", name: "Member", level: 20, assignable: true },
];

const row = (id: string, userId: string, roleCode: string, name: string | null): MemberRow => ({
  id,
  userId,
  roleCode,
  status: "active",
  pausedByPlan: false,
  firstName: name === null ? null : (name.split(" ")[0] ?? null),
  lastName: name === null ? null : (name.split(" ")[1] ?? null),
  email: name === null ? null : `${userId}@example.com`,
  since: `2026-11-0${id}T10:00:00.000Z`,
});

const as = (
  level: number,
  permissions: string[],
  systemKey: "owner" | null = null,
): SessionContext =>
  makeContext({
    user: { id: "me", email: "me@example.com", name: "Me Myself" },
    role: { code: "x", name: "X", level, systemKey },
    tenancy: "multi",
    organization: { id: "org-1", name: "Acme", role: "x", closesAt: null, kind: "standard" },
    permissions: new Map(permissions.map((key) => [key, "all"] as const)),
  });

describe("the roles a person is offered", () => {
  it("offers only the roles the company can give and that are below the person", () => {
    expect(offeredRoles(ROLES, 70).map((role) => role.code)).toEqual(["support", "member"]);
    expect(offeredRoles(ROLES, 30).map((role) => role.code)).toEqual(["member"]);
    expect(offeredRoles(ROLES, 20)).toEqual([]);
  });

  it("never offers the role of the person nor a higher one", () => {
    expect(offeredRoles(ROLES, 30).some((role) => role.level >= 30)).toBe(false);
  });

  it("names only the roles the person can see", () => {
    expect(visibleRoleName(ROLES, "support")).toBe("Support");
    expect(visibleRoleName(ROLES, "org_owner_hidden")).toBeNull();
  });
});

describe("who may act on a member", () => {
  const manager = as(50, ["organization.member_read", "organization.member_manage"]);
  it("lets a manager change someone below, never themselves, never a role above", () => {
    expect(canManageMember(row("1", "x", "member", "X"), ROLES, manager)).toBe(true);
    expect(canManageMember(row("2", "me", "support", "Me"), ROLES, manager)).toBe(false);
    // The owner is not in the list the manager sees: out of reach, and never named
    expect(canManageMember(row("3", "boss", "owner_code_unseen", "Boss"), ROLES, manager)).toBe(
      false,
    );
  });

  it("needs organization.member_manage", () => {
    const reader = as(50, ["organization.member_read"]);
    expect(canManageMember(row("1", "x", "member", "X"), ROLES, reader)).toBe(false);
  });

  it("offers the hand-over only to the owner, to another active member", () => {
    const owner = as(70, ["organization.transfer"], "owner");
    expect(canTransferTo(row("1", "x", "member", "X"), owner)).toBe(true);
    expect(canTransferTo(row("2", "me", "owner", "Me"), owner)).toBe(false);
    expect(canTransferTo({ ...row("3", "y", "member", "Y"), status: "suspended" }, owner)).toBe(
      false,
    );
    const manager = as(50, ["organization.transfer"], null);
    expect(canTransferTo(row("1", "x", "member", "X"), manager)).toBe(false);
    expect(canTransferTo(row("1", "x", "member", "X"), as(70, [], "owner"))).toBe(false);
  });
});

describe("which tabs each person gets", () => {
  it("shows each tab only with its permission and always the settings in a company", () => {
    expect(orgTabs(as(70, ["organization.member_read", "organization.invite"]), false)).toEqual({
      members: true,
      invitations: true,
      roles: false,
      settings: true,
    });
    expect(orgTabs(as(30, ["organization.member_read"]), false)).toEqual({
      members: true,
      invitations: false,
      roles: false,
      settings: true,
    });
    expect(orgTabs(as(20, []), false)).toEqual({
      members: false,
      invitations: false,
      roles: false,
      settings: true,
    });
  });

  it("goes to the first tab that opens", () => {
    expect(firstOrgTab(as(70, ["organization.member_read"]), false)).toBe("/org/members");
    expect(firstOrgTab(as(40, ["organization.invite"]), false)).toBe("/org/invitations");
    expect(firstOrgTab(as(20, []), false)).toBe("/org/settings");
  });

  it("adds the roles tab only with role_manage and custom roles turned on", () => {
    const owner = as(70, ["organization.member_read", "organization.role_manage"]);
    expect(orgTabs(owner, true).roles).toBe(true);
    expect(orgTabs(owner, false).roles).toBe(false);
    expect(orgTabs(as(70, ["organization.member_read"]), true).roles).toBe(false);
    expect(firstOrgTab(as(70, ["organization.role_manage"]), true)).toBe("/org/roles");
  });

  it("has no tab at all in a single-tenant app or without a company", () => {
    const single = { ...as(70, ["organization.member_read"]), tenancy: "single" as const };
    expect(orgTabs(single, true)).toEqual({
      members: false,
      invitations: false,
      roles: false,
      settings: false,
    });
    expect(firstOrgTab(single, true)).toBeNull();
    expect(firstOrgTab({ ...as(70, []), organization: null }, true)).toBeNull();
  });

  it("shows one company entry in the menu, with the tabs inside it by permission", () => {
    const ids = (context: SessionContext) =>
      filterNav(allNav, context).flatMap((group) => group.entries.map((entry) => entry.id));
    const tabIds = (context: SessionContext) =>
      tabsOf(allNav, { id: "org.home" }, context).map((entry) => entry.id);
    const reader = as(70, ["organization.member_read"]);
    expect(ids(reader)).toContain("org.home");
    expect(ids(reader)).not.toContain("org.members");
    expect(ids(reader)).not.toContain("org.settings");
    expect(tabIds(reader)).toEqual(["org.members", "org.settings"]);
    expect(tabIds(as(70, ["organization.invite"]))).toEqual(["org.invitations", "org.settings"]);
    const alone = {
      ...as(70, ["organization.member_read", "organization.invite"]),
      tenancy: "single" as const,
    };
    expect(ids(alone)).not.toContain("org.home");
    expect(tabIds(alone)).toEqual([]);
  });

  it("still closes the page of each tab to whoever lacks its permission", () => {
    expect(canOpen(allNav, as(70, ["organization.member_read"]), "/org/members")).toBe(true);
    expect(canOpen(allNav, as(70, []), "/org/members")).toBe(false);
    expect(canOpen(allNav, as(70, ["organization.member_read"]), "/org/invitations")).toBe(false);
    expect(canOpen(allNav, as(20, []), "/org/settings")).toBe(true);
  });
});

describe("the members list works on the server", () => {
  const context = as(70, ["organization.member_read"]);
  const state = (params: Record<string, string>) => parseTableState(params, MEMBERS_TABLE);

  it("shows first and last name, else the email, else nothing (the screen says: deleted account)", () => {
    expect(memberName(row("1", "ana", "member", "Ana Rojas"))).toBe("Ana Rojas");
    expect(memberName({ firstName: "Ana", lastName: null, email: "a@example.com" })).toBe("Ana");
    expect(memberName({ firstName: " ", lastName: "", email: "a@example.com" })).toBe(
      "a@example.com",
    );
    expect(memberName({ firstName: null, lastName: null, email: null })).toBeNull();
    expect(memberEmail({ email: null })).toBeNull();
    expect(memberEmail({ email: "a@example.com" })).toBe("a@example.com");
  });

  it("orders by name, email and date only (the backend orders by role code, so there is no role order)", () => {
    expect(MEMBERS_TABLE.sorts).toEqual(["name", "email", "created_date"]);
    expect(state({ sort: "role" }).sort).toBe("name");
    expect(state({ sort: "email", order: "desc" })).toMatchObject({ sort: "email", order: "desc" });
  });

  it("sends the page, the order, the search and the role filter to the backend", () => {
    const query = toBackendQuery(
      state({
        q: "soto",
        sort: "email",
        order: "desc",
        page: "2",
        size: "50",
        role_code: "member",
      }),
    );
    expect(query).toEqual({
      page: 2,
      size: 50,
      sort: "email",
      order: "desc",
      q: "soto",
      role_code: "member",
    });
    expect(toBackendQuery(state({}))).toEqual({ page: 1, size: 25, sort: "name", order: "asc" });
  });

  it("says you are alone only on the plain list with one member and that member is you", () => {
    const me = row("1", "me", "owner", "Me Myself");
    const other = row("2", "ana", "member", "Ana Rojas");
    expect(isAlone([me], 1, state({}), context)).toBe(true);
    expect(isAlone([other], 1, state({}), context)).toBe(false);
    expect(isAlone([me, other], 2, state({}), context)).toBe(false);
    // A filtered list says nothing about the company
    expect(isAlone([me], 1, state({ q: "me" }), context)).toBe(false);
    expect(isAlone([me], 1, state({ role_code: "owner" }), context)).toBe(false);
    expect(isAlone([], 0, state({}), context)).toBe(false);
  });
});

describe("what travels to the backend", () => {
  it("accepts only plain ids and role codes", () => {
    expect(readId("12")).toBe("12");
    expect(readId("12/../x")).toBeNull();
    expect(readId(12)).toBeNull();
    expect(readRoleCode("support")).toBe("support");
    expect(readRoleCode("a b")).toBeNull();
    expect(readRoleCode("")).toBeNull();
  });
});
