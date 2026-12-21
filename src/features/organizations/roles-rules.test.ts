import { describe, expect, it } from "vitest";
import { makeContext } from "../../../test/helpers";
import { canOpen, filterNav, tabsOf, type SessionContext } from "@/lib/session";
import { allNav } from "../navigation";
import { navFor } from "./nav";
import {
  canCreateRole,
  canEditRole,
  canManageRoles,
  codeFromName,
  defaultScope,
  groupPermissions,
  grantsToSend,
  humanizeCode,
  isOwnRole,
  ladderOf,
  levelRange,
  permissionTexts,
  readCode,
  readRoleName,
  switchState,
  type CatalogPermission,
  type CompanyRole,
  type Scope,
} from "./roles-rules";

const as = (level: number, permissions: string[]): SessionContext =>
  makeContext({
    role: { code: "x", name: "X", level, systemKey: null },
    tenancy: "multi",
    organization: { id: "org-1", name: "Acme", role: "x", closesAt: null, kind: "standard" },
    permissions: new Map(permissions.map((key) => [key, "all"] as const)),
  });

const role = (code: string, level: number, extra: Partial<CompanyRole> = {}): CompanyRole => ({
  code,
  name: humanizeCode(code),
  description: null,
  level,
  kind: "own",
  basedOn: null,
  basedOnName: null,
  assignable: true,
  editable: true,
  inEffect: true,
  permissionCount: 0,
  membersCount: 0,
  ...extra,
});

const permission = (key: string, extra: Partial<CatalogPermission> = {}): CatalogPermission => ({
  key,
  module: key.split(".")[0] ?? "x",
  name: null,
  description: null,
  texts: null,
  scoped: false,
  isUi: false,
  canGive: "all",
  ...extra,
});

describe("who gets the Roles tab", () => {
  const owner = as(70, ["organization.role_manage"]);
  it("needs role_manage, a company and an app where companies edit their roles", () => {
    expect(canManageRoles(owner, true)).toBe(true);
    expect(canManageRoles(owner, false)).toBe(false);
    expect(canManageRoles(as(70, ["organization.member_read"]), true)).toBe(false);
    expect(canManageRoles({ ...owner, tenancy: "single" }, true)).toBe(false);
    expect(canManageRoles({ ...owner, organization: null }, true)).toBe(false);
  });

  it("is a tab of the company page: not in the menu, listed under its entry, closed without the permission", () => {
    const nav = navFor(allNav, true);
    const menu = (context: SessionContext) =>
      filterNav(nav, context).flatMap((group) => group.entries.map((entry) => entry.id));
    expect(menu(owner)).not.toContain("org.roles");
    const company = { id: "org.home" };
    expect(tabsOf(nav, company, owner).map((tab) => tab.id)).toContain("org.roles");
    expect(canOpen(nav, owner, "/org/roles")).toBe(true);
    expect(canOpen(nav, owner, "/org/roles/new")).toBe(true);
    const manager = as(50, ["organization.member_read"]);
    expect(tabsOf(nav, company, manager).map((tab) => tab.id)).not.toContain("org.roles");
    expect(canOpen(nav, manager, "/org/roles")).toBe(false);
  });

  it("is not there where the app has fixed roles", () => {
    const nav = navFor(allNav, false);
    expect(nav.some((entry) => entry.id === "org.roles")).toBe(false);
    expect(
      tabsOf(nav, { id: "org.home" }, as(70, ["organization.role_manage"])),
    ).not.toContainEqual(expect.objectContaining({ id: "org.roles" }));
  });
});

describe("the ladder of roles", () => {
  const roles = [role("member", 20), role("manager", 50), role("support", 30), role("billing", 30)];

  it("goes from the highest level to the lowest, the same level by name", () => {
    expect(ladderOf(roles).map((item) => item.code)).toEqual([
      "manager",
      "billing",
      "support",
      "member",
    ]);
  });

  it("does not change the list it gets", () => {
    const before = roles.map((item) => item.code);
    ladderOf(roles);
    expect(roles.map((item) => item.code)).toEqual(before);
  });

  it("marks as yours the role that is not below the person, and gives it no editor", () => {
    const manager = as(50, ["organization.role_manage"]);
    expect(isOwnRole(role("manager", 50), manager)).toBe(true);
    expect(isOwnRole(role("support", 30), manager)).toBe(false);
    expect(canEditRole(role("manager", 50), manager)).toBe(false);
    expect(canEditRole(role("support", 30), manager)).toBe(true);
    expect(canEditRole(role("owner", 30, { editable: false }), manager)).toBe(false);
  });

  it("assumes no role: a company with only the owner role and a member has a ladder of those", () => {
    const owner = as(70, ["organization.role_manage"]);
    const only = ladderOf([role("owner", 70, { kind: "template" }), role("member", 10)]);
    expect(only.map((item) => item.code)).toEqual(["owner", "member"]);
    expect(only.filter((item) => isOwnRole(item, owner)).map((item) => item.code)).toEqual([
      "owner",
    ]);
  });
});

describe("the levels a person may give", () => {
  it("are 11 to 59 and always below the person", () => {
    expect(levelRange(70)).toEqual({ min: 11, max: 59 });
    expect(levelRange(60)).toEqual({ min: 11, max: 59 });
    expect(levelRange(50)).toEqual({ min: 11, max: 49 });
    expect(levelRange(12)).toEqual({ min: 11, max: 11 });
  });

  it("leave no room under level 12, so there is no New role", () => {
    expect(canCreateRole(70)).toBe(true);
    expect(canCreateRole(12)).toBe(true);
    expect(canCreateRole(11)).toBe(false);
    expect(canCreateRole(10)).toBe(false);
  });
});

describe("the code of a new role", () => {
  it("is made from the name, without accents or symbols", () => {
    expect(codeFromName("Soporte Técnico", [])).toBe("soporte_tecnico");
    expect(codeFromName("  Billing & Payments!  ", [])).toBe("billing_payments");
    expect(codeFromName("¿¿??", [])).toBe("role");
  });

  it("takes the next free one when the code is in use", () => {
    expect(codeFromName("Editor", ["editor"])).toBe("editor_2");
    expect(codeFromName("Editor", ["editor", "EDITOR_2"])).toBe("editor_3");
  });

  it("stays short enough for the backend", () => {
    expect(codeFromName("a".repeat(300), []).length).toBeLessThanOrEqual(60);
  });

  it("reads only codes of the shape the backend allows", () => {
    expect(readCode("billing_viewer")).toBe("billing_viewer");
    expect(readCode("a/b")).toBeNull();
    expect(readCode("")).toBeNull();
    expect(readCode(12)).toBeNull();
  });

  it("reads a role code as words", () => {
    expect(humanizeCode("billing_viewer")).toBe("Billing viewer");
    expect(humanizeCode("manager")).toBe("Manager");
  });

  it("checks the name", () => {
    expect(readRoleName("  Editor ")).toBe("Editor");
    expect(readRoleName("   ")).toBeNull();
    expect(readRoleName("x".repeat(151))).toBeNull();
    expect(readRoleName(5)).toBeNull();
  });
});

describe("the permissions by module", () => {
  const catalog = [
    permission("project.edit", {
      scoped: true,
      texts: {
        en: { name: "Edit projects", description: "Change a project." },
        es: { name: "Editar proyectos", description: "Cambiar un proyecto." },
      },
    }),
    permission("organization.invite", { name: "Invite people" }),
    permission("project.archive"),
    permission("organization.update", { name: "Rename", description: "From the backend" }),
  ];

  it("groups them by module, the modules and the permissions in order", () => {
    const groups = groupPermissions(catalog, "en");
    expect(groups.map((group) => group.module)).toEqual(["organization", "project"]);
    expect(groups[0]?.items.map((item) => item.key)).toEqual([
      "organization.invite",
      "organization.update",
    ]);
    expect(groups[1]?.items.map((item) => item.name)).toEqual(["Edit projects", "project.archive"]);
  });

  it("writes the names in the language of the person, and the key when there is no text", () => {
    expect(permissionTexts(catalog[0] as CatalogPermission, "es").name).toBe("Editar proyectos");
    expect(permissionTexts(catalog[0] as CatalogPermission, "en").description).toBe(
      "Change a project.",
    );
    // A language the backend did not write: what the backend sent, then the key
    expect(permissionTexts(catalog[3] as CatalogPermission, "fr").name).toBe("Rename");
    expect(permissionTexts(catalog[2] as CatalogPermission, "es")).toEqual({
      name: "project.archive",
      description: null,
    });
  });
});

describe("the switches", () => {
  const chosen = new Map<string, Scope>([
    ["a.held", "all"],
    ["a.scoped", "own"],
  ]);

  it("are on when the role has the permission and move when the person can give it", () => {
    expect(switchState({ scoped: false, canGive: "all" }, chosen, "a.held")).toMatchObject({
      on: true,
      disabled: false,
      reason: null,
      scope: null,
    });
    expect(switchState({ scoped: false, canGive: "all" }, chosen, "a.other")).toMatchObject({
      on: false,
      disabled: false,
    });
  });

  it("are off, with the reason, for a permission the person does not hold", () => {
    expect(switchState({ scoped: false, canGive: null }, chosen, "a.other")).toMatchObject({
      on: false,
      disabled: true,
      reason: "not_held",
      scopeLocked: true,
    });
  });

  it("let a role that already has a permission the person does not hold lose it, never get it back", () => {
    // Taking a permission away is always allowed (the backend checks only what is added)
    expect(switchState({ scoped: false, canGive: null }, chosen, "a.held")).toMatchObject({
      on: true,
      disabled: false,
      reason: "remove_only",
    });
    // Its reach cannot change either
    expect(switchState({ scoped: true, canGive: null }, chosen, "a.scoped")).toMatchObject({
      on: true,
      scope: "own",
      scopeLocked: true,
    });
    // Once off, it is a permission the person cannot give
    expect(switchState({ scoped: false, canGive: null }, new Map(), "a.held")).toMatchObject({
      on: false,
      disabled: true,
      reason: "not_held",
    });
  });

  it("let a scoped permission choose its reach, and take 'everything' away from who can give only their own", () => {
    expect(switchState({ scoped: true, canGive: "all" }, chosen, "a.scoped")).toMatchObject({
      scope: "own",
      canChooseAll: true,
    });
    expect(switchState({ scoped: true, canGive: "own" }, chosen, "a.scoped")).toMatchObject({
      canChooseAll: false,
    });
    expect(switchState({ scoped: false, canGive: "all" }, chosen, "a.held").scope).toBeNull();
  });

  it("start as wide as the person may give", () => {
    expect(defaultScope({ canGive: "all" })).toBe("all");
    expect(defaultScope({ canGive: "own" })).toBe("own");
  });
});

describe("what is sent when a role is saved", () => {
  it("keeps the grants the catalog does not list, because the backend replaces the whole list", () => {
    const chosen = new Map<string, Scope>([["a.one", "all"]]);
    const initial = [
      { key: "a.one", scope: "all" as const },
      { key: "b.hidden", scope: "own" as const },
    ];
    expect(grantsToSend(chosen, initial, new Set(["a.one"]))).toEqual([
      { key: "b.hidden", scope: "own" },
      { key: "a.one", scope: "all" },
    ]);
  });

  it("drops a permission the person turned off", () => {
    const initial = [{ key: "a.one", scope: "all" as const }];
    expect(grantsToSend(new Map(), initial, new Set(["a.one"]))).toEqual([]);
  });
});
