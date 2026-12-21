// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { renderIntl } from "../../../../test/render";
import { PaidBy, PaidFor } from "./paid-by";

const OLGA = { name: "Olga Owner", email: "olga@example.com" };
const ACME = { id: "org-1", name: "Acme Inc." };

describe("who paid a payment", () => {
  it("names the company, and opens it", () => {
    renderIntl(<PaidFor payment={{ userId: "u-1", company: ACME, payer: OLGA }} />);
    expect(screen.getByRole("link", { name: "Acme Inc." })).toHaveAttribute(
      "href",
      "/platform/organizations/org-1",
    );
  });

  it("names the person with the email, or only the email when the account has no name", () => {
    const { unmount } = renderIntl(
      <PaidBy payment={{ userId: "u-1", company: null, payer: OLGA }} />,
    );
    expect(screen.getByRole("link", { name: "Olga Owner" })).toHaveAttribute(
      "href",
      "/platform/users/u-1",
    );
    expect(screen.getByText("olga@example.com")).toBeInTheDocument();
    unmount();
    renderIntl(
      <PaidBy payment={{ userId: "u-1", company: null, payer: { ...OLGA, name: " " } }} />,
    );
    expect(screen.getByRole("link", { name: "olga@example.com" })).toBeInTheDocument();
    expect(screen.getAllByText("olga@example.com")).toHaveLength(1);
  });

  it("says an account is gone (never its id), and nothing when there is nobody", () => {
    const { container, unmount } = renderIntl(
      <PaidBy payment={{ userId: "u-9", company: null, payer: null }} />,
    );
    expect(container).toHaveTextContent("Deleted account");
    expect(container).not.toHaveTextContent("u-9");
    expect(screen.queryByRole("link")).toBeNull();
    unmount();
    const none = { userId: null, company: null, payer: null };
    const empty = renderIntl(
      <>
        <PaidFor payment={none} />
        <PaidBy payment={none} />
      </>,
    );
    expect(empty.container).toHaveTextContent(/^$/);
  });
});
