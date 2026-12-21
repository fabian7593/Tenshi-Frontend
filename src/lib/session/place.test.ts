import { describe, expect, it } from "vitest";
import { makeContext } from "../../../test/helpers";
import type { SessionContext } from "./context";
import { landingPath, needsCompany, runsPlatform, workSpaceOf } from "./place";

type Key = SessionContext["role"]["systemKey"];
const company = {
  id: "1",
  name: "Panadería Luna",
  role: "x",
  closesAt: null,
  kind: "standard",
} as const;
const as = (
  systemKey: Key,
  tenancy: "single" | "multi",
  { level = 50, inside = false, permissions = [] as string[] } = {},
) =>
  makeContext({
    role: { code: "x", name: "X", level, systemKey },
    tenancy,
    organization: inside ? company : null,
    permissions: new Map(permissions.map((key) => [key, "all"] as const)),
  });

describe("where each person lands", () => {
  it("the super admin and the team of the platform go to the platform", () => {
    expect(landingPath(as("super_admin", "single"))).toBe("/platform");
    expect(landingPath(as("super_admin", "multi"))).toBe("/platform");
    expect(landingPath(as("admin", "single"))).toBe("/platform");
    // A role of the project given on the platform («Operations», «Read only»), with no company
    expect(landingPath(as(null, "multi"))).toBe("/platform");
    expect(landingPath(as(null, "single", { permissions: ["audit.get_all"] }))).toBe("/platform");
  });

  it("everybody else goes to their start page, the owner of a company too: it has the step that is pending", () => {
    expect(landingPath(as("admin", "multi", { inside: true }))).toBe("/app");
    expect(landingPath(as("owner", "multi", { inside: true }))).toBe("/app");
    expect(landingPath(as("client", "multi", { inside: true }))).toBe("/app");
    expect(landingPath(as(null, "multi", { inside: true }))).toBe("/app");
    expect(landingPath(as(null, "single"))).toBe("/app");
  });

  it("an owner or an admin without a company, too: never to the page of a company they do not have", () => {
    expect(landingPath(as("admin", "multi"))).toBe("/app");
    expect(landingPath(as("owner", "multi"))).toBe("/app");
  });
});

describe("needsCompany and runsPlatform", () => {
  it("a customer, or a role of the companies, needs a company; the platform does not", () => {
    expect(needsCompany(as("client", "multi", { level: 10 }))).toBe(true);
    expect(needsCompany(as(null, "multi", { level: 10 }))).toBe(true);
    expect(needsCompany(as("admin", "multi"))).toBe(true);
    expect(needsCompany(as("client", "single", { level: 10 }))).toBe(false);
    expect(needsCompany(as("client", "multi", { inside: true }))).toBe(false);
    expect(needsCompany(as("super_admin", "multi"))).toBe(false);
    expect(needsCompany(as(null, "multi"))).toBe(false);
  });

  it("inside a company nobody but the super admin runs the platform", () => {
    expect(runsPlatform(as(null, "multi", { inside: true, permissions: ["user.get_all"] }))).toBe(
      false,
    );
    expect(runsPlatform(as("super_admin", "multi", { inside: true }))).toBe(true);
  });
});

describe("the space of the session", () => {
  it("says the platform, a company, an agency, or none; and nothing in a SaaS without companies", () => {
    expect(workSpaceOf(as("super_admin", "single"))).toBeNull();
    expect(workSpaceOf(as("super_admin", "multi"))).toMatchObject({ kind: "platform", name: null });
    expect(workSpaceOf(as(null, "multi"))).toMatchObject({ kind: "platform" });
    expect(workSpaceOf(as("client", "multi"))).toMatchObject({ kind: "none" });
    expect(workSpaceOf(as("owner", "multi", { inside: true }))).toEqual({
      kind: "company",
      name: "Panadería Luna",
      agency: null,
    });
    expect(
      workSpaceOf(makeContext({ tenancy: "multi", organization: { ...company, kind: "agency" } })),
    ).toMatchObject({ kind: "agency" });
  });

  it("names the agency only to the people of the agency: the client never learns there is one", () => {
    const inside = { tenancy: "multi", organization: { ...company, kind: "client" } } as const;
    expect(workSpaceOf(makeContext(inside))).toEqual({
      kind: "company",
      name: "Panadería Luna",
      agency: null,
    });
    const access = { agencyId: "a", agencyName: "Agencia Horizonte", agencyRole: "org_owner" };
    expect(workSpaceOf(makeContext({ ...inside, agencyAccess: access }))).toEqual({
      kind: "client",
      name: "Panadería Luna",
      agency: "Agencia Horizonte",
    });
  });
});
