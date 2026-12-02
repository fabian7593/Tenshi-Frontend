// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Breadcrumb } from "./breadcrumb";

const crumbs = {
  label: "Breadcrumb",
  items: [
    { label: "Platform", href: "/platform" },
    { label: "Users", href: "/platform/users" },
    { label: "Ana Rojas" },
  ],
  backLabel: "Back to Users",
};

describe("Breadcrumb", () => {
  it("is a nav with an ordered list; the last segment is the current page and has no link", () => {
    render(<Breadcrumb crumbs={crumbs} />);
    const nav = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(nav.querySelector("ol")).not.toBeNull();
    expect(screen.getByRole("link", { name: "Platform" })).toHaveAttribute("href", "/platform");
    expect(screen.getByRole("link", { name: "Users" })).toHaveAttribute("href", "/platform/users");
    const current = screen.getByText("Ana Rojas");
    expect(current).toHaveAttribute("aria-current", "page");
    expect(current.closest("a")).toBeNull();
  });

  it("gives the phone a single link back to the parent", () => {
    render(<Breadcrumb crumbs={crumbs} />);
    expect(screen.getByTestId("breadcrumb-back")).toHaveAttribute("href", "/platform/users");
    expect(screen.getByTestId("breadcrumb-back")).toHaveTextContent("Back to Users");
  });

  it("has no back link when the page has no parent", () => {
    render(<Breadcrumb crumbs={{ label: "Breadcrumb", items: [{ label: "Account" }] }} />);
    expect(screen.queryByTestId("breadcrumb-back")).toBeNull();
  });
});
