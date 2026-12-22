// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../test/render";
import { Sidebar } from "./sidebar";
import type { ShellProps } from "./types";

vi.mock("next/navigation", () => ({
  usePathname: () => "/app",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
// The search lives in the command center, tested in shell.test.tsx
vi.mock("./search-entry", () => ({ SearchEntry: () => null }));

const props = (poweredBy: string | null): ShellProps => ({
  brand: "TENSHI",
  user: { name: "Ana Rojas", email: "ana@example.com" },
  tenancy: "multi",
  organizationName: "Acme Inc.",
  organizations: [],
  groups: [],
  tabs: [],
  theme: "system",
  locale: "en",
  locales: ["en"],
  companyBrand: { name: "Acme Inc.", logo: null, poweredBy },
  actions: {
    setPreference: vi.fn(() => Promise.resolve({ ok: true as const })),
    signOut: vi.fn(() => Promise.resolve()),
    signOutEverywhere: vi.fn(() => Promise.resolve()),
    switchOrganization: vi.fn(() => Promise.resolve()),
  },
});

describe("Sidebar, its foot", () => {
  it("puts «Powered by» and the button that folds the menu on one row, to leave room for the menu", () => {
    renderIntl(<Sidebar props={props("TENSHI")} collapsed={false} onToggle={vi.fn()} />);
    const foot = screen.getByTestId("sidebar-foot");
    expect(foot).toContainElement(screen.getByTestId("powered-by"));
    expect(foot).toContainElement(screen.getByRole("button", { name: "Collapse the menu" }));
  });

  it("keeps only the button when the company hides «Powered by», and when the menu is folded", () => {
    const { unmount } = renderIntl(
      <Sidebar props={props(null)} collapsed={false} onToggle={vi.fn()} />,
    );
    expect(screen.queryByTestId("powered-by")).toBeNull();
    expect(screen.getByRole("button", { name: "Collapse the menu" })).toBeInTheDocument();
    unmount();
    renderIntl(<Sidebar props={props("TENSHI")} collapsed onToggle={vi.fn()} />);
    expect(screen.queryByTestId("powered-by")).toBeNull();
    expect(screen.getByRole("button", { name: "Expand the menu" })).toBeInTheDocument();
  });
});
