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

  it("speaks Spanish", () => {
    renderIntl(<CompanyList items={items} enter={vi.fn(() => Promise.resolve())} />, {
      locale: "es",
    });
    expect(screen.getByText("Propietario")).toBeInTheDocument();
    expect(screen.getByText("Actual")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Entrar a Hooli" })).toBeInTheDocument();
  });
});
