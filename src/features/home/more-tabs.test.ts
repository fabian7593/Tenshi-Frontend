import { describe, expect, it, vi } from "vitest";
import { makeContext } from "../../../test/helpers";
import { moduleOffAt } from "@/lib/session";
import { allNav } from "../navigation";
import { moreTabs } from "./more-tabs";

vi.mock("server-only", () => ({}));
vi.mock("next-intl/server", () => ({
  getTranslations: () => Promise.resolve((key: string) => `label:${key}`),
}));

const withMcp = (on: boolean) =>
  makeContext({
    modules: new Set(on ? ["users", "mcp"] : ["users"]),
    permissions: new Map([["mcp.connect", "own"] as const]),
  });

describe("the tabs a feature declares in the menu", () => {
  it("adds a tab of the account that the frame does not draw, with its label", async () => {
    const tabs = await moreTabs("account.home", withMcp(true), ["/account"]);
    expect(tabs).toContainEqual({ href: "/account/connect-ai", label: "label:mcp.nav.account" });
  });

  it("leaves out the tabs the frame already draws, and the ones of a module that is off", async () => {
    expect(
      (await moreTabs("account.home", withMcp(true), ["/account/connect-ai"])).map((t) => t.href),
    ).not.toContain("/account/connect-ai");
    expect((await moreTabs("account.home", withMcp(false), [])).map((t) => t.href)).not.toContain(
      "/account/connect-ai",
    );
  });
});

describe("a page of a module that is off", () => {
  it("does not exist (404), and the page of a module that is on does", () => {
    expect(moduleOffAt(allNav, withMcp(false), "/account/connect-ai")).toBe(true);
    expect(moduleOffAt(allNav, withMcp(true), "/account/connect-ai")).toBe(false);
    // A page with no module (the account itself) is never 404 for this reason
    expect(moduleOffAt(allNav, withMcp(false), "/account")).toBe(false);
  });
});
