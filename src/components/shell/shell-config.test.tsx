// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../test/render";
import { AppShell } from "./app-shell";
import { PublicControls } from "./public-controls";
import type { ShellProps } from "./types";
import { defaultConfig } from "../../lib/frontend-config/schema";

/** `LAYOUT` and `THEME` of tenshi-frontend-config.json decide what the shell renders. */
const config = vi.hoisted(() => ({ value: null as object | null }));
vi.mock("../../../tenshi-web.config", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  get frontendConfig() {
    return config.value;
  },
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/app",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

const home = {
  id: "app.home",
  area: "app",
  labelKey: "home.nav.workspace",
  icon: "home",
  href: "/app",
  order: 0,
  mobile: "tab",
} as const;

const props: ShellProps = {
  brand: "TENSHI",
  user: { name: "Ana Rojas", email: "ana@example.com" },
  tenancy: "single",
  organizationName: null,
  organizations: [],
  groups: [{ area: "app", entries: [home] }],
  tabs: [home],
  theme: "system",
  locale: "en",
  locales: ["en", "es"],
  actions: {
    setPreference: vi.fn(() => Promise.resolve({ ok: true })),
    signOut: vi.fn(() => Promise.resolve()),
    signOutEverywhere: vi.fn(() => Promise.resolve()),
    switchOrganization: vi.fn(() => Promise.resolve()),
  },
};

function use(patch: { LAYOUT?: object; THEME?: object }) {
  const base = defaultConfig();
  config.value = {
    ...base,
    LAYOUT: { ...base.LAYOUT, ...patch.LAYOUT },
    THEME: { ...base.THEME, ...patch.THEME },
  };
}

const shell = () =>
  renderIntl(
    <AppShell props={props}>
      <h1>Page</h1>
    </AppShell>,
  );

describe("shell by configuration", () => {
  it("tabs: the bottom bar shows and the phone bar has no hamburger", () => {
    use({});
    shell();
    expect(screen.getAllByRole("navigation", { name: "Main menu" }).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "More" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Open the menu" })).toHaveLength(1);
  });

  it("drawer: no bottom bar, and the phone bar opens the drawer with the same entries", async () => {
    use({ LAYOUT: { MOBILE_NAVIGATION: "drawer" } });
    const { user } = shell();
    expect(screen.queryByRole("button", { name: "More" })).toBeNull();
    const buttons = screen.getAllByRole("button", { name: "Open the menu" });
    expect(buttons).toHaveLength(2);
    await user.click(buttons[0] as HTMLElement);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getAllByRole("link")).toHaveLength(1);
    expect(within(dialog).getAllByRole("link")[0]).toHaveAttribute("href", "/app");
  });

  it("hides the command palette, the language switcher and the theme switcher on request", () => {
    use({
      LAYOUT: { COMMAND_PALETTE: false, LANGUAGE_SWITCHER: false },
      THEME: { USER_CAN_CHANGE: false, MODE: "dark" },
    });
    shell();
    expect(screen.queryByRole("button", { name: "Search" })).toBeNull();
    expect(screen.queryByTestId("menu-search")).toBeNull();
    expect(screen.queryByRole("button", { name: /theme/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /language/i })).toBeNull();
  });

  it("by default the top bar holds the company, the credits, the notifications and the account; the rest is elsewhere", async () => {
    use({});
    const { user } = shell();
    expect(screen.queryByRole("button", { name: /Search or run a command/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Search" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Theme" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Language/ })).toBeNull();
    // The search at the top of the menu, the theme and the language in the account menu
    expect(screen.getByTestId("menu-search")).toHaveAccessibleName(/Search/);
    await user.click(screen.getAllByRole("button", { name: /^Menu of/ })[0] as HTMLElement);
    expect(screen.getByRole("menuitem", { name: /^Theme/ })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /^Language/ })).toBeInTheDocument();
  });

  it("LAYOUT.TOPBAR puts each extra back in the bar, and out of the menus", async () => {
    use({ LAYOUT: { TOPBAR: { SEARCH: true, THEME: true, LANGUAGE: true } } });
    const { user } = shell();
    expect(
      screen.getAllByRole("button", { name: /Search or run a command/ }).length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "Theme" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /^Language/ }).length).toBeGreaterThan(0);
    expect(screen.queryByTestId("menu-search")).toBeNull();
    await user.click(screen.getAllByRole("button", { name: /^Menu of/ })[0] as HTMLElement);
    expect(screen.queryByRole("menuitem", { name: /^Theme/ })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: /^Language/ })).toBeNull();
  });

  it("the public pages follow the same switches", () => {
    use({ LAYOUT: { LANGUAGE_SWITCHER: false }, THEME: { USER_CAN_CHANGE: false } });
    renderIntl(
      <PublicControls
        theme="system"
        locale="en"
        locales={["en", "es"]}
        setPreference={props.actions.setPreference}
      />,
    );
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });
});
