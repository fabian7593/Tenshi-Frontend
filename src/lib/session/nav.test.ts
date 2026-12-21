import { describe, expect, it } from "vitest";
import { makeContext } from "../../../test/helpers";
import { canOpen, filterNav, isEntryVisible, splitMobile, tabsOf, type NavEntry } from "./nav";

const entry = (id: string, extra: Partial<NavEntry> = {}): NavEntry => ({
  id,
  area: "app",
  labelKey: `${id}.title`,
  icon: "x",
  href: `/app/${id}`,
  order: 10,
  mobile: "more",
  ...extra,
});

const entries: NavEntry[] = [
  entry("home", { order: 1, mobile: "tab" }),
  entry("users", {
    area: "platform",
    href: "/platform/users",
    module: "users",
    requires: { anyOf: ["user.get_all"] },
    mobile: "tab",
  }),
  entry("plans", {
    area: "platform",
    href: "/platform/plans",
    module: "billing",
    requires: { anyOf: ["plan.get_all"] },
  }),
  entry("members", { area: "org", href: "/org/members", requires: { ui: ["ui.members"] } }),
  entry("profile", { area: "account", href: "/account/profile", mobile: "tab", order: 2 }),
  entry("empty", { requires: { anyOf: [] } }),
];

describe("isEntryVisible", () => {
  it("shows entries with no requirements", () => {
    expect(isEntryVisible(entry("a"), makeContext())).toBe(true);
  });

  it("needs the module on and a permission or a ui key", () => {
    const context = makeContext();
    expect(isEntryVisible(entries[1] as NavEntry, context)).toBe(true);
    expect(isEntryVisible(entries[2] as NavEntry, context)).toBe(false);
    expect(isEntryVisible(entries[3] as NavEntry, context)).toBe(false);
    expect(
      isEntryVisible(entries[3] as NavEntry, makeContext({ ui: new Set(["ui.members"]) })),
    ).toBe(true);
    expect(isEntryVisible(entries[5] as NavEntry, context)).toBe(false);
  });

  it("hides an entry whose module is off even if the permission is held", () => {
    expect(isEntryVisible(entries[1] as NavEntry, makeContext({ modules: new Set() }))).toBe(false);
  });
});

describe("isEntryVisible with a visible rule", () => {
  it("applies the rule on top of the module and permissions", () => {
    const owner = (context: ReturnType<typeof makeContext>) => context.role.systemKey === "owner";
    const gated = entry("org-home", { area: "org", visible: owner });
    expect(isEntryVisible(gated, makeContext())).toBe(false);
    expect(
      isEntryVisible(
        gated,
        makeContext({ role: { code: "org_owner", name: "Owner", level: 70, systemKey: "owner" } }),
      ),
    ).toBe(true);
  });
});

describe("filterNav", () => {
  it("groups by area in order and drops empty areas", () => {
    const groups = filterNav(entries, makeContext());
    expect(groups.map((group) => group.area)).toEqual(["app", "platform", "account"]);
    expect(groups[0]?.entries.map((item) => item.id)).toEqual(["home"]);
  });

  it("sorts by order and then by id", () => {
    const groups = filterNav(
      [entry("b", { order: 5 }), entry("a", { order: 5 }), entry("c", { order: 1 })],
      makeContext(),
    );
    expect(groups[0]?.entries.map((item) => item.id)).toEqual(["c", "a", "b"]);
  });

  it("leaves the tabs of a page out of the menu; tabsOf lists the ones this user may open", () => {
    const company = entry("company", { href: "/org" });
    const tabs = [
      entry("settings", { href: "/org/settings", parent: "company", order: 90 }),
      entry("people", { href: "/org/people", parent: "company", order: 10 }),
      entry("secret", { href: "/org/secret", parent: "company", requires: { anyOf: ["x"] } }),
    ];
    const context = makeContext();
    const groups = filterNav([company, ...tabs], context);
    expect(groups.flatMap((group) => group.entries.map((item) => item.id))).toEqual(["company"]);
    expect(tabsOf([company, ...tabs], company, context).map((item) => item.id)).toEqual([
      "people",
      "settings",
    ]);
    // The tab still closes its own page
    expect(canOpen([company, ...tabs], context, "/org/secret")).toBe(false);
  });

  it("a tab that may stand alone takes the place of the page the person may not open", () => {
    const closed = entry("models", { href: "/ai", requires: { anyOf: ["x"] } });
    const usage = entry("usage", { href: "/ai/usage", parent: "models", order: 1 });
    const prompts = entry("prompts", {
      href: "/ai/prompts",
      parent: "models",
      alone: true,
      order: 3,
    });
    const search = entry("search", { href: "/ai/search", parent: "models", alone: true, order: 4 });
    const names = (first: NavEntry) =>
      filterNav([first, usage, prompts, search], makeContext()).flatMap((group) =>
        group.entries.map((item) => item.id),
      );
    expect(names(closed)).toEqual(["prompts"]);
    expect(names(entry("models", { href: "/ai" }))).toEqual(["models"]);
  });
});

describe("splitMobile", () => {
  it("keeps four tabs at most and moves the rest to More", () => {
    const many = Array.from({ length: 6 }, (_, index) =>
      entry(`t${index}`, { mobile: "tab", order: index }),
    );
    const { tabs, more } = splitMobile(filterNav([...many, entry("m")], makeContext()));
    expect(tabs).toHaveLength(4);
    expect(more.map((item) => item.id)).toEqual(["t4", "t5", "m"]);
  });
});

describe("canOpen", () => {
  it("uses the longest entry that matches the path", () => {
    const context = makeContext();
    expect(canOpen(entries, context, "/platform/users")).toBe(true);
    expect(canOpen(entries, context, "/platform/users/5/edit")).toBe(true);
    expect(canOpen(entries, context, "/platform/plans")).toBe(false);
    expect(canOpen(entries, context, "/somewhere/else")).toBe(false);
  });
});
