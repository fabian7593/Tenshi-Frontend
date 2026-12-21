// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../test/render";
import { makeContext } from "../../../test/helpers";
import { LANGUAGES } from "@/lib/i18n/languages";
import type { SessionContext } from "@/lib/session";
import en from "../../messages/en.json";

vi.mock("next/navigation", () => ({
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
  getTranslations: (namespace?: string) =>
    Promise.resolve((key: string, values?: Record<string, string>) => {
      const path = [namespace, key].filter(Boolean).join(".");
      const found = path
        .split(".")
        .reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], en);
      return String(found).replace(/\{(\w+)\}/g, (_, name: string) => values?.[name] ?? "");
    }),
}));

const { AreaPage } = await import("./area-page");
const { AreaHome, NoAccess } = await import("./components/area-home");
const { firstStepOf } = await import("./first-step");

const messagesOf = (locale: string) =>
  JSON.parse(readFileSync(`src/messages/${locale}.json`, "utf8")) as Record<string, unknown>;

const asRole = (
  systemKey: "client" | "super_admin" | "admin" | "owner",
  tenancy: "single" | "multi" = "single",
) => makeContext({ role: { code: "x", name: "X", level: 1, systemKey }, tenancy });

describe("AreaPage decides like the menu does", () => {
  it("shows the start page of an area the role includes", () => {
    const element = AreaPage({ area: "app", path: [], context: asRole("client") });
    expect(element).toMatchObject({ type: AreaHome, props: { area: "app", name: "Example User" } });
    expect(AreaPage({ area: "platform", path: [], context: asRole("super_admin") })).toMatchObject({
      type: AreaHome,
      props: { area: "platform" },
    });
  });

  it("answers no access for an area the role does not include", () => {
    expect(AreaPage({ area: "platform", path: [], context: asRole("client") })).toMatchObject({
      type: NoAccess,
    });
    expect(AreaPage({ area: "org", path: [], context: asRole("admin", "single") })).toMatchObject({
      type: NoAccess,
    });
  });

  it("answers not found for an area that does not exist or a path nothing declares", () => {
    expect(() => AreaPage({ area: "nope", path: [], context: asRole("client") })).toThrow(
      "NEXT_NOT_FOUND",
    );
    expect(() => AreaPage({ area: "app", path: ["nothing"], context: asRole("client") })).toThrow(
      "NEXT_NOT_FOUND",
    );
    expect(() => AreaPage({ area: "app", path: ["x", "y"], context: asRole("client") })).toThrow(
      "NEXT_NOT_FOUND",
    );
  });

  it("a path inside a closed area is no access, not not-found", () => {
    expect(
      AreaPage({ area: "platform", path: ["users"], context: asRole("client") }),
    ).toMatchObject({ type: NoAccess });
  });
});

describe("the first thing to do", () => {
  const person = (permissions: string[], overrides: Partial<SessionContext> = {}) =>
    makeContext({
      permissions: new Map(permissions.map((code) => [code, "all"] as const)),
      modules: new Set(["billing"]),
      ...overrides,
    });
  const company = {
    tenancy: "multi",
    organization: { id: "org-1", name: "Acme" },
  } as Partial<SessionContext>;

  it("is the team for who can invite, and the plan for who pays it", () => {
    expect(
      firstStepOf("app", person(["organization.invite", "organization.billing"], company)),
    ).toBe("invite");
    expect(firstStepOf("app", person(["organization.billing"], company))).toBe("choosePlan");
    expect(firstStepOf("app", person([]))).toBe("choosePlan");
  });

  it("is what the platform sells for its team", () => {
    const team = {
      role: { code: "team", name: "Team", level: 80, systemKey: null },
    } as Partial<SessionContext>;
    expect(
      firstStepOf("platform", person(["plan.create", "plan.get_all", "user.get_all"], team)),
    ).toBe("sell");
    // Who only looks at the plans is not told to create them
    const both = { ...team, modules: new Set(["billing", "users"]) };
    expect(firstStepOf("platform", person(["plan.get_all", "user.get_all"], both))).toBe("users");
    expect(
      firstStepOf("platform", person(["user.get_all"], { ...team, modules: new Set(["users"]) })),
    ).toBe("users");
  });

  it("is the account of the person when there is nothing else they can open", () => {
    expect(firstStepOf("app", person([], company))).toBe("profile");
    expect(firstStepOf("app", person([], { modules: new Set() }))).toBe("profile");
  });

  it("talks to the owner of a business, never about the backend, in every language", () => {
    for (const locale of LANGUAGES) {
      const texts = JSON.stringify(
        (messagesOf(locale).home as Record<string, unknown>).first,
      ).toLowerCase();
      for (const word of ["backend", "módulo", "module", "后端", "模块", "バックエンド"])
        expect(texts, `${locale}: ${word}`).not.toContain(word);
    }
  });
});

describe("area screens", () => {
  it("greets the person and says the first thing to do, with its button", async () => {
    render(await AreaHome({ area: "app", name: "Ana", first: "invite" }));
    expect(screen.getByRole("heading", { level: 1, name: "Your workspace" })).toBeInTheDocument();
    expect(screen.getByText("Hello, Ana")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Start with your team" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Invite my team" })).toHaveAttribute(
      "href",
      "/org/invitations",
    );
  });

  it("describes the other areas", async () => {
    render(await AreaHome({ area: "org", name: "Ana", first: "profile" }));
    expect(
      screen.getByText("Members, invitations and settings of your organization."),
    ).toBeInTheDocument();
  });

  it("the no access state is a page with a way back", async () => {
    renderIntl(await NoAccess());
    expect(
      screen.getByRole("heading", { level: 1, name: "You don't have access" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to the start page" })).toHaveAttribute("href", "/");
  });
});
