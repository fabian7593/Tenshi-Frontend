import { describe, expect, it } from "vitest";
import { makeContext } from "../../../test/helpers";
import {
  can,
  canAny,
  contextFromWire,
  hasModule,
  hasUi,
  landingPath,
  meContextSchema,
  scopeOf,
  shownRole,
  type SessionContext,
} from "./context";

const wire = {
  user: { id: 5, email: "a@example.com", name: "A" },
  role: { code: "admin", name: "Admin", level: 80, system_key: "admin" },
  organization: { id: 3, name: "Org", role: "org_owner" },
  permissions: [
    { key: "user.get_all", scope: "all" },
    { key: "document.get_one", scope: "own" },
  ],
  ui: ["ui.users"],
  modules: ["users"],
  tenancy: "multi",
  preferences: { locale: "es", theme: "dark" },
};

describe("context", () => {
  it("maps the wire answer", () => {
    const context = contextFromWire(meContextSchema.parse(wire));
    expect(context.user.id).toBe("5");
    expect(context.organization).toEqual({
      id: "3",
      name: "Org",
      role: "org_owner",
      closesAt: null,
      kind: "standard",
    });
    expect(context.agencyAccess).toBeNull();
    expect(context.branding).toBeNull();
    expect(context.createOrganizationDenied).toBeNull();
    expect(context.permissions.get("document.get_one")).toBe("own");
    expect(context.role.systemKey).toBe("admin");
    const single = contextFromWire(
      meContextSchema.parse({ ...wire, organization: null, tenancy: "single" }),
    );
    expect(single.organization).toBeNull();
  });

  it("reads the kind of the company, the agency of an agency person and the brand that applies", () => {
    const context = contextFromWire(
      meContextSchema.parse({
        ...wire,
        organization: { ...wire.organization, kind: "client" },
        agency_access: { agency_id: "org-1", agency_name: "Acme Studio", agency_role: "manager" },
        branding: {
          display_name: "Bella Bakery",
          logo_url: "/organization/branding/logo_file/0123456789abcdef01234567.png",
          accent_color: "#1A73E8",
          hide_powered_by: true,
        },
      }),
    );
    expect(context.organization?.kind).toBe("client");
    expect(context.agencyAccess).toEqual({
      agencyId: "org-1",
      agencyName: "Acme Studio",
      agencyRole: "manager",
    });
    expect(context.branding).toEqual({
      displayName: "Bella Bakery",
      logoSrc: "/brand/logo/0123456789abcdef01234567.png",
      accent: "#1a73e8",
      hidePoweredBy: true,
    });
  });

  it("drops a logo address that is not a logo file and an accent that is not a color", () => {
    const context = contextFromWire(
      meContextSchema.parse({
        ...wire,
        branding: {
          display_name: "X",
          logo_url: "https://elsewhere.example/logo.png",
          accent_color: "red",
          hide_powered_by: false,
        },
      }),
    );
    expect(context.branding).toEqual({
      displayName: "X",
      logoSrc: null,
      accent: null,
      hidePoweredBy: false,
    });
  });

  it("reads the scheduled closing and why a company cannot be created", () => {
    const context = contextFromWire(
      meContextSchema.parse({
        ...wire,
        organization: { ...wire.organization, closes_at: "2027-01-31T23:59:59.000Z" },
        can_create_organization: false,
        create_organization_denied: "organization_limit",
      }),
    );
    expect(context.organization?.closesAt).toBe("2027-01-31T23:59:59.000Z");
    expect(context.canCreateOrganization).toBe(false);
    expect(context.createOrganizationDenied).toBe("organization_limit");
  });

  it("reads the pending invitations, and 0 when the backend does not send them", () => {
    expect(contextFromWire(meContextSchema.parse(wire)).pendingInvitations).toBe(0);
    expect(
      contextFromWire(meContextSchema.parse({ ...wire, pending_invitations: 2 }))
        .pendingInvitations,
    ).toBe(2);
    expect(meContextSchema.safeParse({ ...wire, pending_invitations: -1 }).success).toBe(false);
  });

  it("reads a support visit, and none when the session is a normal one", () => {
    expect(contextFromWire(meContextSchema.parse(wire)).support).toBeNull();
    const context = contextFromWire(
      meContextSchema.parse({
        ...wire,
        support: {
          mode: "read",
          until: "2026-12-10T15:40:00.000Z",
          reason: "Ticket 4821",
          organization_id: "org-1",
        },
      }),
    );
    expect(context.support).toEqual({
      mode: "read",
      until: "2026-12-10T15:40:00.000Z",
      reason: "Ticket 4821",
      organizationId: "org-1",
    });
    expect(contextFromWire(meContextSchema.parse({ ...wire, support: null })).support).toBeNull();
  });

  it("rejects an invalid answer", () => {
    expect(meContextSchema.safeParse({ ...wire, tenancy: "x" }).success).toBe(false);
  });

  it("answers can, canAny, hasModule, hasUi and scopeOf", () => {
    const context = makeContext();
    expect(can(context, "user.get_all")).toBe(true);
    expect(can(context, "role.delete")).toBe(false);
    expect(canAny(context, ["role.delete", "document.get_one"])).toBe(true);
    expect(canAny(context, [])).toBe(false);
    expect(hasModule(context, "users")).toBe(true);
    expect(hasModule(context, "billing")).toBe(false);
    expect(hasUi(context, "ui.users")).toBe(true);
    expect(hasUi(context, "ui.plans")).toBe(false);
    expect(scopeOf(context, "document.get_one")).toBe("own");
    expect(scopeOf(context, "none")).toBeNull();
  });

  it("lands each role on its area", () => {
    const at = (
      key: "super_admin" | "admin" | "client" | "owner" | null,
      tenancy: "single" | "multi",
      rest: Partial<SessionContext> = {},
    ) =>
      landingPath(
        makeContext({ role: { code: "x", name: "x", level: 1, systemKey: key }, tenancy, ...rest }),
      );
    const inside = {
      organization: { id: "o", name: "O", role: "r", closesAt: null, kind: "standard" as const },
    };
    expect(at("super_admin", "single")).toBe("/platform");
    expect(at("super_admin", "multi")).toBe("/platform");
    expect(at("admin", "single")).toBe("/platform");
    expect(at("admin", "multi", inside)).toBe("/org");
    expect(at("owner", "multi", inside)).toBe("/org");
    // Nobody lands on a page that refuses them: the role of a company without a company
    expect(at("admin", "multi", { organization: null })).toBe("/app");
    // The team of the platform, by what its role reaches; inside a company it works there
    const reads = { permissions: new Map([["user.get_all", "all" as const]]), organization: null };
    expect(at(null, "multi", reads)).toBe("/platform");
    expect(at(null, "multi", { ...reads, ...inside })).toBe("/app");
    expect(at(null, "multi", { permissions: new Map([["user.get_all", "own"]]) })).toBe("/app");
    expect(at("client", "multi")).toBe("/app");
    expect(at(null, "single", { permissions: new Map() })).toBe("/app");
  });
});

describe("needsCompany", () => {
  const base = { tenancy: "multi" as const, organization: null };
  it("is true for a customer account in multi mode with no company", async () => {
    const { makeContext } = await import("../../../test/helpers");
    const { needsCompany } = await import("./context");
    expect(needsCompany(makeContext(base))).toBe(true);
    expect(needsCompany(makeContext({ ...base, tenancy: "single" }))).toBe(false);
    expect(
      needsCompany(
        makeContext({
          ...base,
          organization: { id: "1", name: "A", role: "owner", closesAt: null, kind: "standard" },
        }),
      ),
    ).toBe(false);
    expect(
      needsCompany(
        makeContext({
          ...base,
          role: { code: "super_admin", name: "S", level: 100, systemKey: "super_admin" },
        }),
      ),
    ).toBe(false);
  });
});

describe("shownRole", () => {
  it("shows the name, the kind and where the role applies; a role with no name shows nothing", () => {
    expect(shownRole(makeContext())).toEqual({
      name: "Client",
      key: "client",
      description: null,
      organization: null,
      agency: null,
    });
    const inClient = makeContext({
      tenancy: "multi",
      role: {
        code: "member",
        name: "Member",
        level: 20,
        systemKey: null,
        description: "Edits the menu",
      },
      organization: {
        id: "c1",
        name: "Cafe Aroma",
        role: "member",
        closesAt: null,
        kind: "client",
      },
      agencyAccess: { agencyId: "a1", agencyName: "Agencia Nube", agencyRole: "manager" },
    });
    expect(shownRole(inClient)).toEqual({
      name: "Member",
      key: null,
      description: "Edits the menu",
      organization: "Cafe Aroma",
      agency: "Agencia Nube",
    });
    expect(
      shownRole(makeContext({ role: { code: "gone", name: " ", level: 1, systemKey: null } })),
    ).toBeNull();
  });
});
