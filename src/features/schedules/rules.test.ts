import { describe, expect, it } from "vitest";
import {
  blankDraft,
  daysShape,
  draftOf,
  isRunning,
  pageLink,
  readDraft,
  scheduleHref,
  targetOf,
  type RunView,
  type ScheduleDraft,
  type ScheduleView,
  titleFrom,
  whenOf,
  WRITE,
  zoneName,
} from "./rules";

/** 6b: what runs by itself. The backend checks everything again; these rules say what is missing before sending. */

const draft = (over: Partial<ScheduleDraft> = {}): ScheduleDraft => ({
  ...blankDraft("America/Costa_Rica", 50, "task:write-email"),
  ...over,
});
const run = (status: RunView["status"]): RunView => ({
  id: "1",
  status,
  reason: null,
  link: null,
  credits: 0,
  byHand: false,
  at: "2026-12-15T00:00:00.000Z",
});

describe("what is scheduled", () => {
  it("reads only a task or a dashboard", () => {
    expect(targetOf("task:write-email")).toEqual({ kind: "task", id: "write-email" });
    expect(targetOf("dashboard:7")).toEqual({ kind: "dashboard", id: "7" });
    for (const wrong of ["", "task:", "agent:7", "task:../x", "task:7/8", "dashboard:a b"])
      expect(targetOf(wrong)).toBeNull();
  });

  it("the button of a dashboard takes the period it is seen with", () => {
    expect(scheduleHref("task", "write-email")).toBe("/schedules?new=task:write-email");
    expect(scheduleHref("dashboard", "7", "?period=last_month")).toBe(
      "/schedules?new=dashboard:7&period=last_month",
    );
  });
});

describe("the form", () => {
  it("a new task runs every day at eight, with the most credits of the app", () => {
    expect(readDraft(draft({ values: { topic: "x" } }), 500)).toEqual({
      ok: true,
      body: {
        kind: "task",
        target_id: "write-email",
        options: { values: { topic: "x" } },
        frequency: "daily",
        days: [],
        time: "08:00",
        time_zone: "America/Costa_Rica",
        max_credits: 50,
        email: true,
      },
    });
  });

  it("sends the days in order, only the ones of what was chosen", () => {
    const weekly = readDraft(draft({ frequency: "weekly", weekDays: [5, 1], monthDay: 31 }), 500);
    expect(weekly).toMatchObject({ ok: true, body: { days: [1, 5] } });
    const monthly = readDraft(draft({ frequency: "monthly", weekDays: [5, 1], monthDay: 31 }), 500);
    expect(monthly).toMatchObject({ ok: true, body: { days: [31] } });
  });

  it("a dashboard keeps its period and its file, and never a cap of credits", () => {
    const read = readDraft(
      draft({
        target: "dashboard:7",
        period: { period: "custom", from: "2026-12-01", to: null },
        file: "xlsx",
      }),
      500,
    );
    expect(read).toMatchObject({
      ok: true,
      body: {
        options: { period: "custom", from: "2026-12-01", file: "xlsx" },
        max_credits: null,
      },
    });
    expect(readDraft(draft({ target: "dashboard:7" }), 500)).toMatchObject({
      ok: true,
      body: { options: {} },
    });
  });

  it("says everything that is missing at once", () => {
    expect(
      readDraft(draft({ target: "", frequency: "weekly", weekDays: [], time: "" }), 500),
    ).toEqual({ ok: false, problems: ["target", "days", "time"] });
    for (const credits of [0, 1.5, 501])
      expect(readDraft(draft({ credits }), 500)).toEqual({ ok: false, problems: ["credits"] });
    expect(readDraft(draft({ credits: null }), 500)).toMatchObject({
      ok: true,
      body: { max_credits: null },
    });
    for (const [from, to] of [
      [null, null],
      ["2026-12-09", "2026-12-01"],
    ] as const)
      expect(
        readDraft(draft({ target: "dashboard:7", period: { period: "custom", from, to } }), 500),
      ).toEqual({ ok: false, problems: ["period"] });
  });

  it("opens one that exists as it was, and sends the same back", () => {
    const schedule: ScheduleView = {
      id: "3",
      kind: "task",
      targetId: "write-email",
      title: "Write an email",
      options: {
        values: { recipient: "Ana" },
        tier: "fast",
        period: null,
        from: null,
        to: null,
        file: null,
      },
      frequency: "weekly",
      days: [1, 5],
      time: "18:00",
      timeZone: "Europe/Madrid",
      maxCredits: 40,
      email: false,
      active: true,
      offReason: null,
      nextRunAt: null,
      last: null,
    };
    expect(readDraft(draftOf(schedule, null), 500)).toEqual({
      ok: true,
      body: {
        kind: "task",
        target_id: "write-email",
        options: { values: { recipient: "Ana" }, tier: "fast" },
        frequency: "weekly",
        days: [1, 5],
        time: "18:00",
        time_zone: "Europe/Madrid",
        max_credits: 40,
        email: false,
      },
    });
  });
});

describe("what is written in the window", () => {
  it("is sent as a task, and needs a text", () => {
    expect(readDraft(draft({ target: WRITE }), 500)).toEqual({ ok: false, problems: ["written"] });
    expect(
      readDraft(draft({ target: WRITE, written: "Sum up the week", values: { old: "x" } }), 500),
    ).toMatchObject({ ok: true, body: { kind: "task", options: { values: {} } } });
  });

  it("takes its title from its first line, cut at a word", () => {
    expect(titleFrom("  Sum up   the week \nand tell me who is missing")).toBe("Sum up the week");
    const long = titleFrom(
      "Tell me who joined the team this week, what is pending and which customers wait for an answer",
    );
    expect(long).toBe("Tell me who joined the team this week, what is pending and…");
    expect(Array.from(titleFrom("😀".repeat(80)))).toHaveLength(60);
  });

  it("says when it would run, or nothing while something is missing", () => {
    expect(whenOf(draft({ frequency: "weekly", weekDays: [5, 1], time: "18:00" }))).toMatchObject({
      days: [1, 5],
      time: "18:00",
    });
    expect(whenOf(draft({ frequency: "weekly", weekDays: [] }))).toBeNull();
    expect(whenOf(draft({ time: "" }))).toBeNull();
  });
});

describe("what is shown", () => {
  it("says the days in the shortest way", () => {
    expect(daysShape({ frequency: "daily", days: [] })).toBe("daily");
    expect(daysShape({ frequency: "weekly", days: [1, 2, 3, 4, 5, 6, 7] })).toBe("daily");
    expect(daysShape({ frequency: "weekly", days: [5, 4, 3, 2, 1] })).toBe("workdays");
    expect(daysShape({ frequency: "weekly", days: [1, 5] })).toBe("weekly");
    expect(daysShape({ frequency: "monthly", days: [28] })).toBe("monthly");
    expect(daysShape({ frequency: "monthly", days: [29] })).toBe("monthEnd");
  });

  it("follows one only while it is in line or running", () => {
    expect(isRunning(null)).toBe(false);
    expect(isRunning(run("queued"))).toBe(true);
    expect(isRunning(run("running"))).toBe(true);
    for (const status of ["done", "waiting", "failed", "skipped"] as const)
      expect(isRunning(run(status))).toBe(false);
  });

  it("a link of the backend is only a page of this web", () => {
    expect(pageLink("/ai/chat/7")).toBe("/ai/chat/7");
    expect(pageLink("/reports/7?period=last_month")).toBe("/reports/7?period=last_month");
    for (const wrong of [
      null,
      undefined,
      "",
      "//evil.example.com",
      "https://evil.example.com",
      "/a\\b",
    ])
      expect(pageLink(wrong)).toBeNull();
  });
});

describe("the name of a time zone", () => {
  it("is its city and its hour against GMT, never its identifier", () => {
    expect(zoneName("America/Costa_Rica")).toBe("Costa Rica (GMT-6)");
    expect(zoneName("Asia/Kolkata")).toBe("Kolkata (GMT+5:30)");
    expect(zoneName("America/Argentina/Buenos_Aires")).toBe("Buenos Aires (GMT-3)");
    expect(zoneName("UTC")).toBe("UTC");
  });
});
