// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../test/render";
import { OrgSwitcher } from "./org-switcher";
import { filterOptions, optionCount, SWITCHER_SEARCH_MIN } from "./org-switcher-lists";
import type { ShellClientGroup, ShellOrganization } from "./types";

vi.mock("next/navigation", () => ({
  usePathname: () => "/app",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

const NAMES = ["Acme", "Café Aroma", "Globex", "Hooli", "Initech", "Panadería Sol", "Umbrella"];
const companies = (count: number): ShellOrganization[] =>
  NAMES.slice(0, count).map((name, index) => ({
    id: `o${String(index)}`,
    name,
    role: "member",
    current: index === 0,
  }));

const open = async (count: number, mode: "menu" | "sheet" = "menu") => {
  const switchOrganization = vi.fn(() => Promise.resolve());
  const view = renderIntl(
    <OrgSwitcher
      name="Acme"
      organizations={companies(count)}
      switchOrganization={switchOrganization}
      mode={mode}
    />,
  );
  await view.user.click(screen.getByRole("button", { name: /^Company: Acme/ }));
  return { ...view, switchOrganization };
};

describe("the filter of the switcher", () => {
  it("counts the companies and the client spaces together", () => {
    const groups: ShellClientGroup[] = [
      {
        agencyName: "Agencia",
        items: [
          { id: "c1", name: "Cafe" },
          { id: "c2", name: "Gym" },
        ],
      },
    ];
    expect(optionCount(companies(3), groups)).toBe(5);
    expect(SWITCHER_SEARCH_MIN).toBe(7);
  });

  it("ignores accents and case, and drops a group with no client left", () => {
    const groups: ShellClientGroup[] = [
      { agencyName: "Agencia", items: [{ id: "c1", name: "Café Nube" }] },
      { agencyName: "Otra", items: [{ id: "c2", name: "Gym" }] },
    ];
    const found = filterOptions(companies(7), groups, "CAFE");
    expect(found.organizations.map((item) => item.name)).toEqual(["Café Aroma"]);
    expect(found.groups.map((group) => group.agencyName)).toEqual(["Agencia"]);
  });
});

describe("the name on the button", () => {
  const button = (props: Partial<ComponentProps<typeof OrgSwitcher>>) => {
    renderIntl(
      <OrgSwitcher
        name={null}
        organizations={companies(2)}
        switchOrganization={vi.fn(() => Promise.resolve())}
        {...props}
      />,
    );
    return screen.getByRole("button", { name: /^Company: / });
  };

  it("is the platform for its team, which works in no company", () => {
    expect(button({ space: { kind: "platform", name: null, agency: null } })).toHaveTextContent(
      "The platform",
    );
  });

  it("is «No company» only for who can still have one", () => {
    expect(button({ space: { kind: "none", name: null, agency: null } })).toHaveTextContent(
      "No company",
    );
  });

  it("can be cut, but the whole name is in its tooltip, and it gives way to the buttons next to it", () => {
    const element = button({ name: "Consultoría y Distribución Internacional" });
    expect(element).toHaveAttribute("title", "Consultoría y Distribución Internacional");
    expect(element).toHaveClass("min-w-0");
    expect(element).not.toHaveClass("min-w-fit");
  });
});

describe("the company switcher with a search", () => {
  it("has no search with 6 options and no link to see all", async () => {
    await open(6);
    expect(screen.getByRole("menuitemradio", { name: /Acme/ })).toBeInTheDocument();
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByText("See all companies")).toBeNull();
  });

  it("has the search with 7 options, filters without accents and picks with Enter", async () => {
    const { user, switchOrganization } = await open(7);
    const search = screen.getByRole("searchbox", { name: "Search company" });
    await waitFor(() => {
      expect(search).toHaveFocus();
    });
    await user.keyboard("panaderia");
    expect(screen.getAllByRole("menuitemradio")).toHaveLength(1);
    expect(screen.getByRole("menuitemradio", { name: /Panadería Sol/ })).toBeInTheDocument();
    await user.keyboard("{Enter}");
    expect(switchOrganization).toHaveBeenCalledWith("o5");
  });

  it("says when nothing matches and links to every company", async () => {
    const { user } = await open(7);
    await user.type(screen.getByRole("searchbox"), "zzz");
    expect(screen.getByText("No company matches")).toBeInTheDocument();
    expect(screen.getByText("See all companies").closest("a")).toHaveAttribute(
      "href",
      "/account/companies",
    );
  });

  it("works the same in the sheet of a phone", async () => {
    const { user } = await open(7, "sheet");
    await user.type(screen.getByRole("searchbox", { name: "Search company" }), "hooli");
    expect(screen.getAllByRole("button", { name: /Hooli/ })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /Globex/ })).toBeNull();
    expect(screen.getByRole("link", { name: "See all companies" })).toHaveAttribute(
      "href",
      "/account/companies",
    );
  });

  it("Down goes to the first result", async () => {
    const { user } = await open(7);
    await user.keyboard("{ArrowDown}");
    expect(screen.getAllByRole("menuitemradio")[0]).toHaveFocus();
  });
});

describe("the kind of each company and a paused client space", () => {
  const kinds: ShellOrganization[] = [
    { id: "o1", name: "Acme", role: "owner", current: true, kind: "agency" },
    {
      id: "o2",
      name: "Bella",
      role: "member",
      current: false,
      kind: "client",
      agencyName: "Acme",
      paused: true,
    },
    { id: "o3", name: "Nube", role: "member", current: false, kind: "client", agencyName: null },
    { id: "o4", name: "Globex", role: "member", current: false, kind: "standard" },
  ];
  const show = async (mode: "menu" | "sheet") => {
    const switchOrganization = vi.fn(() => Promise.resolve());
    const view = renderIntl(
      <OrgSwitcher
        name="Acme"
        organizations={kinds}
        switchOrganization={switchOrganization}
        mode={mode}
      />,
    );
    await view.user.click(screen.getByRole("button", { name: /^Company: Acme/ }));
    return { ...view, switchOrganization };
  };

  it("marks an agency and a client of it, never invents an agency, and greys a paused space out", async () => {
    const { user, switchOrganization } = await show("menu");
    const badges = screen.getAllByTestId("kind-badge").map((item) => item.textContent);
    expect(badges).toEqual(["Agency", "Client of Acme", "Client"]);
    const bella = screen.getByRole("menuitemradio", { name: /Bella/ });
    expect(bella).toHaveAttribute("aria-disabled", "true");
    expect(bella).toHaveTextContent("Paused");
    expect(bella).toHaveTextContent("Acme paused it. Nobody enters until Acme resumes it.");
    await user.click(bella);
    expect(switchOrganization).not.toHaveBeenCalled();
    // A standard company has no mark
    expect(screen.getByRole("menuitemradio", { name: /Globex/ })).not.toHaveTextContent(
      /Agency|Client/,
    );
  });

  it("does the same in the sheet of a phone", async () => {
    await show("sheet");
    expect(screen.getAllByTestId("kind-badge")).toHaveLength(3);
    expect(screen.getByRole("button", { name: /Bella/ })).toBeDisabled();
    expect(screen.getByTestId("paused-note")).toHaveTextContent("Acme paused it.");
  });
});
