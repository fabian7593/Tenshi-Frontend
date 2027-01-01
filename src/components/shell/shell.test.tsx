// @vitest-environment jsdom
import { act, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../test/render";
import { Toaster } from "@/components/ui";
import { AppShell } from "./app-shell";
import { applyTheme } from "./theme-menu";
import { isPaletteShortcut } from "./command-center";
import { activeEntryOf, isActive } from "./nav-list";
import type { ShellActions, ShellProps } from "./types";

const navigation = vi.hoisted(() => ({ pathname: "/app", push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
  useRouter: () => ({ push: navigation.push, refresh: navigation.refresh }),
}));
vi.mock("@/features/notification/bell-actions", () => ({
  unreadCountAction: () => Promise.resolve(0),
  loadBellAction: () => Promise.resolve({ ok: true, unread: 0, items: [], total: 0 }),
  readAllAction: () => Promise.resolve(true),
  markReadAction: () => Promise.resolve(true),
}));
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    onClick,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
    onClick?: (event: React.MouseEvent) => void;
  }) => (
    <a
      href={href}
      {...rest}
      onClick={(event) => {
        // jsdom cannot navigate: the click is enough for the test
        event.preventDefault();
        onClick?.(event);
      }}
    >
      {children}
    </a>
  ),
}));

const entry = (
  id: string,
  area: "app" | "org" | "platform" | "account",
  labelKey: string,
  href: string,
  icon: string,
) => ({ id, area, labelKey, icon, href, order: 0, mobile: "tab" }) as const;

const home = entry("app.home", "app", "home.nav.workspace", "/app", "home");
const org = {
  ...entry("org.home", "org", "home.nav.organization", "/org", "building"),
  pageTabs: [
    {
      id: "org.members",
      labelKey: "organizations.nav.members",
      icon: "users",
      href: "/org/members",
    },
  ],
};
const account = entry("account.home", "account", "account.nav.account", "/account", "user");

function makeActions(): ShellActions {
  return {
    setPreference: vi.fn(() => Promise.resolve({ ok: true })),
    signOut: vi.fn(() => Promise.resolve()),
    signOutEverywhere: vi.fn(() => Promise.resolve()),
    switchOrganization: vi.fn(() => Promise.resolve()),
  };
}

function makeProps(overrides: Partial<ShellProps> = {}): ShellProps {
  return {
    brand: "TENSHI",
    user: { name: "Ana Rojas", email: "ana@example.com" },
    tenancy: "single",
    organizationName: null,
    organizations: [],
    groups: [
      { area: "app", entries: [home] },
      { area: "org", entries: [org] },
      { area: "account", entries: [account] },
    ],
    tabs: [home, org, account],
    theme: "system",
    locale: "en",
    locales: ["en", "es"],
    actions: makeActions(),
    ...overrides,
  };
}

const renderShell = (props: ShellProps) =>
  renderIntl(
    <>
      <AppShell props={props}>
        <h1>Page</h1>
      </AppShell>
      <Toaster />
    </>,
  );

beforeEach(() => {
  navigation.pathname = "/app";
  document.documentElement.removeAttribute("data-theme");
});

describe("helpers", () => {
  it("marks the current page and its parents as active", () => {
    expect(isActive("/org", "/org", true)).toBe(true);
    expect(isActive("/org/members", "/org", true)).toBe(false);
    expect(isActive("/org/members", "/org", false)).toBe(true);
    expect(isActive("/organization", "/org", false)).toBe(false);
  });

  it("the menu says where the person is, also in a page that is not in it", () => {
    const home = { id: "home", href: "/org" };
    const company = { id: "company", href: "/org/settings", pageTabs: [{ href: "/org/members" }] };
    const plans = { id: "plans", href: "/platform/plans" };
    const at = (pathname: string) => activeEntryOf(pathname, [home, company, plans])?.id ?? null;
    expect(at("/org")).toBe("home");
    expect(at("/org/settings")).toBe("company");
    expect(at("/org/members/5")).toBe("company");
    // The editor of a plan is under the plans
    expect(at("/platform/plans/4")).toBe("plans");
    expect(at("/platform/plans/new")).toBe("plans");
    // The home of an area does not stand for the pages below it, and a name that starts the same is another page
    expect(at("/org/billing")).toBeNull();
    expect(at("/platform/plansets")).toBeNull();
  });

  it("applies a theme at once: no attribute means system", () => {
    applyTheme("dark");
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    applyTheme("light");
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
    applyTheme("system");
    expect(document.documentElement).not.toHaveAttribute("data-theme");
  });

  it("recognizes Ctrl+K and Cmd+K", () => {
    expect(isPaletteShortcut({ key: "k", ctrlKey: true, metaKey: false })).toBe(true);
    expect(isPaletteShortcut({ key: "K", ctrlKey: false, metaKey: true })).toBe(true);
    expect(isPaletteShortcut({ key: "k", ctrlKey: false, metaKey: false })).toBe(false);
    expect(isPaletteShortcut({ key: "j", ctrlKey: true, metaKey: false })).toBe(false);
  });
});

describe("the space on a phone", () => {
  const linesFor = (name: string, kind: "company" | "client") => {
    const { container, unmount } = renderShell(
      makeProps({
        tenancy: "multi",
        organizationName: name,
        space: { kind, name, agency: kind === "client" ? "Horizonte" : null },
      }),
    );
    // The top block of the phone is the header that the wide screens hide
    const phone = container.querySelector('header[class~="md:hidden"]') as HTMLElement;
    const line = within(phone).queryByTestId("space-line")?.textContent ?? null;
    unmount();
    return line;
  };

  it("writes whole under the bar the name that its button cuts at 360 px, and not a short one", () => {
    expect(linesFor("Panadería Luna", "company")).toBe("Panadería Luna · Company");
    expect(linesFor("Acme", "company")).toBeNull();
  });

  it("says nothing inside a client: the strip of the agency, under it, already does", () => {
    expect(linesFor("Consultoría San José", "client")).toBeNull();
  });
});

describe("AppShell menu", () => {
  it("brings the entry of this page into sight in a menu longer than the screen", () => {
    const seen: (string | null)[] = [];
    // jsdom has no layout: the call is what counts
    const before = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (
      this: Element,
    ) {
      seen.push(this.getAttribute("href"));
    });
    navigation.pathname = "/org/members";
    renderShell(makeProps());
    expect(new Set(seen)).toEqual(new Set(["/org"]));
    before.mockRestore();
  });

  it("lists the areas it was given with translated names and marks the current page", () => {
    renderShell(makeProps());
    const sidebar = screen.getByRole("complementary");
    const menu = within(sidebar).getByRole("navigation", { name: "Main menu" });
    expect(within(menu).getByRole("list", { name: "Workspace" })).toBeInTheDocument();
    expect(within(menu).getByRole("list", { name: "Company" })).toBeInTheDocument();
    expect(within(menu).queryByText("Platform")).not.toBeInTheDocument();
    expect(within(menu).getByRole("link", { name: "Home" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(menu).getByRole("link", { name: "Company" })).not.toHaveAttribute("aria-current");
  });

  it("keeps one entry lit on the tabs inside its page, which are not in the menu", () => {
    navigation.pathname = "/org/members";
    renderShell(makeProps());
    const menu = within(screen.getByRole("complementary")).getByRole("navigation", {
      name: "Main menu",
    });
    expect(within(menu).getByRole("link", { name: "Company" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(menu).getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
    expect(within(menu).queryByRole("link", { name: "Members" })).not.toBeInTheDocument();
  });

  it("speaks the language of the messages", () => {
    renderIntl(
      <AppShell props={makeProps({ locale: "es" })}>
        <h1>Página</h1>
      </AppShell>,
      { locale: "es" },
    );
    const menu = within(screen.getByRole("complementary")).getByRole("navigation", {
      name: "Menú principal",
    });
    expect(within(menu).getByRole("link", { name: "Inicio" })).toBeInTheDocument();
    expect(within(menu).getByRole("link", { name: "Cuenta" })).toBeInTheDocument();
  });

  it("has a skip link and the page content in main", () => {
    renderShell(makeProps());
    expect(screen.getByRole("link", { name: "Skip to the content" })).toHaveAttribute(
      "href",
      "#main",
    );
    expect(
      within(screen.getByRole("main")).getByRole("heading", { name: "Page" }),
    ).toBeInTheDocument();
  });

  it("has a bottom tab bar with the tabs and More, which opens the full menu as a sheet", async () => {
    const { user } = renderShell(makeProps());
    const bars = screen.getAllByRole("navigation", { name: "Main menu" });
    const tabBar = bars.find((bar) => bar.className.includes("fixed")) as HTMLElement;
    expect(within(tabBar).getAllByRole("link")).toHaveLength(3);
    await user.click(within(tabBar).getByRole("button", { name: "More" }));
    const sheet = screen.getByRole("dialog", { name: "More" });
    expect(within(sheet).getByRole("navigation", { name: "Full menu" })).toBeInTheDocument();
    await user.click(within(sheet).getByRole("link", { name: "Company" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "More" })).not.toBeInTheDocument();
    });
  });

  it("opens the menu drawer from the top bar", async () => {
    const { user } = renderShell(makeProps());
    await user.click(screen.getByRole("button", { name: "Open the menu" }));
    const drawer = screen.getByRole("dialog", { name: "Main menu" });
    expect(within(drawer).getByRole("link", { name: "Account" })).toBeInTheDocument();
  });
});

/** The choices of an item of the account menu open under it, inside the menu. */
async function openChoices(user: ReturnType<typeof renderShell>["user"], name: RegExp) {
  const item = screen.getByRole("menuitem", { name });
  expect(item).toHaveAttribute("aria-expanded", "false");
  await user.click(item);
  expect(item).toHaveAttribute("aria-expanded", "true");
}
async function pickFocused(user: ReturnType<typeof renderShell>["user"], option: string) {
  (await screen.findByRole("menuitemradio", { name: option })).focus();
  await user.keyboard("{Enter}");
}
async function choose(user: ReturnType<typeof renderShell>["user"], name: RegExp, option: string) {
  await openChoices(user, name);
  await pickFocused(user, option);
}

describe("AppShell top bar", () => {
  it("shows the organization switcher only in multi-tenant mode", () => {
    const { unmount } = renderShell(makeProps());
    expect(screen.queryByRole("button", { name: /^Company/ })).not.toBeInTheDocument();
    unmount();
    renderShell(
      makeProps({
        tenancy: "multi",
        organizationName: "Acme Inc.",
        organizations: [
          { id: "o1", name: "Acme Inc.", current: true },
          { id: "o2", name: "Globex", current: false },
        ],
      }),
    );
    expect(screen.getAllByRole("button", { name: "Company: Acme Inc." }).length).toBeGreaterThan(0);
  });

  it("switches organization from the menu", async () => {
    const props = makeProps({
      tenancy: "multi",
      organizationName: "Acme Inc.",
      organizations: [
        { id: "o1", name: "Acme Inc.", current: true },
        { id: "o2", name: "Globex", current: false },
      ],
    });
    const { user } = renderShell(props);
    const [trigger] = screen.getAllByRole("button", { name: "Company: Acme Inc." });
    await user.click(trigger as HTMLElement);
    expect(screen.getByRole("menuitemradio", { name: "Acme Inc." })).toBeChecked();
    await user.click(screen.getByRole("menuitemradio", { name: "Globex" }));
    expect(props.actions.switchOrganization).toHaveBeenCalledWith("o2");
  });

  it("changes the theme at once from the account menu and saves it", async () => {
    const props = makeProps();
    const { user } = renderShell(props);
    // Out of the top bar by default (LAYOUT.TOPBAR.THEME)
    expect(screen.queryByRole("button", { name: "Theme" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Menu of Ana Rojas" }));
    await choose(user, /^Theme/, "Dark");
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(props.actions.setPreference).toHaveBeenCalledWith({ theme: "dark" });
  });

  it("tells the user when a preference could not be saved", async () => {
    const props = makeProps();
    vi.mocked(props.actions.setPreference).mockResolvedValue({ ok: false });
    const { user } = renderShell(props);
    await user.click(screen.getByRole("button", { name: "Menu of Ana Rojas" }));
    await choose(user, /^Theme/, "Light");
    expect(await screen.findByText(/could not be saved/)).toBeInTheDocument();
  });

  it("changes the language and renders again without a reload", async () => {
    const props = makeProps();
    const { user } = renderShell(props);
    expect(screen.queryByRole("button", { name: "Language: English" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Menu of Ana Rojas" }));
    await openChoices(user, /^Language/);
    expect(await screen.findByRole("menuitemradio", { name: "English" })).toBeChecked();
    await pickFocused(user, "Español");
    expect(props.actions.setPreference).toHaveBeenCalledWith({ language: "es" });
    await waitFor(() => {
      expect(navigation.refresh).toHaveBeenCalled();
    });
  });

  it("opens the notifications list: empty state and the link to all of them", async () => {
    const { user } = renderShell(makeProps());
    await user.click(screen.getAllByRole("button", { name: "Notifications" })[0] as HTMLElement);
    expect(await screen.findByText("You are all caught up.")).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "View all" })).toHaveAttribute(
      "href",
      "/account/notifications",
    );
  });
});

describe("user menu", () => {
  it("shows who is signed in, links to the account and signs out", async () => {
    const props = makeProps();
    const { user } = renderShell(props);
    await user.click(screen.getByRole("button", { name: "Menu of Ana Rojas" }));
    expect(screen.getByText("ana@example.com")).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Account" })).toHaveAttribute("href", "/account");
    await user.click(screen.getByRole("menuitem", { name: "Sign out" }));
    expect(props.actions.signOut).toHaveBeenCalledOnce();
  });

  it("asks before signing out everywhere", async () => {
    const props = makeProps();
    const { user } = renderShell(props);
    await user.click(screen.getByRole("button", { name: "Menu of Ana Rojas" }));
    await user.click(screen.getByRole("menuitem", { name: "Sign out everywhere" }));
    const dialog = await screen.findByRole("dialog", { name: "Sign out of every device?" });
    expect(props.actions.signOutEverywhere).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(props.actions.signOutEverywhere).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Menu of Ana Rojas" }));
    await user.click(screen.getByRole("menuitem", { name: "Sign out everywhere" }));
    await user.click(
      within(await screen.findByRole("dialog", { name: "Sign out of every device?" })).getByRole(
        "button",
        {
          name: "Sign out everywhere",
        },
      ),
    );
    expect(props.actions.signOutEverywhere).toHaveBeenCalledOnce();
  });
});

describe("command palette of the shell", () => {
  it("opens with Ctrl+K, lists the screens of the menu and the sign-out command, and navigates", async () => {
    const { user } = renderShell(makeProps());
    await user.keyboard("{Control>}k{/Control}");
    const dialog = await screen.findByRole("dialog", { name: "Command palette" });
    expect(
      within(dialog)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Home", "Company", "Members", "Account", "Sign out"]);
    await user.type(within(dialog).getByRole("combobox"), "members");
    await user.keyboard("{Enter}");
    expect(navigation.push).toHaveBeenCalledWith("/org/members");
  });

  it("runs sign out from the palette and opens from the search button", async () => {
    const props = makeProps();
    const { user } = renderShell(props);
    await user.click(screen.getAllByRole("button", { name: /Search/ })[0] as HTMLElement);
    const dialog = await screen.findByRole("dialog", { name: "Command palette" });
    await user.click(within(dialog).getByRole("option", { name: "Sign out" }));
    expect(props.actions.signOut).toHaveBeenCalledOnce();
  });

  it("toggles closed with a second Ctrl+K", async () => {
    const { user } = renderShell(makeProps());
    await user.keyboard("{Control>}k{/Control}");
    await screen.findByRole("dialog", { name: "Command palette" });
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true }));
    });
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Command palette" })).not.toBeInTheDocument();
    });
  });
});
