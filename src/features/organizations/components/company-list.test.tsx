// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { CompanyList } from "./company-list";

const items = [
  { id: "o1", name: "Acme", role: "owner", current: true },
  { id: "o2", name: "Hooli", role: "member", current: false },
];

describe("CompanyList", () => {
  it("marks the current company, says the role of each and offers Enter on the others", async () => {
    const enter = vi.fn(() => Promise.resolve());
    const { user } = renderIntl(<CompanyList items={items} enter={enter} />);
    expect(screen.getByText("Owner")).toBeInTheDocument();
    expect(screen.getByText("Member")).toBeInTheDocument();
    expect(screen.getByText("Current")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Enter Acme" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Enter Hooli" }));
    expect(enter).toHaveBeenCalledWith("o2");
  });

  it("shows the name the company gave the role, never a code such as org_owner or CUSTOMER", () => {
    renderIntl(
      <CompanyList
        items={[
          { id: "o4", name: "Agencia Nube", role: "CUSTOMER", roleName: "Client", current: false },
          { id: "o5", name: "Panaderia", role: "soporte", roleName: "Soporte", current: true },
          { id: "o6", name: "Old", role: "org_owner", roleName: null, current: false },
        ]}
        enter={vi.fn(() => Promise.resolve())}
      />,
    );
    expect(screen.getByText("Client")).toBeInTheDocument();
    expect(screen.getByText("Soporte")).toBeInTheDocument();
    expect(screen.queryByText("CUSTOMER")).toBeNull();
    // Without a name (an older backend) the code is still shown, as before
    expect(screen.getByText("org_owner")).toBeInTheDocument();
  });

  it("marks a suspended company, hides Enter and tells the owner the reason", () => {
    const enter = vi.fn(() => Promise.resolve());
    renderIntl(
      <CompanyList
        items={[
          {
            id: "o3",
            name: "Globex",
            role: "owner",
            current: false,
            suspended: true,
            suspendedReason: "Unpaid invoice",
          },
        ]}
        enter={enter}
      />,
    );
    expect(screen.getByText("Suspended")).toBeInTheDocument();
    expect(screen.getByTestId("suspended-reason")).toHaveTextContent("Reason: Unpaid invoice");
    expect(screen.queryByRole("button", { name: "Enter Globex" })).toBeNull();
  });

  it("has no search for a few companies, and a search plus pages of 20 for many", async () => {
    const { user, unmount } = renderIntl(
      <CompanyList items={items} enter={vi.fn(() => Promise.resolve())} />,
    );
    expect(screen.queryByRole("searchbox")).toBeNull();
    unmount();
    const many = Array.from({ length: 45 }, (_, index) => ({
      id: `m${String(index)}`,
      name: index === 30 ? "Café Último" : `Company ${String(index).padStart(2, "0")}`,
      role: "member",
      current: false,
    }));
    const view = renderIntl(<CompanyList items={many} enter={vi.fn(() => Promise.resolve())} />);
    expect(screen.getAllByTestId("my-company")).toHaveLength(20);
    expect(screen.getByText("Page 1 of 3")).toBeInTheDocument();
    await view.user.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.getByText("Page 2 of 3")).toBeInTheDocument();
    await view.user.type(screen.getByRole("searchbox", { name: "Search company" }), "cafe ultimo");
    expect(screen.getAllByTestId("my-company")).toHaveLength(1);
    expect(screen.queryByText(/Page \d of/)).toBeNull();
    await view.user.clear(screen.getByRole("searchbox"));
    await view.user.type(screen.getByRole("searchbox"), "zzz");
    expect(screen.getByText("No company matches")).toBeInTheDocument();
    expect(user).toBeDefined();
  });

  it("speaks Spanish", () => {
    renderIntl(<CompanyList items={items} enter={vi.fn(() => Promise.resolve())} />, {
      locale: "es",
    });
    expect(screen.getByText("Propietario")).toBeInTheDocument();
    expect(screen.getByText("Actual")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Entrar a Hooli" })).toBeInTheDocument();
  });
});
