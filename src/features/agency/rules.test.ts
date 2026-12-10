import { describe, expect, it } from "vitest";
import { tabsOf } from "@/lib/session";
import { makeContext } from "../../../test/helpers";
import { navFor, organizationsNav } from "../organizations/nav";
import { brandingNav } from "../branding/nav";
import { agencyNav } from "./nav";
import {
  agencyRoleOptions,
  agencyStrip,
  assignable,
  clientRoleOptions,
  collaboratorRoleOptions,
  confirmsName,
  filterClients,
  isAgency,
  isMissing,
  readWorkspaceId,
  workingClients,
} from "./rules";
import type { ClientRow } from "./schemas";

const row = (over: Partial<ClientRow>): ClientRow => ({
  id: "ws-1",
  name: "Bella Bakery",
  status: "active",
  transferred: false,
  covered: true,
  members: { used: 1, limit: null },
  planName: "Pro",
  planCode: "pro",
  paused: false,
  pausedReason: null,
  createdAt: "2026-11-20T10:30:00.000Z",
  ...over,
});

const roles = [
  { code: "owner", name: "Owner", level: 100, assignable: false },
  { code: "manager", name: "Manager", level: 60, assignable: true },
  { code: "member", name: "Member", level: 20, assignable: true },
  { code: "locked", name: "Locked", level: 10, assignable: false },
];

describe("the spaces that really work", () => {
  it("takes the paused ones out of the active state, and never goes below zero", () => {
    expect(workingClients({ byStatus: { active: 2, suspended: 1 }, paused: 1 })).toBe(1);
    expect(workingClients({ byStatus: {}, paused: 0 })).toBe(0);
    expect(workingClients({ byStatus: { active: 1 }, paused: 2 })).toBe(0);
  });
});

describe("a workspace id", () => {
  it("is a short text of letters, digits, hyphens and underscores, not only digits", () => {
    expect(readWorkspaceId("ws-1")).toBe("ws-1");
    expect(readWorkspaceId("A_b-9")).toBe("A_b-9");
    for (const bad of ["", "a/b", "a b", "../x", "x".repeat(65), "a?b"])
      expect(readWorkspaceId(bad)).toBeNull();
  });
});

describe("filterClients", () => {
  const rows = [
    row({ id: "a", name: "Bella Bakery" }),
    row({ id: "b", name: "Casa Cafe", status: "suspended" }),
    row({ id: "c", name: "Delta Dental", transferred: true }),
  ];
  const none = { q: "", status: undefined, transferred: undefined };

  it("keeps everything without a filter", () => {
    expect(filterClients(rows, none)).toHaveLength(3);
  });

  it("searches the name without caring for case or the spaces at the ends", () => {
    expect(filterClients(rows, { ...none, q: "  CAFE " }).map((item) => item.id)).toEqual(["b"]);
  });

  it("filters by state and by handed over, and combines them", () => {
    expect(filterClients(rows, { ...none, status: "suspended" }).map((item) => item.id)).toEqual([
      "b",
    ]);
    expect(filterClients(rows, { ...none, transferred: "true" }).map((item) => item.id)).toEqual([
      "c",
    ]);
    expect(
      filterClients(rows, { q: "a", status: "active", transferred: "false" }).map(
        (item) => item.id,
      ),
    ).toEqual(["a"]);
  });

  it("filters a paused client space as its own state: Active leaves it out", () => {
    const withPaused = [...rows, row({ id: "p", name: "Pia Pizza", paused: true })];
    expect(filterClients(withPaused, { ...none, status: "paused" }).map((item) => item.id)).toEqual(
      ["p"],
    );
    expect(filterClients(withPaused, { ...none, status: "active" }).map((item) => item.id)).toEqual(
      ["a", "c"],
    );
  });
});

describe("the written confirmation", () => {
  it("needs the exact name, ignoring only the spaces at the ends", () => {
    expect(confirmsName("Bella Bakery", "Bella Bakery")).toBe(true);
    expect(confirmsName("  Bella Bakery ", "Bella Bakery")).toBe(true);
    expect(confirmsName("bella bakery", "Bella Bakery")).toBe(false);
    expect(confirmsName("Bella", "Bella Bakery")).toBe(false);
    expect(confirmsName("", "")).toBe(false);
  });
});

describe("the roles a select offers", () => {
  it("offers an agency role below the person, and their own when they are the owner", () => {
    expect(agencyRoleOptions(roles, { level: 60, owner: false }).map((role) => role.code)).toEqual([
      "member",
      "locked",
    ]);
    expect(agencyRoleOptions(roles, { level: 100, owner: true }).map((role) => role.code)).toEqual([
      "owner",
      "manager",
      "member",
      "locked",
    ]);
  });

  it("offers inside the spaces only roles that can be given, below the person and never the owner", () => {
    expect(clientRoleOptions(roles, { level: 100 }).map((role) => role.code)).toEqual([
      "manager",
      "member",
    ]);
    expect(clientRoleOptions(roles, { level: 60 }).map((role) => role.code)).toEqual(["member"]);
    expect(collaboratorRoleOptions(roles, { level: 60 }).map((role) => role.code)).toEqual([
      "member",
    ]);
  });

  it("offers to assign only members not assigned yet and below the person", () => {
    const team = [
      { userId: "u1", roleCode: "member" },
      { userId: "u2", roleCode: "member" },
      { userId: "u3", roleCode: "manager" },
      { userId: "u4", roleCode: "unknown" },
    ];
    // A member whose role is not known is never offered
    expect(
      assignable(team, [{ userId: "u2" }], roles, { level: 100 }).map((item) => item.userId),
    ).toEqual(["u1", "u3"]);
    expect(assignable(team, [], roles, { level: 60 }).map((item) => item.userId)).toEqual([
      "u1",
      "u2",
    ]);
  });
});

describe("the strip inside a client space", () => {
  const inClient = makeContext({
    organization: {
      id: "ws-1",
      name: "Bella Bakery",
      role: "manager",
      closesAt: null,
      kind: "client",
    },
    agencyAccess: { agencyId: "org-1", agencyName: "Acme Studio", agencyRole: "manager" },
  });

  it("names the client and the agency for the agency person", () => {
    expect(agencyStrip(inClient)).toEqual({
      clientName: "Bella Bakery",
      agencyId: "org-1",
      agencyName: "Acme Studio",
    });
  });

  it("never shows for the people of the client, who see a standard company and no agency", () => {
    expect(
      agencyStrip(
        makeContext({
          organization: {
            id: "ws-1",
            name: "Bella Bakery",
            role: "owner",
            closesAt: null,
            kind: "standard",
          },
          agencyAccess: null,
        }),
      ),
    ).toBeNull();
    expect(agencyStrip(makeContext({ organization: null }))).toBeNull();
    expect(agencyStrip({ ...inClient, agencyAccess: null })).toBeNull();
  });
});

describe("the menus by type of company", () => {
  const org = (kind: "standard" | "agency" | "client") =>
    makeContext({
      tenancy: "multi",
      organization: { id: "x", name: "X", role: "owner", closesAt: null, kind },
      permissions: new Map([
        ["organization.client_read", "all"],
        ["organization.update", "all"],
        ["organization.member_read", "all"],
      ] as const),
    });
  const all = [...organizationsNav, ...brandingNav, ...agencyNav];
  const ids = (kind: "standard" | "agency" | "client", flags?: Parameters<typeof navFor>[2]) =>
    tabsOf(navFor(all, true, flags), { id: "org.home" }, org(kind)).map((entry) => entry.id);

  it("gives a company that may have clients its Clients and Team access tabs, and a client space none", () => {
    expect(ids("agency")).toEqual(
      expect.arrayContaining(["org.clients", "org.team_access", "org.brand"]),
    );
    // A company with no client yet is standard to the backend and must still reach the first one
    expect(ids("standard")).toContain("org.clients");
    expect(ids("client")).not.toContain("org.clients");
    expect(ids("client")).not.toContain("org.team_access");
  });

  it("drops the tabs of the agency when client spaces are off and the Brand tab when branding is off", () => {
    expect(ids("agency", { subAccounts: false })).not.toContain("org.clients");
    expect(ids("agency", { branding: false })).not.toContain("org.brand");
    expect(ids("agency", { branding: false, subAccounts: false })).toContain("org.members");
  });

  it("lets a company run clients only with the switch on, the right to read them and no client space", () => {
    expect(isAgency(org("agency"), { subAccounts: true })).toBe(true);
    expect(isAgency(org("standard"), { subAccounts: true })).toBe(true);
    expect(isAgency(org("agency"), { subAccounts: false })).toBe(false);
    expect(isAgency(org("client"), { subAccounts: true })).toBe(false);
    expect(isAgency(makeContext({ organization: null }), { subAccounts: true })).toBe(false);
    expect(
      isAgency(
        makeContext({
          organization: { id: "x", name: "X", role: "member", closesAt: null, kind: "standard" },
        }),
        { subAccounts: true },
      ),
    ).toBe(false);
  });

  it("tells a missing route of the agency from any other failure", () => {
    expect(isMissing({ kind: "http", status: 404 })).toBe(true);
    expect(isMissing({ kind: "http", status: 500 })).toBe(false);
    expect(isMissing({ kind: "network" })).toBe(false);
  });
});
