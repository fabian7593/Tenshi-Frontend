// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { FeatureFlag } from "../flag-words";
import { CacheList } from "./cache-list";
import { FlagList } from "./flag-list";

const clear = vi.fn();
vi.mock("../actions", () => ({
  clearCacheAction: (name: string) => clear(name) as Promise<unknown>,
}));

const flag = (change: Partial<FeatureFlag>): FeatureFlag => ({
  name: "new_dashboard",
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
          flag({ name: "weekly_reports", reach: "plans_only", plans: ["Pro", "Team"] }),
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
