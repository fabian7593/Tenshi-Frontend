import { describe, expect, it } from "vitest";
import { makeContext } from "../../../test/helpers";
import type { SessionContext, SystemKey } from "@/lib/session";
import { filterNav } from "@/lib/session";
import { allNav } from "../navigation";
import { sees } from "./nav";

const as = (systemKey: SystemKey | null, tenancy: "single" | "multi"): SessionContext =>
  makeContext({
    role: { code: "x", name: "X", level: 1, systemKey },
    tenancy,
    permissions: new Map(),
    ui: new Set(),
  });

/** The same role, working in a company. */
const inCompany = (systemKey: SystemKey): SessionContext => ({
  ...as(systemKey, "multi"),
  organization: { id: "o", name: "O", role: "x", closesAt: null, kind: "standard" },
});

const areasOf = (context: SessionContext) => filterNav(allNav, context).map((group) => group.area);

describe("which areas each role sees (specs/030, sections 1 and 2)", () => {
  it("shows a client the workspace and the account only", () => {
    expect(areasOf(as("client", "single"))).toEqual(["app", "account"]);
    expect(areasOf(as("client", "multi"))).toEqual(["app", "account"]);
  });

  it("shows the super admin the platform in both modes", () => {
    expect(sees.platform(as("super_admin", "single"))).toBe(true);
    expect(areasOf(as("super_admin", "multi"))).toEqual(["app", "platform", "account"]);
  });

  it("sends the admin to the platform (single) or to the organization (multi)", () => {
    expect(areasOf(as("admin", "single"))).toEqual(["app", "platform", "account"]);
    expect(areasOf(inCompany("admin"))).toEqual(["app", "org", "account"]);
    // The role of a company without being in any: no menu of a company that would refuse them
    expect(areasOf(as("admin", "multi"))).toEqual(["app", "account"]);
  });

  it("shows the owner of an organization the organization area only in multi mode", () => {
    expect(areasOf(inCompany("owner"))).toEqual(["app", "org", "account"]);
    expect(sees.organization(as("owner", "single"))).toBe(false);
  });

  it("shows nothing privileged to a role without a system key", () => {
    expect(areasOf(as(null, "multi"))).toEqual(["app", "account"]);
  });
});

describe("entries of the platform features (specs/030, section 4)", () => {
  const entries = (context: SessionContext) =>
    filterNav(allNav, context)
      .flatMap((group) => group.entries)
      .map((entry) => entry.id);

  it("shows users, roles and audit to whoever holds their permission, while the module is on", () => {
    const context = makeContext({
      permissions: new Map([
        ["user.get_all", "all"],
        ["role.manage", "all"],
        ["audit.get_all", "all"],
      ]),
      modules: new Set(["users", "roles", "audit"]),
    });
    expect(entries(context)).toEqual(
      expect.arrayContaining(["platform.users", "platform.roles", "platform.audit"]),
    );
  });

  it("hides the roles from who can only list them (an owner of a company lists the templates to give one)", () => {
    const lister = makeContext({
      permissions: new Map([["role.get_all", "all"]]),
      modules: new Set(["users", "roles"]),
    });
    expect(entries(lister)).not.toContain("platform.roles");
  });

  it("shows the subscriptions of everyone only to the platform: never to the owner of a company inside it", () => {
    const subscriptions = new Map([
      ["subscription.get_all", "all"],
      ["subscription.update", "all"],
    ] as const);
    const inCompany = {
      id: "org-1",
      name: "Nube Studio",
      role: "org_owner",
      closesAt: null,
      kind: "agency",
    } as const;
    const owner = makeContext({
      role: { code: "org_owner", name: "Owner", level: 70, systemKey: "owner" },
      tenancy: "multi",
      organization: inCompany,
      permissions: subscriptions,
      modules: new Set(["billing"]),
    });
    expect(entries(owner)).not.toContain("platform.subscriptions");
    // A platform role outside every company, the super admin anywhere, and any holder in a single-company app
    expect(entries({ ...owner, organization: null })).toContain("platform.subscriptions");
    expect(
      entries({
        ...owner,
        role: { code: "super_admin", name: "Super", level: 100, systemKey: "super_admin" },
      }),
    ).toContain("platform.subscriptions");
    expect(entries({ ...owner, tenancy: "single" })).toContain("platform.subscriptions");
  });

  it("hides them without the permission or when the module is off", () => {
    expect(entries(makeContext({ permissions: new Map() }))).not.toContain("platform.users");
    const off = makeContext({
      permissions: new Map([["role.manage", "all"]]),
      modules: new Set(["users"]),
    });
    expect(entries(off)).not.toContain("platform.roles");
  });
});
