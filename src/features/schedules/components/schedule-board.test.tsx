// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { KnowledgeRule } from "../../ai/knowledge-rules";
import type { RunView, SchedulesView, ScheduleView } from "../rules";

/** 6b: the list of what runs by itself (P23), its window and its history. */

const { save, writeNew, turn, run, remove, runs, refresh, replace } = vi.hoisted(() => ({
  save: vi.fn(),
  writeNew: vi.fn(),
  turn: vi.fn(),
  run: vi.fn(),
  remove: vi.fn(),
  runs: vi.fn(),
  refresh: vi.fn(),
  replace: vi.fn(),
}));
vi.mock("../actions/schedules", () => ({
  saveScheduleAction: save,
  scheduleWrittenAction: writeNew,
  turnScheduleAction: turn,
  runScheduleAction: run,
  deleteScheduleAction: remove,
  scheduleRunsAction: runs,
}));
const router = { refresh, replace, push: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { ScheduleBoard } from "./schedule-board";
import type { Target } from "./schedule-dialog";
import type { Writer } from "./what-fields";

const aRun = (over: Partial<RunView> = {}): RunView => ({
  id: "9",
  status: "done",
  reason: null,
  link: "/ai/chat/4",
  credits: 3,
  byHand: false,
  at: "2026-12-14T14:00:00.000Z",
  ...over,
});
const schedule = (over: Partial<ScheduleView> = {}): ScheduleView => ({
  id: "1",
  kind: "task",
  targetId: "write-email",
  title: "Write an email",
  options: {
    values: { recipient: "Ana" },
    tier: null,
    period: null,
    from: null,
    to: null,
    file: null,
  },
  frequency: "weekly",
  days: [1, 5],
  time: "18:00",
  timeZone: "America/Costa_Rica",
  maxCredits: 40,
  email: true,
  active: true,
  offReason: null,
  nextRunAt: "2026-12-19T00:00:00.000Z",
  last: null,
  ...over,
});
const view = (schedules: ScheduleView[], mine = 20): SchedulesView => ({
  schedules,
  kinds: [
    { kind: "task", spends: true, files: [] },
    { kind: "dashboard", spends: false, files: ["xlsx", "pdf"] },
  ],
  limits: { mine, defaultCredits: 50, maxCredits: 500 },
});
const TARGETS: Target[] = [
  {
    kind: "task",
    id: "write-email",
    title: "Write an email",
    fields: [
      {
        name: "recipient",
        label: "Who is it for?",
        placeholder: null,
        kind: "text",
        max: 100,
        choices: null,
      },
    ],
    mine: null,
  },
  { kind: "dashboard", id: "team", title: "The team", fields: [], mine: null },
];
const rule = (value: boolean, over: Partial<KnowledgeRule> = {}): KnowledgeRule => ({
  mode: "choice",
  default: value,
  available: true,
  unavailableReason: null,
  locked: false,
  value,
  ...over,
});
const WRITER: Writer = {
  knowledge: {
    rules: {
      sources: rule(true),
      general: rule(true),
      web: rule(false),
      app: rule(true, { mode: "on", locked: true }),
    },
    appLevel: "approve",
    appTiers: { standard: true },
    scope: "company",
    custom: true,
    canEdit: false,
    webCredits: 2,
    webSource: "web",
    updatedAt: null,
    files: null,
  },
  maxText: 4000,
};
const board = (
  schedules: ScheduleView[],
  over: Partial<Parameters<typeof ScheduleBoard>[0]> = {},
) =>
  renderIntl(
    <ScheduleBoard
      view={view(schedules)}
      targets={TARGETS}
      credits
      writer={null}
      asked={null}
      {...over}
    />,
  );

afterEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe("what is scheduled", () => {
  it("says when a past time ran on the clock of the person, not on the one of the city it was written for", () => {
    board([schedule({ timeZone: "Pacific/Kiritimati", last: aRun() })]);
    const mine = new Intl.DateTimeFormat("en", { timeStyle: "short" }).format(new Date(aRun().at));
    const theirs = new Intl.DateTimeFormat("en", {
      timeStyle: "short",
      timeZone: "Pacific/Kiritimati",
    }).format(new Date(aRun().at));
    const last = screen.getByTestId("schedule-last");
    expect(last.textContent?.replace(/\s/g, " ")).toContain(mine.replace(/\s/g, " "));
    expect(last.textContent?.replace(/\s/g, " ")).not.toContain(theirs.replace(/\s/g, " "));
  });

  it("says what, when on its own clock, its values, its cap and how the last one went", () => {
    board([schedule({ last: aRun() })]);
    const card = screen.getByTestId("schedule-1");
    expect(within(card).getByTestId("schedule-when")).toHaveTextContent(
      /Every Monday and Friday · 6:00\sPM/,
    );
    expect(within(card).getByTestId("schedule-next")).toHaveTextContent(
      /Next: Dec 18, 2026, 6:00\sPM · Costa Rica \(GMT-6\) time/,
    );
    expect(card).toHaveTextContent("Ana");
    expect(card).toHaveTextContent("At most 40 credits each time");
    expect(within(card).getByTestId("schedule-run-status")).toHaveTextContent("Done");
    expect(screen.getByRole("link", { name: "Open the conversation" })).toHaveAttribute(
      "href",
      "/ai/chat/4",
    );
    expect(screen.getByText("1 of 20")).toBeInTheDocument();
  });

  it("says why one did not run, and why the app turned it off", () => {
    board([
      schedule({
        active: false,
        offReason: "failures",
        nextRunAt: null,
        last: aRun({ status: "failed", reason: "cap", link: null, credits: 0 }),
      }),
    ]);
    const card = screen.getByTestId("schedule-1");
    expect(within(card).getByTestId("schedule-next")).toHaveTextContent("Turned off");
    expect(card).toHaveTextContent("It needed more credits than the most you allow each time.");
    expect(card).toHaveTextContent("It failed several times in a row");
  });

  it("one that waits for an approval takes the person to it", () => {
    board([schedule({ last: aRun({ status: "waiting" }) })]);
    expect(screen.getByText("Waiting for you")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Review and approve" })).toHaveAttribute(
      "href",
      "/ai/chat/4",
    );
  });

  it("without credits in the app nobody reads about credits", () => {
    board([schedule({ last: aRun() })], { credits: false });
    expect(screen.queryByText(/credit/i)).toBeNull();
  });

  it("the switch turns it off, and the limit hides the button of a new one", async () => {
    turn.mockResolvedValue({ ok: true, value: null });
    board([schedule()], { view: view([schedule()], 1) });
    expect(screen.queryByTestId("schedule-new")).toBeNull();
    fireEvent.click(screen.getByRole("switch", { name: "“Write an email” runs by itself" }));
    await waitFor(() => {
      expect(turn).toHaveBeenCalledWith("1", false);
    });
    await waitFor(() => {
      expect(refresh).toHaveBeenCalled();
    });
  });

  it("running one now says at once that it waits its turn", async () => {
    let answer: (value: unknown) => void = () => undefined;
    run.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    board([schedule()]);
    expect(screen.getByText("It has not run yet.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Run now: Write an email" }));
    expect(await screen.findByTestId("schedule-run-status")).toHaveTextContent("In line");
    expect(run).toHaveBeenCalledExactlyOnceWith("1");
    answer({ ok: true, value: null });
    await waitFor(() => {
      expect(refresh).toHaveBeenCalled();
    });
  });

  it("asks again about one that is running, and reads the page when it ends", async () => {
    vi.useFakeTimers();
    runs.mockResolvedValueOnce({ ok: true, value: [aRun({ status: "running" })] });
    runs.mockResolvedValueOnce({ ok: true, value: [aRun()] });
    board([schedule({ last: aRun({ status: "queued", link: null }) })]);
    await act(() => vi.advanceTimersByTimeAsync(4_000));
    expect(runs).toHaveBeenCalledWith("1");
    expect(refresh).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(4_000));
    expect(refresh).toHaveBeenCalledTimes(1);
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(runs).toHaveBeenCalledTimes(2);
  });
});

describe("the window", () => {
  it("opens with what was asked, says what is missing, and saves it", async () => {
    save.mockResolvedValue({ ok: true, value: null });
    board([], { asked: { target: "task:write-email", period: null } });
    const form = within(screen.getByTestId("schedule-dialog"));
    fireEvent.click(form.getByTestId("schedule-save"));
    expect(form.getByText("Fill this in.")).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
    fireEvent.change(form.getByTestId("task-field-recipient"), { target: { value: "Ana" } });
    fireEvent.change(form.getByTestId("schedule-time"), { target: { value: "18:30" } });
    fireEvent.click(form.getByTestId("schedule-save"));
    await waitFor(() => {
      expect(save).toHaveBeenCalledWith(
        null,
        expect.objectContaining({
          kind: "task",
          target_id: "write-email",
          options: { values: { recipient: "Ana" } },
          time: "18:30",
          time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          max_credits: 50,
        }),
      );
    });
    // The address is clean again: reloading the page does not open the window
    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/schedules", { scroll: false });
    });
  });

  it("a dashboard has dates and a file, without blanks nor credits", () => {
    board([], {
      asked: {
        target: "dashboard:team",
        period: { period: "last_month", from: null, to: null },
      },
    });
    const form = within(screen.getByTestId("schedule-dialog"));
    expect(form.getByRole("combobox", { name: "Dates" })).toHaveTextContent("Last month");
    expect(form.getByRole("combobox", { name: "File in the email" })).toHaveTextContent(
      "Only the link",
    );
    expect(form.queryByText("At most, credits each time")).toBeNull();
    // Without the email there is no file to choose
    fireEvent.click(form.getByRole("switch", { name: "Tell me by email too" }));
    expect(form.queryByRole("combobox", { name: "File in the email" })).toBeNull();
  });

  it("one whose task is not there any more asks to choose again", () => {
    board([], { asked: { target: "task:gone", period: null } });
    fireEvent.click(screen.getByTestId("schedule-save"));
    expect(screen.getByText("Choose what to schedule.")).toBeInTheDocument();
  });

  it("keeps what was written when the backend says no, with the limit in words", async () => {
    save.mockResolvedValue({
      view: { kind: "refused", reason: "too_many_schedules", facts: { max: 20 } },
    });
    board([], { asked: { target: "dashboard:team", period: null } });
    fireEvent.click(screen.getByTestId("schedule-save"));
    expect(
      await screen.findByText(
        "You already have 20 scheduled, the most there can be. Delete one to add another.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByTestId("schedule-dialog")).toBeInTheDocument();
  });
});

describe("writing what you want, without a task made before", () => {
  it("says the three steps, and offers to begin with what asks nothing", () => {
    board([], { writer: WRITER });
    const how = within(screen.getByTestId("schedule-how"));
    expect(how.getAllByRole("listitem")).toHaveLength(3);
    expect(how.getByText(/even if nobody has the app open/)).toBeInTheDocument();
    // The one with a blank is not the easiest to try
    expect(how.queryByRole("button", { name: "Write an email" })).toBeNull();
    fireEvent.click(how.getByRole("button", { name: "The team" }));
    expect(screen.getByRole("combobox", { name: "What" })).toHaveTextContent("The team");
  });

  it("is written, says when it will run, and may run once now", async () => {
    writeNew.mockResolvedValue({ ok: true, value: "8" });
    run.mockResolvedValue({ ok: true, value: null });
    board([], { writer: WRITER });
    fireEvent.click(screen.getByTestId("schedule-new"));
    const form = within(screen.getByTestId("schedule-dialog"));
    fireEvent.click(form.getByTestId("schedule-save"));
    expect(form.getByText("Write what it should do.")).toBeInTheDocument();
    const text = form.getByTestId("schedule-written");
    fireEvent.change(text, { target: { value: "Greet [customer]" } });
    fireEvent.click(form.getByTestId("schedule-save"));
    expect(form.getByText(/^Write it without \[brackets\]/)).toBeInTheDocument();
    expect(writeNew).not.toHaveBeenCalled();
    fireEvent.change(text, { target: { value: "Who joined this week?" } });
    expect(form.getByTestId("schedule-summary")).toHaveTextContent(
      /Every day · 8:00\sAM · .* time\. It runs by itself, even with the app closed\./,
    );
    // The company decides the app: nobody changes it here, and it is not sent
    expect(form.getByRole("switch", { name: "The app" })).toBeDisabled();
    fireEvent.click(form.getByRole("switch", { name: "Web" }));
    fireEvent.click(form.getByTestId("schedule-save-run"));
    await waitFor(() => {
      expect(writeNew).toHaveBeenCalledWith(
        expect.objectContaining({ kind: "task", options: { values: {} }, time: "08:00" }),
        { text: "Who joined this week?", uses: { sources: true, general: true, web: true } },
      );
    });
    await waitFor(() => {
      expect(run).toHaveBeenCalledExactlyOnceWith("8");
    });
    expect(save).not.toHaveBeenCalled();
  });

  it("or chosen from what the person has, with what it asks to recognize it", () => {
    board([], {
      writer: WRITER,
      targets: [
        ...TARGETS,
        {
          kind: "task",
          id: "12",
          title: "The week",
          fields: [],
          mine: "Sum up the week of my team",
        },
      ],
    });
    fireEvent.click(screen.getByTestId("schedule-new"));
    const form = within(screen.getByTestId("schedule-dialog"));
    fireEvent.click(form.getByRole("radio", { name: "A task or a report I already have" }));
    expect(form.queryByTestId("schedule-written")).toBeNull();
    fireEvent.click(form.getByRole("combobox", { name: "What" }));
    fireEvent.click(screen.getByRole("option", { name: "Task: The week" }));
    expect(form.getByTestId("schedule-asks")).toHaveTextContent("Sum up the week of my team");
  });

  it("the clock and the credits wait under More options, which opens when the credits are wrong", () => {
    board([], { asked: { target: "task:write-email", period: null } });
    const more = screen.getByTestId("schedule-more");
    expect(more).not.toHaveAttribute("open");
    const form = within(screen.getByTestId("schedule-dialog"));
    fireEvent.change(form.getByTestId("task-field-recipient"), { target: { value: "Ana" } });
    const credits = form.getByLabelText(/^At most, credits each time/);
    fireEvent.change(credits, { target: { value: "2.5" } });
    fireEvent.blur(credits);
    fireEvent.click(form.getByTestId("schedule-save"));
    expect(save).not.toHaveBeenCalled();
    expect(more).toHaveAttribute("open");
    expect(form.getByText("Write a whole number from 1 to 500.")).toBeInTheDocument();
  });

  it("says what an empty box of credits does: the cap of the app, or none when the app has none", () => {
    const asked = { target: "task:write-email", period: null };
    const { unmount } = board([], { asked });
    const box = () =>
      within(screen.getByTestId("schedule-dialog")).getByLabelText(/^At most, credits each time/);
    expect(box()).toHaveAttribute("placeholder", "50");
    expect(screen.getByText(/Up to 500\. Empty: 50 credits\.$/)).toBeInTheDocument();
    unmount();
    const none = view([]);
    board([], { asked, view: { ...none, limits: { ...none.limits, defaultCredits: 0 } } });
    expect(box()).not.toHaveAttribute("placeholder");
    expect(screen.getByText(/Up to 500\. Empty: no cap\.$/)).toBeInTheDocument();
  });
});
