// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { FeatureFlag } from "../flag-words";
import { CacheList } from "./cache-list";
import { FlagList } from "./flag-list";
import { LogsTable } from "./logs-table";
import { parseTableState } from "@/lib/table";
import { LOGS_TABLE } from "../schemas";

const clear = vi.fn();
vi.mock("../actions", () => ({
  clearCacheAction: (name: string) => clear(name) as Promise<unknown>,
}));

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: replace, refresh: vi.fn() }),
  usePathname: () => "/platform/logs",
}));

const flag = (change: Partial<FeatureFlag>): FeatureFlag => ({
  name: "new_dashboard",
  label: null,
  description: "",
  reach: "some",
  roles: [],
  people: 0,
  percentage: null,
  plans: [],
  ...change,
});

describe("the feature flags screen", () => {
  it("describes each flag in words and offers no switch", () => {
    renderIntl(
      <FlagList
        flags={[
          flag({ roles: ["Administrator"], people: 2, percentage: 20 }),
          flag({ name: "weekly_reports", reach: "some", percentage: 0, plans: ["Pro", "Team"] }),
          flag({ name: "beta_import", reach: "off" }),
        ]}
      />,
    );
    const [dashboard, weekly, beta] = screen.getAllByRole("listitem");
    expect(dashboard).toHaveTextContent("New dashboard");
    expect(dashboard).toHaveTextContent(
      "On for the role Administrator, 2 people chosen by hand, or 20 % of people.",
    );
    expect(weekly).toHaveTextContent("Only in the plans Pro and Team.");
    expect(beta).toHaveTextContent("Off for everyone.");
    expect(screen.queryByRole("switch")).toBeNull();
  });

  it("says when there is no flag", () => {
    renderIntl(<FlagList flags={[]} />);
    expect(screen.getByText("No feature flags")).toBeInTheDocument();
  });
});

describe("the logs screen", () => {
  const row = {
    id: "1",
    at: "2026-12-20T15:00:00.000Z",
    level: "warning" as const,
    message: "Incorrect Password Login",
    person: { name: "Olga Rey", email: "olga@example.com" },
    details: [],
  };
  const table = (
    <LogsTable
      rows={[row, { ...row, id: "2", message: "The disk is full", person: null }]}
      total={2}
      state={parseTableState({}, LOGS_TABLE)}
      error={false}
    />
  );

  it("says what happened in words, and searches a person with a button", async () => {
    renderIntl(table);
    expect(screen.getAllByText("Tried to sign in with a wrong password").length).toBeGreaterThan(0);
    expect(screen.queryByText("Incorrect Password Login")).toBeNull();
    await userEvent.type(screen.getByRole("searchbox", { name: "Person" }), "olga");
    expect(replace).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Search this person" }));
    expect(replace).toHaveBeenLastCalledWith("/platform/logs?person=olga", { scroll: false });
  });

  it("offers to see only what happened to the person of a line", async () => {
    renderIntl(table);
    await userEvent.click(
      screen.getAllByRole("button", {
        name: "Actions for Tried to sign in with a wrong password",
      })[0] as HTMLElement,
    );
    await userEvent.click(await screen.findByRole("menuitem", { name: "See only this person" }));
    expect(replace).toHaveBeenLastCalledWith("/platform/logs?person=olga%40example.com");
  });

  it("says that a message nobody translated is written by the server, in English", async () => {
    renderIntl(table);
    await userEvent.click(
      screen.getAllByRole("button", { name: "Actions for The disk is full" })[0] as HTMLElement,
    );
    await userEvent.click(await screen.findByRole("menuitem", { name: "See details" }));
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "The server writes this text for the person who maintains the app, in English.",
    );
  });
});

describe("the cache screen", () => {
  const cache = {
    driver: "memory",
    parts: [
      { name: "permissions", hits: 3, misses: 1, hitRate: 0.75 },
      { name: "orders", hits: 0, misses: 0, hitRate: 0 },
    ],
  };

  it("names each part in words and asks before clearing, saying what will be slower", async () => {
    clear.mockResolvedValue({ ok: true });
    renderIntl(<CacheList cache={cache} canClear />);
    const [permissions, orders] = screen.getAllByRole("listitem");
    expect(permissions).toHaveTextContent("Roles and permissions");
    expect(permissions).toHaveTextContent("Ready 75 % of the time (4 reads");
    expect(orders).toHaveTextContent("Other: orders");
    expect(orders).toHaveTextContent("Not used since the server started.");
    await userEvent.click(
      within(permissions as HTMLElement).getByRole("button", {
        name: "Clear Roles and permissions",
      }),
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent(
      "For a moment, each page reads the permissions of the person again.",
    );
    await userEvent.click(within(dialog).getByRole("button", { name: "Clear" }));
    expect(clear).toHaveBeenCalledWith("permissions");
  });

  it("shows no Clear button without the permission", () => {
    renderIntl(<CacheList cache={cache} canClear={false} />);
    expect(screen.queryByRole("button", { name: /Clear/ })).toBeNull();
  });
});
