// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../test/render";
import { makeContext } from "../../../test/helpers";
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

describe("area screens", () => {
  it("renders a calm empty state with a greeting in the workspace", async () => {
    render(await AreaHome({ area: "app", name: "Ana" }));
    expect(screen.getByRole("heading", { level: 1, name: "Your workspace" })).toBeInTheDocument();
    expect(screen.getByText("Hello, Ana")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Nothing here yet" })).toBeInTheDocument();
  });

  it("describes the other areas", async () => {
    render(await AreaHome({ area: "org", name: "Ana" }));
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
