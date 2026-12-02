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
    expect(context.organization).toEqual({ id: "3", name: "Org", role: "org_owner" });
    expect(context.permissions.get("document.get_one")).toBe("own");
    expect(context.role.systemKey).toBe("admin");
    const single = contextFromWire(
      meContextSchema.parse({ ...wire, organization: null, tenancy: "single" }),
    );
    expect(single.organization).toBeNull();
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
    ) =>
      landingPath(
        makeContext({ role: { code: "x", name: "x", level: 1, systemKey: key }, tenancy }),
      );
    expect(at("super_admin", "single")).toBe("/platform");
    expect(at("super_admin", "multi")).toBe("/platform");
    expect(at("admin", "single")).toBe("/platform");
    expect(at("admin", "multi")).toBe("/org");
    expect(at("owner", "multi")).toBe("/org");
    expect(at("client", "multi")).toBe("/app");
    expect(at(null, "single")).toBe("/app");
  });
});
