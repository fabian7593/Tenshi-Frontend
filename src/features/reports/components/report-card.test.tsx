// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { catalog, query, result } from "../../../../test/reports";
import type { ReportFilter } from "../rules";
import { useReportTexts } from "../use-report-texts";
import { QueryForm } from "./query-form";
import { ReportCard } from "./report-card";
import { ReportFigure } from "./report-figure";

const actions = vi.hoisted(() => ({
  runQueryAction: vi.fn(),
  editableDashboardsAction: vi.fn(),
  addChartAction: vi.fn(),
}));
vi.mock("../actions/reports", () => actions);
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("a chart of the chat (P24)", () => {
  it("asks its query now, draws it and saves it in a dashboard", async () => {
    actions.runQueryAction.mockResolvedValue({
      ok: true,
      value: result({ query: query({ title: "People by role", groups: ["role"] }) }),
    });
    actions.editableDashboardsAction.mockResolvedValue({
      ok: true,
      value: { dashboards: [], widgets: 20 },
    });
    actions.addChartAction.mockResolvedValue({ ok: true, value: "7" });
    const { user } = renderIntl(<ReportCard query={query({ groups: ["role"] })} />);
    expect(await screen.findByRole("heading", { name: "People by role" })).toBeVisible();
    expect(actions.runQueryAction).toHaveBeenCalledTimes(1);

    await user.click(screen.getByTestId("report-card-save"));
    const dialog = within(await screen.findByRole("dialog"));
    const name = await dialog.findByTestId("save-chart-name");
    expect(dialog.getByTestId("save-chart-save")).toBeDisabled();
    await user.type(name, "The month");
    await user.click(dialog.getByTestId("save-chart-save"));
    expect(await dialog.findByRole("link", { name: "Open the report" })).toHaveAttribute(
      "href",
      "/reports/7",
    );
    expect(actions.addChartAction).toHaveBeenCalledWith(
      null,
      "The month",
      expect.objectContaining({ title: "People by role", size: "medium" }),
    );
  });

  it("without the permission it says so, and it can be asked again", async () => {
    actions.runQueryAction.mockResolvedValue({ view: { kind: "forbidden" } });
    const { user } = renderIntl(<ReportCard query={query()} />);
    const again = await screen.findByRole("button", { name: "Try again" });
    expect(screen.queryByTestId("report-card-save")).toBeNull();
    await user.click(again);
    await waitFor(() => {
      expect(actions.runQueryAction).toHaveBeenCalledTimes(2);
    });
  });
});

describe("the drawing of an answer", () => {
  it("bars: each one with its name and value, in proportion, and the same numbers in a table", () => {
    renderIntl(<ReportFigure result={result()} title="People by role" />);
    const bars = screen.getAllByTestId("figure-bar");
    expect(bars.map((bar) => bar.getAttribute("aria-label"))).toEqual(["Member: 4", "Owner: 1"]);
    const table = screen.getByRole("table", { hidden: true });
    expect(within(table).getAllByRole("row", { hidden: true })).toHaveLength(3);
  });

  it("bars: the arrows go from one to the next, and only one is in the order of Tab", async () => {
    const { user } = renderIntl(<ReportFigure result={result()} title="People by role" />);
    const [first, second] = screen.getAllByTestId("figure-bar");
    await user.tab();
    expect(first).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(second).toHaveFocus();
    expect(first).toHaveAttribute("tabindex", "-1");
  });

  it("a number shows the one of the period before, and nothing when there was none", () => {
    const number = result({
      chart: "number",
      columns: [result().columns[1]!],
      rows: [[12]],
      previous: [[10]],
    });
    const { unmount } = renderIntl(<ReportFigure result={number} title="People" />);
    expect(screen.getByTestId("figure-number")).toHaveTextContent("12");
    expect(screen.getByTestId("figure-number")).toHaveTextContent(/10/);
    unmount();
    renderIntl(<ReportFigure result={{ ...number, previous: [[null]] }} title="People" />);
    expect(screen.getByTestId("figure-number")).not.toHaveTextContent("—");
  });

  it("along the time: one date alone is a column, not a dot in the air; two are a line", () => {
    const byMonth = (months: string[]) =>
      result({
        chart: "line",
        columns: [
          { ...result().columns[0]!, key: "joined:month", type: "date", grain: "month" },
          result().columns[1]!,
        ],
        rows: months.map((month) => [month, 4]),
      });
    const { container, unmount } = renderIntl(
      <ReportFigure result={byMonth(["2026-12"])} title="By month" />,
    );
    expect(container.querySelector("circle")).toBeNull();
    expect(container.querySelector('path[fill="var(--accent)"]')).not.toBeNull();
    unmount();
    const two = renderIntl(
      <ReportFigure result={byMonth(["2026-11", "2026-12"])} title="By month" />,
    );
    expect(two.container.querySelector('path[fill="var(--accent)"]')).toBeNull();
  });

  it("without rows it says that there is nothing, not an empty drawing", () => {
    renderIntl(<ReportFigure result={result({ rows: [] })} title="People by role" />);
    expect(screen.queryByTestId("figure-bars")).toBeNull();
  });
});

describe("the query of an answer in one line", () => {
  function Line({ filters }: { filters: ReportFilter[] }) {
    return (
      <p>
        {useReportTexts().queryLine(query({ groups: ["role"], filters }), catalog.datasets[0]!)}
      </p>
    );
  }

  it("writes its conditions in words, never a code; when they are many it counts them", () => {
    const role: ReportFilter = { field: "role", op: "is", value: ["owner", "member"] };
    const day: ReportFilter = { field: "joined", op: "gte", value: "2026-12-01" };
    renderIntl(<Line filters={[role, day]} />);
    expect(screen.getByText(/Role is Owner, Member · Joined is from Dec 1, 2026/)).toBeVisible();
    renderIntl(<Line filters={[role, day, day]} />);
    expect(screen.getByText(/3 filters|3 conditions/)).toBeVisible();
  });
});

describe("a chart by hand (P23)", () => {
  it("offers the names of the app, never the ones of the tables, and marks nothing as code", () => {
    renderIntl(
      <QueryForm
        catalog={catalog}
        dataset={catalog.datasets[0]!}
        query={query()}
        onChange={vi.fn()}
      />,
    );
    const form = screen.getByTestId("query-form");
    expect(form).toHaveTextContent("Team");
    expect(form).not.toHaveTextContent("members");
  });
});
