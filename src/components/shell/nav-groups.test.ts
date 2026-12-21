import { describe, expect, it } from "vitest";
import { foldedGroupsOf, groupKey, navParts } from "./nav-groups";

const entry = (
  id: string,
  group?: "people" | "business" | "ai" | "operations" | "integrations",
) => ({
  id,
  ...(group === undefined ? {} : { group }),
});

describe("navParts", () => {
  it("puts the entries without a group first, then the groups in their fixed order", () => {
    const parts = navParts("platform", [
      entry("plans", "business"),
      entry("home"),
      entry("users", "people"),
      entry("roles", "people"),
      entry("coupons", "business"),
    ]);
    expect(parts.map((part) => (part.kind === "entry" ? part.entry.id : part.key))).toEqual([
      "home",
      "platform.people",
      "platform.business",
    ]);
  });

  it("shows a group of one entry as that entry alone, and no empty group", () => {
    const parts = navParts("platform", [
      entry("ai", "ai"),
      entry("audit", "operations"),
      entry("logs", "operations"),
    ]);
    expect(parts[0]).toEqual({ kind: "entry", entry: entry("ai", "ai") });
    expect(parts[1]).toMatchObject({ kind: "group", key: "platform.operations" });
    expect(parts).toHaveLength(2);
  });
});

describe("foldedGroupsOf", () => {
  it("keeps only well formed keys, once", () => {
    expect(foldedGroupsOf("platform.people,platform.people,evil,app.business")).toEqual([
      "platform.people",
      "app.business",
    ]);
    expect(foldedGroupsOf(encodeURIComponent("platform.ai,org.integrations"))).toEqual([
      "platform.ai",
      "org.integrations",
    ]);
    expect(foldedGroupsOf(undefined)).toEqual([]);
  });

  it("names a group by area and group", () => {
    expect(groupKey("org", "integrations")).toBe("org.integrations");
  });
});
