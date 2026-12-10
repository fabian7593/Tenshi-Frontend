import { describe, expect, it } from "vitest";
import { makeContext } from "../../../test/helpers";
import { clientsAt, companyToEnter, contextAt, landingAt, mayWorkAt } from "./access";
import { identityOf } from "./identity";
import type { CompanySite } from "./resolve";

const site: CompanySite = {
  kind: "company",
  origin: "https://app.nube.com",
  host: "app.nube.com",
  organizationId: "7",
  slug: "nube",
  brand: { displayName: "Nube", logoSrc: null, accent: "#1d4ed8", hidePoweredBy: true },
};
const works = (id: string, agencyId: string | null = null) =>
  makeContext({
    organization: { id, name: "Company", role: "member", roleName: null } as never,
    agencyAccess: (agencyId === null ? null : { agencyId, agencyName: "Nube" }) as never,
  });
const list = (...ids: string[]) => ids.map((id) => ({ id }));

describe("who may work at the domain of a company", () => {
  it("its people, and the people of its client spaces", () => {
    expect(mayWorkAt(site, works("7"), list("7"))).toBe(true);
    expect(mayWorkAt(site, works("31"), list("31"))).toBe(true);
  });

  it("nobody without a company, nor in one the backend does not list for this domain", () => {
    expect(mayWorkAt(site, makeContext(), list("7"))).toBe(false);
    expect(mayWorkAt(site, works("90"), list("7"))).toBe(false);
    expect(mayWorkAt(site, works("7"), [])).toBe(false);
  });

  it("the team of the agency inside a client space, only while the person belongs to the agency", () => {
    expect(mayWorkAt(site, works("31", "7"), list("7"))).toBe(true);
    expect(mayWorkAt(site, works("31", "7"), [])).toBe(false);
    // The client space of another agency, even for a person who also belongs to this one
    expect(mayWorkAt(site, works("88", "80"), list("7"))).toBe(false);
  });

  it("offers the client spaces of this agency alone, and to its own team alone", () => {
    const clients = [
      { id: "31", agencyId: "7" },
      { id: "88", agencyId: "80" },
    ];
    expect(clientsAt(site, clients, list("7"))).toEqual([{ id: "31", agencyId: "7" }]);
    expect(clientsAt(site, clients, list("31"))).toEqual([]);
  });

  it("lands in the company of the domain, or in the first one that opens there", () => {
    const row = (id: string, over = {}) => ({ id, suspended: false, paused: false, ...over });
    expect(companyToEnter(site, [row("31"), row("7")])?.id).toBe("7");
    expect(companyToEnter(site, [row("31"), row("32")])?.id).toBe("31");
    expect(companyToEnter(site, [row("7", { suspended: true }), row("31")])?.id).toBe("31");
    expect(companyToEnter(site, [row("31", { paused: true })])).toBeNull();
    expect(companyToEnter(site, [])).toBeNull();
  });
});

describe("what a person sees there", () => {
  it("is in the brand of the company, without other companies, invitations nor providers", () => {
    const context = makeContext({
      canCreateOrganization: true,
      pendingInvitations: 3,
      modules: new Set(["oauth", "billing"]),
    });
    expect(contextAt(site, context)).toMatchObject({
      // Without a logo, its place is for the first letter of the name: never for the mark of the SaaS
      branding: { ...site.brand, logoSrc: "/brand/icon" },
      canCreateOrganization: false,
      pendingInvitations: 0,
      modules: new Set(["billing"]),
    });
    const own = { ...site.brand, displayName: "Taller", logoSrc: "/brand/logo/b.png" };
    expect(contextAt(site, makeContext({ branding: own })).branding).toEqual(own);
  });

  it("starts at the app when the usual page does not exist there", () => {
    expect(landingAt("/billing/plans?plan=1")).toBe("/billing/plans?plan=1");
    expect(landingAt("/platform")).toBe("/app");
    expect(landingAt("/platform?tab=x")).toBe("/app");
  });
});

describe("the tab of the browser", () => {
  it("never shows the SaaS at the domain of a company, nor anybody at an unknown address", () => {
    expect(identityOf({ kind: "main", origin: "https://app.example.com" }, "Tenshi")).toEqual({
      name: "Tenshi",
      icon: "/brand/icon",
      touchIcon: "/apple-icon",
    });
    expect(identityOf(site, "Tenshi")).toEqual({
      name: "Nube",
      icon: "/brand/icon",
      touchIcon: null,
    });
    const logo = { ...site, brand: { ...site.brand, logoSrc: "/brand/logo/a.png" } };
    expect(identityOf(logo, "Tenshi")).toEqual({
      name: "Nube",
      icon: "/brand/logo/a.png",
      touchIcon: "/brand/logo/a.png",
    });
    for (const kind of ["unknown", "unavailable"] as const)
      expect(identityOf({ kind }, "Tenshi")).toEqual({
        name: null,
        icon: null,
        touchIcon: null,
      });
  });
});
