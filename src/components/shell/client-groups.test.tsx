// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../test/render";
import { ClientGroupsSheet } from "./client-groups";
import { roleLabelOf } from "./role-label";

const groups = [
  {
    agencyName: "Agencia Nube",
    items: [
      { id: "c1", name: "Cafe Aroma", current: true },
      { id: "c2", name: "Gimnasio Fuerte", suspended: true },
      { id: "c3", name: "Acme Bakery" },
    ],
  },
];

describe("client spaces in the switcher", () => {
  it("marks the space the person is in, enters the others and never a suspended one", async () => {
    const onEnter = vi.fn();
    const { user } = renderIntl(<ClientGroupsSheet groups={groups} onEnter={onEnter} />);
    expect(screen.getByRole("heading", { name: "Clients of Agencia Nube" })).toBeInTheDocument();
    const here = screen.getByRole("button", { name: /Cafe Aroma/ });
    expect(here).toHaveAttribute("aria-current", "true");
    expect(screen.getByLabelText("You are here")).toBeInTheDocument();
    await user.click(here);
    expect(onEnter).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /Gimnasio Fuerte/ })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: /Acme Bakery/ }));
    expect(onEnter).toHaveBeenCalledWith("c3");
  });

  it("speaks Spanish", () => {
    renderIntl(<ClientGroupsSheet groups={groups} onEnter={vi.fn()} />, { locale: "es" });
    expect(screen.getByRole("heading", { name: "Clientes de Agencia Nube" })).toBeInTheDocument();
    expect(screen.getByLabelText("Estás aquí")).toBeInTheDocument();
  });
});

describe("roleLabelOf", () => {
  const translate = (code: string) => ({ owner: "Owner" })[code] ?? null;

  it("prefers the name the company gave the role, then the code translated, then the code", () => {
    expect(roleLabelOf({ role: "CUSTOMER", roleName: "Client" }, translate)).toBe("Client");
    expect(roleLabelOf({ role: "owner", roleName: null }, translate)).toBe("Owner");
    expect(roleLabelOf({ role: "org_owner", roleName: "  " }, translate)).toBe("org_owner");
    expect(roleLabelOf({ role: "" }, translate)).toBeNull();
    expect(roleLabelOf({}, translate)).toBeNull();
  });
});
