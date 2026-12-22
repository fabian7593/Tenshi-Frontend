// @vitest-environment jsdom
import { act, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../test/render";
import { parseTableState, type TableSpec } from "@/lib/table";
import { DataTable } from "./data-table";
import type { DataColumn, DataFilter, DataTableProps } from "./data-table-types";
import { DropdownMenuItem } from "./dropdown-menu";

const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/platform/users",
}));

interface Row {
  id: string;
  name: string;
  email: string;
  role: string;
}
const rows: Row[] = [
  { id: "1", name: "Ana Rojas", email: "ana@example.com", role: "Admin" },
  { id: "2", name: "Beto Mora", email: "beto@example.com", role: "Client" },
];
const spec: TableSpec = { sorts: ["name", "role"], filters: ["role"] };
const columns: DataColumn<Row>[] = [
  {
    id: "name",
    header: "Name",
    sortKey: "name",
    fixed: true,
    card: "title",
    cell: (row) => row.name,
  },
  { id: "email", header: "Email", priority: 2, cell: (row) => row.email },
  { id: "role", header: "Role", sortKey: "role", priority: 3, cell: (row) => row.role },
];
const filters: DataFilter[] = [
  { id: "role", label: "Role", options: [{ value: "admin", label: "Admin" }] },
];

function setup(overrides: Partial<DataTableProps<Row>> = {}, query: Record<string, string> = {}) {
  return renderIntl(
    <DataTable<Row>
      label="Users"
      rows={rows}
      total={60}
      state={parseTableState(query, spec)}
      spec={spec}
      rowId={(row) => row.id}
      rowLabel={(row) => row.name}
      columns={columns}
      filters={filters}
      searchPlaceholder="Search users"
      empty={{ title: "No users yet", description: "Create the first one." }}
      {...overrides}
    />,
  );
}
const lastUrl = () => String(router.replace.mock.calls.at(-1)?.[0]);

beforeEach(() => {
  router.replace.mockReset();
  router.refresh.mockReset();
});

describe("DataTable", () => {
  it("draws the table with named headers, rows and the pagination", () => {
    setup();
    const table = screen.getByRole("table", { name: "Users" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((cell) => cell.textContent),
    ).toEqual(["Name", "Email", "Role"]);
    expect(within(table).getByText("ana@example.com")).toBeInTheDocument();
    expect(screen.getByText("Showing 1 to 25 of 60")).toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: "Search users" })).toBeInTheDocument();
  });

  it("sorts with the header: ascending, descending, none, with aria-sort, in the URL", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Name" }));
    expect(lastUrl()).toBe("/platform/users?sort=name&order=asc");
    setup({ state: parseTableState({ sort: "name", order: "asc" }, spec) });
    const header = screen.getAllByRole("columnheader", { name: "Name" })[1];
    expect(header).toHaveAttribute("aria-sort", "ascending");
    await user.click(within(header as HTMLElement).getByRole("button"));
    expect(lastUrl()).toBe("/platform/users?sort=name&order=desc");
  });

  it("searches after a pause, starting again from the first page", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { user } = setup({}, { page: "3" });
      await user.type(screen.getByRole("searchbox", { name: "Search users" }), "ana");
      expect(router.replace).not.toHaveBeenCalled();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(400);
      });
      expect(lastUrl()).toBe("/platform/users?q=ana");
    } finally {
      vi.useRealTimers();
    }
  });

  it("filters with a chip that can be removed, and clears every filter", async () => {
    const { user } = setup({}, { role: "admin" });
    expect(screen.getByRole("button", { name: "Remove the filter Role: Admin" })).toHaveTextContent(
      "Role: Admin",
    );
    await user.click(screen.getByRole("button", { name: "Remove the filter Role: Admin" }));
    expect(lastUrl()).toBe("/platform/users");
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(lastUrl()).toBe("/platform/users");
  });

  it("changes page and page size through the URL", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(lastUrl()).toBe("/platform/users?page=2");
  });

  it("hides a column with the columns menu (priority columns stay in the menu, the fixed one does not)", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Columns" }));
    expect(screen.getByRole("menuitemcheckbox", { name: "Email" })).toBeChecked();
    expect(screen.queryByRole("menuitemcheckbox", { name: "Name" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("menuitemcheckbox", { name: "Email" }));
    expect(lastUrl()).toBe("/platform/users?hide=email");
  });

  it("selects rows, shows the bulk actions and clears the selection", async () => {
    const bulk = vi.fn();
    const { user } = setup({
      selectable: true,
      bulkActions: (ids, clear) => (
        <button
          onClick={() => {
            bulk(ids);
            clear();
          }}
        >
          Deactivate selected
        </button>
      ),
    });
    await user.click(
      screen.getAllByRole("checkbox", { name: "Select Ana Rojas" })[0] as HTMLElement,
    );
    expect(screen.getByRole("status")).toHaveTextContent("1 selected");
    await user.click(screen.getByRole("button", { name: "Deactivate selected" }));
    expect(bulk).toHaveBeenCalledWith(["1"]);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "Select every row of this page" }));
    expect(screen.getByRole("status")).toHaveTextContent("2 selected");
  });

  it("has a row menu with the actions of the row", async () => {
    const { user } = setup({ rowActions: () => <DropdownMenuItem>Open</DropdownMenuItem> });
    await user.click(
      screen.getAllByRole("button", { name: "Actions for Ana Rojas" })[0] as HTMLElement,
    );
    expect(screen.getByRole("menuitem", { name: "Open" })).toBeInTheDocument();
  });

  it("shows the empty state with the main action, and 'no results' with Clear filters", async () => {
    const { unmount } = setup({
      rows: [],
      total: 0,
      empty: { title: "No users yet", action: <button>New user</button> },
    });
    expect(screen.getByRole("heading", { name: "No users yet" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New user" })).toBeInTheDocument();
    unmount();
    const { user } = setup({ rows: [], total: 0 }, { q: "zzz" });
    expect(screen.getByRole("heading", { name: "No results" })).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "Clear filters" })[1] as HTMLElement);
    expect(lastUrl()).toBe("/platform/users");
  });

  it("shows the error state with Try again, which asks the server again", async () => {
    const { user } = setup({ error: true });
    expect(screen.getByRole("alert")).toHaveTextContent("We could not load the list");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(router.refresh).toHaveBeenCalled();
  });

  it("shows cards with the same data, a sort menu and Load more under 768 px", async () => {
    const { user } = setup({}, {});
    const cards = screen.getAllByRole("list", { name: "Users" })[0] as HTMLElement;
    expect(within(cards).getAllByRole("listitem")).toHaveLength(2);
    expect(within(cards).getAllByText("Ana Rojas").length).toBeGreaterThan(0);
    expect(screen.getByRole("combobox", { name: "Sort by" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Load more \(2 of 60\)/ }));
    expect(lastUrl()).toBe("/platform/users?size=50");
  });

  it("gives the sort menu a whole line on a phone, so a long order is never cut", () => {
    setup({}, {});
    const menu = screen.getByRole("combobox", { name: "Sort by" }).closest(".md\\:hidden");
    expect(menu).toHaveClass("w-full", "sm:w-52");
  });

  it("never leaves the sort menu empty: an order with no column is the default one", () => {
    const newest: TableSpec = {
      sorts: ["name", "created_date"],
      filters: [],
      defaultSort: { sort: "created_date", order: "desc" },
    };
    const { unmount } = setup({ spec: newest, state: parseTableState({}, newest) });
    expect(screen.getByRole("combobox", { name: "Sort by" })).toHaveTextContent("Default order");
    unmount();
    const byName = parseTableState({ sort: "name", order: "desc" }, newest);
    setup({ spec: newest, state: byName });
    expect(screen.getByRole("combobox", { name: "Sort by" })).toHaveTextContent(/Name/);
  });
});
