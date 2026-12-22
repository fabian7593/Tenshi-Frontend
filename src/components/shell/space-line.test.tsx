// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIntl } from "../../../test/render";
import type { WorkSpace } from "@/lib/session";
import { NavList } from "./nav-list";
import { SpaceLine } from "./space-line";

const LONG = "Consultoría y Distribución Internacional San José de la Montaña";
const at = (kind: WorkSpace["kind"], name: string | null = null, agency: string | null = null) =>
  ({ kind, name, agency }) satisfies WorkSpace;

describe("the line that says where the person is", () => {
  it("says the real name of the space and what it is", () => {
    const { rerender } = renderIntl(<SpaceLine space={at("company", "Panadería Luna")} />);
    expect(screen.getByTestId("space-line")).toHaveTextContent("Panadería LunaCompany");
    rerender(<SpaceLine space={at("client", "Café Norte", "Agencia Horizonte")} />);
    expect(screen.getByTestId("space-line")).toHaveTextContent(
      "Café NorteClient of Agencia Horizonte",
    );
    rerender(<SpaceLine space={at("platform")} />);
    expect(screen.getByTestId("space-line")).toHaveTextContent("The platformThe whole app");
    rerender(<SpaceLine space={at("none")} />);
    expect(screen.getByTestId("space-line")).toHaveTextContent("No companyCreate or join one");
  });

  it("never cuts a long name, in the menu or on top of the phone", () => {
    const { rerender } = renderIntl(<SpaceLine space={at("company", LONG)} />);
    expect(screen.getByText(LONG).className).not.toMatch(/truncate|line-clamp/);
    rerender(<SpaceLine space={at("company", LONG)} compact />);
    expect(screen.getByText(LONG).className).not.toMatch(/truncate|line-clamp/);
  });

  it("does not repeat a name that is next to it: only what it is, or nothing for a company like any other", () => {
    const { rerender } = renderIntl(<SpaceLine space={at("company", "Acme")} beside="Acme" />);
    expect(screen.queryByTestId("space-line")).toBeNull();
    rerender(<SpaceLine space={at("client", "Acme", "Horizonte")} beside="Acme" compact />);
    expect(screen.getByTestId("space-line")).toHaveTextContent(/^Client of Horizonte$/);
    // A brand with another name does not hide the company it works in
    rerender(<SpaceLine space={at("company", "Acme")} beside="Agencia Horizonte" />);
    expect(screen.getByTestId("space-line")).toHaveTextContent("AcmeCompany");
  });

  it("is not there in a SaaS without companies", () => {
    renderIntl(<SpaceLine space={null} />);
    expect(screen.queryByTestId("space-line")).toBeNull();
  });

  it("gives the name of the company to its section of the menu", () => {
    renderIntl(<NavList groups={[{ area: "org", entries: [] }]} companyName="Panadería Luna" />);
    expect(screen.getByRole("list", { name: "Panadería Luna" })).toBeInTheDocument();
  });
});
