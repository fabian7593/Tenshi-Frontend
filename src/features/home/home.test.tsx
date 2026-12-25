// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../test/render";
import { makeContext } from "../../../test/helpers";
import { LANGUAGES } from "@/lib/i18n/languages";
import type { SessionContext } from "@/lib/session";
import en from "../../messages/en.json";

vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: (namespace?: string) => {
    // The texts of the features live in their own folders: a card is found here by the key of its title
    const find = (key: string) =>
      [namespace, key]
        .filter(Boolean)
        .join(".")
        .split(".")
        .reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], en);
    const t = (key: string, values?: Record<string, string>) =>
      String(find(key) ?? key).replace(/\{(\w+)\}/g, (_, name: string) => values?.[name] ?? "");
    return Promise.resolve(Object.assign(t, { has: (key: string) => find(key) !== undefined }));
  },
}));
const backend = vi.hoisted(() => ({
  members: 1,
  plans: 0,
  subscribed: false,
  covered: false,
  fails: false,
}));
const answer = (value: unknown) =>
  Promise.resolve(backend.fails ? { ok: false, error: { kind: "network" } } : { ok: true, value });
vi.mock("@/features/organizations/server", () => ({
  listMembers: () => answer({ rows: [], total: backend.members }),
}));
vi.mock("@/features/billing/server", () => ({
  canManageBilling: (context: SessionContext) =>
    context.tenancy === "single" || context.permissions.has("organization.billing"),
  getMySubscription: () =>
    answer({ subscription: backend.subscribed ? {} : null, covered: backend.covered }),
  listPlans: () => answer({ rows: [], total: backend.plans }),
}));

const { AreaPage } = await import("./area-page");
const { AreaHome, NoAccess } = await import("./components/area-home");
const { firstStepOf, stepsFor } = await import("./first-step");
const { cardKey, homeCards, HOME_CARDS, sentenceKeys } = await import("./cards");
const { allNav } = await import("../navigation");

const session = { v: 1, sid: null, at: "a", rt: "r", atExp: 0, created: 0, seen: 0 } as const;
beforeEach(() => {
  Object.assign(backend, {
    members: 1,
    plans: 0,
    subscribed: false,
    covered: false,
    fails: false,
  });
});

const messagesOf = (locale: string) =>
  JSON.parse(readFileSync(`src/messages/${locale}.json`, "utf8")) as Record<string, unknown>;

const asRole = (
  systemKey: "client" | "super_admin" | "admin" | "owner",
  tenancy: "single" | "multi" = "single",
) => makeContext({ role: { code: "x", name: "X", level: 1, systemKey }, tenancy });

describe("AreaPage decides like the menu does", () => {
  it("shows the start page of an area the role includes", () => {
    const element = AreaPage({ area: "app", path: [], session, context: asRole("client") });
    expect(element).toMatchObject({ type: AreaHome, props: { area: "app" } });
    expect(
      AreaPage({ area: "platform", path: [], session, context: asRole("super_admin") }),
    ).toMatchObject({
      type: AreaHome,
      props: { area: "platform" },
    });
  });

  it("answers no access for an area the role does not include", () => {
    expect(
      AreaPage({ area: "platform", path: [], session, context: asRole("client") }),
    ).toMatchObject({
      type: NoAccess,
    });
    expect(
      AreaPage({ area: "org", path: [], session, context: asRole("admin", "single") }),
    ).toMatchObject({
      type: NoAccess,
    });
  });

  it("answers not found for an area that does not exist or a path nothing declares", () => {
    expect(() => AreaPage({ area: "nope", path: [], session, context: asRole("client") })).toThrow(
      "NEXT_NOT_FOUND",
    );
    expect(() =>
      AreaPage({ area: "app", path: ["nothing"], session, context: asRole("client") }),
    ).toThrow("NEXT_NOT_FOUND");
    expect(() =>
      AreaPage({ area: "app", path: ["x", "y"], session, context: asRole("client") }),
    ).toThrow("NEXT_NOT_FOUND");
  });

  it("takes who runs the platform from the start page of the app to their own", () => {
    const team = makeContext({
      tenancy: "multi",
      role: { code: "ops", name: "Operations", level: 50, systemKey: null },
    });
    expect(() => AreaPage({ area: "app", path: [], session, context: team })).toThrow(
      "REDIRECT /platform",
    );
  });

  it("a path inside a closed area is no access, not not-found", () => {
    expect(
      AreaPage({ area: "platform", path: ["users"], session, context: asRole("client") }),
    ).toMatchObject({ type: NoAccess });
  });
});

const company = {
  id: "org-1",
  name: "Panadería Luna",
  role: "customer",
  closesAt: null,
  kind: "standard",
} as const;
const person = (permissions: string[], overrides: Partial<SessionContext> = {}) =>
  makeContext({
    permissions: new Map(permissions.map((code) => [code, "all"] as const)),
    modules: new Set(["billing", "users", "ai_chat", "organizations"]),
    ...overrides,
  });
const inside = { tenancy: "multi", organization: company } as const;

describe("the first thing to do", () => {
  it("is the team for who can invite, and the plan for who pays it", () => {
    const owner = person(["organization.invite", "organization.billing"], inside);
    expect(stepsFor("app", owner)).toEqual(["invite", "choosePlan"]);
    expect(stepsFor("app", person(["organization.billing"], inside))).toEqual(["choosePlan"]);
    expect(stepsFor("app", person([]))).toEqual(["choosePlan"]);
  });

  it("is a company for who has none, and what is sold for the team of the platform", () => {
    expect(
      stepsFor("app", person([], { tenancy: "multi", role: { ...makeContext().role, level: 10 } })),
    ).toEqual(["company"]);
    expect(stepsFor("platform", person(["plan.get_all", "plan.create"]))).toEqual(["sell"]);
    // Who only reads the plans is not asked to create them
    expect(stepsFor("platform", person(["plan.get_all"]))).toEqual([]);
  });

  it("is not asked to who works for an agency in the space of a client: that team is not theirs", () => {
    const agencyAccess = { agencyId: "org-9", agencyName: "Horizonte", agencyRole: "x" };
    const visiting = person(["organization.invite", "organization.billing"], {
      ...inside,
      agencyAccess,
    });
    expect(stepsFor("app", visiting)).toEqual([]);
  });

  it("goes away when it is done, and the next one comes", async () => {
    const owner = person(["organization.invite", "organization.billing"], inside);
    expect(await firstStepOf("app", owner, session)).toBe("invite");
    backend.members = 4;
    expect(await firstStepOf("app", owner, session)).toBe("choosePlan");
    backend.subscribed = true;
    expect(await firstStepOf("app", owner, session)).toBeNull();
    backend.subscribed = false;
    // The space of a client is paid by its agency: nothing to choose
    backend.covered = true;
    expect(await firstStepOf("app", owner, session)).toBeNull();
  });

  it("proposes nothing to who can do nothing about it, nor when the backend does not answer", async () => {
    expect(await firstStepOf("app", person([], inside), session)).toBeNull();
    backend.fails = true;
    expect(
      await firstStepOf("platform", person(["plan.get_all", "plan.create"]), session),
    ).toBeNull();
  });

  it("talks to the owner of a business, never about the backend, in every language", () => {
    for (const locale of LANGUAGES) {
      const home = messagesOf(locale).home as Record<string, unknown>;
      const { first, cards, where } = home as Record<string, Record<string, string>>;
      const texts = JSON.stringify([
        first,
        Object.values(cards ?? {}),
        Object.values(where ?? {}),
      ]).toLowerCase();
      for (const word of ["backend", "módulo", "module", "后端", "模块", "バックエンド"])
        expect(texts, `${locale}: ${word}`).not.toContain(word);
    }
  });
});

describe("the cards of a start page", () => {
  it("a screen of the project says on its card what the screen says", () => {
    expect(sentenceKeys({ id: "app.patient", labelKey: "patient.nav.title" })).toEqual([
      "home.cards.app-patient",
      "patient.description",
    ]);
    expect(sentenceKeys({ id: "app.tasks", labelKey: "tasks.menu" })).toEqual([
      "home.cards.app-tasks",
    ]);
  });

  const ids = (area: "app" | "platform", context: SessionContext) =>
    homeCards(area, context).map((entry) => entry.id);

  it("names only entries of the menu, and each one has its sentence in every language", () => {
    for (const id of [...HOME_CARDS.app, ...HOME_CARDS.platform]) {
      expect(allNav.map((entry) => entry.id)).toContain(id);
      for (const locale of LANGUAGES) {
        const cards = (messagesOf(locale).home as { cards: Record<string, string> }).cards;
        expect(cards[cardKey(id)], `${locale}: ${id}`).toBeTruthy();
      }
    }
  });

  it("shows a member what they can do, without what only the one who pays decides", () => {
    const member = person(["ai.chat", "organization.member_read"], {
      ...inside,
      modules: new Set(["ai", "ai_chat", "billing", "credits", "organizations"]),
    });
    expect(ids("app", member)).not.toContain("app.subscription");
    const owner = person(["organization.billing"], {
      ...inside,
      modules: new Set(["billing", "organizations"]),
    });
    expect(ids("app", owner)).toContain("app.subscription");
  });

  it("offers the clients only to who has them: an agency", () => {
    const holds = ["organization.client_read"];
    const at = (kind: "standard" | "agency") =>
      ids("app", person(holds, { ...inside, organization: { ...company, kind } }));
    expect(at("standard")).not.toContain("org.clients");
    expect(at("agency")).toContain("org.clients");
  });

  it("puts the pages of the project first, never the start page itself", () => {
    const own = {
      id: "app.projects",
      area: "app",
      labelKey: "x",
      icon: "tag",
      href: "/projects",
      order: 50,
      mobile: "more",
    } as const;
    const cards = homeCards("app", person([]), [...allNav, own]).map((entry) => entry.id);
    expect(cards[0]).toBe("app.projects");
    expect(cards).not.toContain("app.home");
  });
});

describe("area screens", () => {
  const show = async (area: "app" | "platform", context: SessionContext) =>
    render(await AreaHome({ area, context, session }));

  it("greets the person, says the company and the role, and the first thing to do with its button", async () => {
    await show(
      "app",
      person(["organization.invite"], {
        ...inside,
      }),
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "Hello, Example User" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/You are in Panadería Luna/)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Start with your team" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Invite my team" })).toHaveAttribute(
      "href",
      "/org/invitations",
    );
  });

  it("is never empty: somebody without any permission still has their notifications", async () => {
    await show("app", person([], { ...inside, modules: new Set() }));
    expect(screen.queryByTestId("first-step")).toBeNull();
    expect(screen.getByRole("link", { name: /Notifications/ })).toHaveAttribute(
      "href",
      "/account/notifications",
    );
  });

  it("tells the team of the platform that they see the whole app", async () => {
    backend.plans = 3;
    await show(
      "platform",
      person(["user.get_all", "plan.get_all"], {
        tenancy: "multi",
        role: { code: "ops", name: "Operations", level: 50, systemKey: null },
      }),
    );
    expect(screen.getByRole("heading", { level: 1, name: "The platform" })).toBeInTheDocument();
    expect(screen.getByText(/in the platform as Operations/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^users\.nav/ })).toHaveAttribute(
      "href",
      "/platform/users",
    );
  });

  it("the no access state is a page with a way back", async () => {
    renderIntl(await NoAccess());
    expect(
      screen.getByRole("heading", { level: 1, name: "You don't have access" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to the start page" })).toHaveAttribute("href", "/");
  });
});
