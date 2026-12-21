// @vitest-environment jsdom
import { act, fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { DashboardList, DashboardRow } from "../rules";

vi.mock("../actions/reports", () => ({ saveDashboardAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

import type { BoardAnswers } from "./board-grid";
import { BoardList } from "./board-list";
import { RunAgain } from "./run-again";

const row = (over: Partial<DashboardRow> = {}): DashboardRow => ({
  id: "team",
  origin: "app",
  title: "The team",
  description: "",
  charts: 3,
  canEdit: false,
  roles: null,
  sharedWithClients: false,
  ...over,
});
const list = (dashboards: DashboardRow[]): DashboardList => ({
  dashboards,
  canManage: false,
  canShare: false,
  roles: [],
  limits: { mine: 30, company: 50, widgets: 20 },
});

describe("the list of reports: how to run one and where its result is", () => {
  it("offers the ready ones with one button, before the person makes their own", () => {
    renderIntl(<BoardList list={list([row()])} canSchedule />);
    expect(screen.getByText("You have no reports of your own yet")).toBeVisible();
    expect(screen.getByText(/Run one of the ready ones below/)).toBeVisible();
    expect(screen.getByRole("button", { name: "New report" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Run now: The team" })).toHaveAttribute(
      "href",
      "/reports/team",
    );
    expect(screen.getByRole("link", { name: "Schedule: The team" })).toHaveAttribute(
      "href",
      "/schedules?new=dashboard:team",
    );
    const how = within(screen.getByTestId("report-how"));
    expect(how.getAllByRole("listitem")).toHaveLength(3);
    expect(how.getByRole("link", { name: "Scheduled" })).toHaveAttribute("href", "/schedules");
  });

  it("says nothing of the schedules to who may not use them, nor of ready ones that are not there", () => {
    renderIntl(<BoardList list={list([])} canSchedule={false} />);
    expect(screen.queryByText(/ready ones below/)).toBeNull();
    expect(screen.queryByRole("link", { name: "Scheduled" })).toBeNull();
    expect(screen.getByText(/The report always stays on this page/)).toBeVisible();
  });

  it("a report without charts asks for them, and there is nothing to run", () => {
    const empty = row({ id: "9", origin: "mine", title: "Mine", charts: 0, canEdit: true });
    renderIntl(<BoardList list={list([empty])} canSchedule />);
    expect(screen.getByRole("link", { name: "Add charts: Mine" })).toHaveAttribute(
      "href",
      "/reports/9",
    );
    expect(screen.queryByTestId("board-run")).toBeNull();
    expect(screen.queryByTestId("board-schedule")).toBeNull();
  });
});

describe("running an open report again", () => {
  it("says the time of the data on the screen, and asks for it again", async () => {
    const run = vi.fn();
    const answers: Promise<BoardAnswers> = Promise.resolve({
      ok: true,
      answers: [],
      at: "2026-12-21T15:41:07.000Z",
    });
    await act(async () => {
      renderIntl(<RunAgain answers={answers} running={false} onRun={run} />);
      await answers;
    });
    expect(await screen.findByText(/^Data of .*41:07/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Run now" }));
    expect(run).toHaveBeenCalledOnce();
  });
});
