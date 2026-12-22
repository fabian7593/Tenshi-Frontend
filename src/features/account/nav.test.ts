import { describe, expect, it } from "vitest";
import { makeContext } from "../../../test/helpers";
import { tabsOf } from "@/lib/session";
import { allNav } from "../navigation";
import { accountNavFor } from "./nav";

const hrefs = (
  has: { sessions: boolean; connected: boolean; privacy: boolean },
  tenancy: "single" | "multi" = "multi",
) =>
  tabsOf(
    accountNavFor(allNav, has),
    { id: "account.home" },
    makeContext({ tenancy, modules: new Set(["users", "oauth"]) }),
  ).map((entry) => entry.href);

describe("the sections of the account, for the search (Ctrl+K)", () => {
  it("has each section, so writing «security» or «preferences» finds it", () => {
    expect(hrefs({ sessions: true, connected: true, privacy: true })).toEqual([
      "/account/security",
      "/account/sessions",
      "/account/connected",
      "/account/companies",
      "/account/notifications",
      "/account/preferences",
      "/account/privacy",
    ]);
  });

  it("leaves out what this app does not have: no page to nowhere", () => {
    expect(hrefs({ sessions: false, connected: false, privacy: false }, "single")).toEqual([
      "/account/security",
      "/account/notifications",
      "/account/preferences",
    ]);
  });
});
