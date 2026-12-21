// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { parseTableState } from "@/lib/table";
import { COMPANIES_TABLE, CONSOLE_MEMBERS_TABLE } from "../console-rules";
import type { CompanyRow } from "../dal/console";
import type { ConsoleMemberRow } from "../dal/console-members";
import { CompaniesTable } from "./companies-table";
import { ConsoleMembersTable } from "./console-members-table";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }),
  usePathname: () => "/platform/organizations",
}));

const company = (patch: Partial<CompanyRow>): CompanyRow => ({
  id: "org-1",
  name: "Acme Inc.",
  status: "active",
  closingAt: null,
  suspendedAt: null,
  suspendedReason: null,
  createdDate: "2026-01-10T00:00:00Z",
  members: 3,
  planName: "Pro",
  coveredBy: null,
  subscriptionStatus: "active",
  owner: { name: "Olga Owner", email: "olga@example.com" },
  ownersCount: 1,
  kind: "standard",
  agencyName: null,
  paused: false,
  ...patch,
});

describe("the companies of the platform", () => {
  const rows = [
    company({ id: "1", name: "Acme Inc.", kind: "agency", ownersCount: 2 }),
    company({
      id: "2",
      name: "Casa Cafe",
      kind: "client",
      agencyName: "Acme Inc.",
      coveredBy: "Acme Inc.",
      paused: true,
      owner: null,
      ownersCount: 0,
    }),
    company({ id: "3", name: "Globex", owner: { name: " ", email: "gil@example.com" } }),
  ];

  it("shows the owner with +N, the kind and a paused client space", () => {
    renderIntl(
      <CompaniesTable rows={rows} total={3} state={parseTableState({}, COMPANIES_TABLE)} />,
    );
    const table = screen.getByRole("table");
    const [, acme, casa, globex] = within(table).getAllByRole("row");
    expect(acme).toHaveTextContent("Olga Owner");
    expect(acme).toHaveTextContent("olga@example.com");
    expect(within(acme as HTMLElement).getByText("+1")).toHaveAttribute("title", "1 more owner");
    expect(within(acme as HTMLElement).getByTestId("kind-badge")).toHaveTextContent("Agency");
    expect(within(casa as HTMLElement).getByTestId("kind-badge")).toHaveTextContent(
      "Client of Acme Inc.",
    );
    // The column has room: the name of the agency wraps instead of ending in "…"
    expect(within(casa as HTMLElement).getByTestId("kind-badge")).toHaveClass("whitespace-normal");
    expect(
      within(casa as HTMLElement)
        .getByTestId("kind-badge")
        .querySelector(".truncate"),
    ).toBeNull();
    expect(within(casa as HTMLElement).getByTestId("company-paused")).toHaveTextContent("Paused");
    expect(casa).toHaveTextContent("No owner");
    // The plan of a client space its agency pays for is the one of the agency
    expect(casa).toHaveTextContent("ProCovered by Acme Inc.");
    expect(acme).not.toHaveTextContent("Covered by");
    // An owner without a name shows the email once, and a standard company says so in words
    expect(within(globex as HTMLElement).getAllByText("gil@example.com")).toHaveLength(1);
    expect(globex).toHaveTextContent("Standard");
    expect(screen.getAllByRole("searchbox")[0]).toHaveAttribute(
      "placeholder",
      "Search by company name or owner email",
    );
  });

  it("speaks Spanish", () => {
    renderIntl(
      <CompaniesTable rows={rows} total={3} state={parseTableState({}, COMPANIES_TABLE)} />,
      { locale: "es" },
    );
    const table = screen.getByRole("table");
    expect(within(table).getByRole("columnheader", { name: "Dueño" })).toBeInTheDocument();
    expect(within(table).getByText("En pausa")).toBeInTheDocument();
    expect(within(table).getByText("Agencia")).toBeInTheDocument();
  });
});

describe("the members of one company in the console", () => {
  const member = (patch: Partial<ConsoleMemberRow>): ConsoleMemberRow => ({
    id: "1",
    firstName: "Olga",
    lastName: "Owner",
    email: "olga@example.com",
    roleCode: "owner",
    roleName: "Owner",
    status: "active",
    pausedByPlan: false,
    joinedAt: "2026-01-10T00:00:00Z",
    ...patch,
  });

  it("lists them read only, with the reason of a pause and a deleted account", () => {
    renderIntl(
      <ConsoleMembersTable
        rows={[
          member({}),
          member({
            id: "2",
            firstName: "Mia",
            lastName: "Member",
            email: "mia@example.com",
            roleCode: "member",
            roleName: null,
            status: "suspended",
            pausedByPlan: true,
          }),
          member({
            id: "3",
            firstName: null,
            lastName: null,
            email: null,
            status: "suspended",
          }),
        ]}
        total={3}
        state={parseTableState({}, CONSOLE_MEMBERS_TABLE)}
      />,
    );
    const table = screen.getByRole("table", { name: "Members" });
    const [, olga, mia, gone] = within(table).getAllByRole("row");
    expect(olga).toHaveTextContent("Olga Owner");
    expect(olga).toHaveTextContent("Active");
    expect(within(mia as HTMLElement).getByTestId("console-member-paused")).toHaveTextContent(
      "Paused by the plan",
    );
    // Without the name of its role the code is shown
    expect(mia).toHaveTextContent("member");
    expect(gone).toHaveTextContent("Deleted account");
    expect(gone).toHaveTextContent("Suspended");
    expect(within(table).queryByRole("button", { name: /Actions/ })).toBeNull();
  });
});
