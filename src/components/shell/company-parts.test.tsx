// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIntl } from "../../../test/render";
import { OrganizationName } from "./company-parts";

describe("OrganizationName", () => {
  it("never cuts the name of a company: a long one takes two lines (a phone has no tooltip)", () => {
    renderIntl(
      <OrganizationName
        organization={{ id: "a", name: "Agencia Horizonte", current: true, kind: "agency" }}
      />,
    );
    const name = screen.getByText("Agencia Horizonte");
    expect(name).not.toHaveClass("truncate");
    expect(name).toHaveClass("break-words");
    expect(name.parentElement).toHaveClass("flex-wrap");
  });
});
