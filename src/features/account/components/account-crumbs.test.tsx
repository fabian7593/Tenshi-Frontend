// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { AccountCrumbs } from "./account-crumbs";

const place = vi.hoisted(() => ({ pathname: "/account" }));
vi.mock("next/navigation", () => ({ usePathname: () => place.pathname }));
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    "data-testid": testId,
  }: {
    href: string;
    children: React.ReactNode;
    "data-testid"?: string;
  }) => (
    <a href={href} data-testid={testId}>
      {children}
    </a>
  ),
}));

const tabs = [
  { href: "/account", label: "Profile", exact: true },
  { href: "/account/security", label: "Security" },
];
const show = (pathname: string) => {
  place.pathname = pathname;
  renderIntl(
    <AccountCrumbs label="Breadcrumb" area="Account" backLabel="Back to Account" tabs={tabs} />,
  );
};

describe("the breadcrumb of the account", () => {
  beforeEach(() => {
    place.pathname = "/account";
  });

  it("does not offer to go back to the page the person is already on", () => {
    show("/account");
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("Profile")).toHaveAttribute("aria-current", "page");
  });

  it("goes back to the account from its other tabs", () => {
    show("/account/security");
    expect(screen.getByTestId("breadcrumb-back")).toHaveAttribute("href", "/account");
  });
});
