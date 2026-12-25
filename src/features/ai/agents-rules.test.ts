import { describe, expect, it } from "vitest";
import {
  capShare,
  lastStep,
  liveCredits,
  nextCap,
  pendingCallOf,
  questionOf,
  readAgentForm,
  readRunCap,
  runCapOf,
  runFromEvent,
  stepFromEvent,
  titleOf,
  waitingFirst,
  withStep,
  type AgentFieldView,
  type RunStepView,
  type RunView,
} from "./agents-rules";

const field = (over: Partial<AgentFieldView>): AgentFieldView => ({
  name: "task",
  kind: "long_text",
  required: true,
  label: "Task",
  placeholder: null,
  max: 20,
  min: null,
  choices: null,
  ...over,
});

const run = (over: Partial<RunView> = {}): RunView => ({
  id: "r-1",
  name: "app-task",
  conversationId: null,
  status: "running",
  pause: null,
  isPartial: false,
  closeReason: null,
  cancelRequested: false,
  output: null,
  outputPreview: null,
  error: null,
  stepsCount: 0,
  maxCredits: 50,
  credits: 0,
  knowledge: null,
  createdDate: "2026-12-14T10:00:00.000Z",
  finishedDate: null,
  steps: [],
  ...over,
});

const step = (index: number, credits = 1): RunStepView => ({
  index,
  agent: "worker",
  kind: "agent",
  status: "ok",
  summary: null,
  credits,
  tools: [],
});

describe("the form of an agent", () => {
  const fields = [
    field({}),
    field({ name: "count", kind: "number", required: false, min: 1, max: 5 }),
    field({
      name: "tone",
      kind: "choice",
      required: false,
      max: null,
      choices: ["formal", "friendly"],
    }),
  ];

  it("trims the texts, reads the numbers and leaves out the empty optional fields", () => {
    expect(readAgentForm(fields, { task: "  Invite Ana  ", count: " 3 ", tone: "formal" })).toEqual(
      {
        input: { task: "Invite Ana", count: 3, tone: "formal" },
        problems: {},
      },
    );
    expect(readAgentForm(fields, { task: "Hi", count: "" })).toEqual({
      input: { task: "Hi" },
      problems: {},
    });
  });

  it("says what the backend would refuse, by field", () => {
    expect(readAgentForm(fields, {}).problems).toEqual({ task: "required" });
    expect(readAgentForm(fields, { task: "   " }).problems).toEqual({ task: "required" });
    expect(readAgentForm(fields, { task: "x".repeat(21) }).problems).toEqual({ task: "too_long" });
    expect(readAgentForm(fields, { task: "Hi", count: "9" }).problems).toEqual({
      count: "out_of_range",
    });
    expect(readAgentForm(fields, { task: "Hi", count: "tres" }).problems).toEqual({
      count: "invalid",
    });
    expect(readAgentForm(fields, { task: "Hi", tone: "rude" }).problems).toEqual({
      tone: "invalid",
    });
  });

  it("a text without its own limit takes 2000 characters", () => {
    const loose = [field({ max: null })];
    expect(readAgentForm(loose, { task: "x".repeat(2000) }).problems).toEqual({});
    expect(readAgentForm(loose, { task: "x".repeat(2001) }).problems).toEqual({ task: "too_long" });
  });
});

describe("the cap of a run", () => {
  it("reads a whole number from 1 to the highest one; empty is no cap", () => {
    expect(readRunCap(" 50 ", 1000)).toBe(50);
    expect(readRunCap("", 1000)).toBeNull();
    expect(readRunCap("0", 1000)).toBeUndefined();
    expect(readRunCap("1001", 1000)).toBeUndefined();
    expect(readRunCap("2.5", 1000)).toBeUndefined();
    expect(readRunCap("-3", 1000)).toBeUndefined();
  });

  it("how much of the cap is used, and the credits seen live", () => {
    expect(capShare(22, 50)).toBeCloseTo(0.44);
    expect(capShare(80, 50)).toBe(1);
    expect(capShare(5, null)).toBeNull();
    expect(liveCredits({ credits: 3 }, [step(0, 2), step(1, 4)])).toBe(6);
    expect(liveCredits({ credits: 9 }, [step(0, 2)])).toBe(9);
  });

  it("'Go on with N more' gives the same cap again, never past the highest one", () => {
    expect(nextCap(48, 50, 100_000)).toEqual({ more: 50, cap: 100 });
    expect(nextCap(48, 50, 70)).toEqual({ more: 20, cap: 70 });
    expect(nextCap(70, 70, 70)).toBeNull();
    // The next step needs more than the cap it had: the offer reaches used + needed
    expect(nextCap(0, 1, 100_000, 9)).toEqual({ more: 8, cap: 9 });
    expect(nextCap(0, 1, 100_000, 1)).toEqual({ more: 1, cap: 2 });
    expect(nextCap(0, 1, 6, 9)).toEqual({ more: 5, cap: 6 });
    expect(
      runCapOf({
        reason: "budget",
        message: "",
        detail: { credits: "run_cap", used: 48, cap: 50 },
      }),
    ).toEqual({
      used: 48,
      cap: 50,
      needed: null,
    });
    expect(
      runCapOf({
        reason: "budget",
        message: "",
        detail: { credits: "run_cap", used: 0, cap: 1, needed: 9 },
      }),
    ).toEqual({ used: 0, cap: 1, needed: 9 });
    expect(runCapOf({ reason: "budget", message: "", detail: { percent: 90 } })).toBeNull();
    expect(runCapOf(null)).toBeNull();
  });
});

describe("the runs and their steps", () => {
  it("the ones that wait for the person go first; the rest keep their order", () => {
    const rows = [
      run({ id: "a", status: "completed" }),
      run({ id: "b", status: "paused" }),
      run({ id: "c", status: "failed" }),
    ];
    expect(waitingFirst(rows).map((row) => row.id)).toEqual(["b", "a", "c"]);
  });

  it("a step that arrives twice is kept once, in its place", () => {
    const steps = withStep(withStep([step(1)], step(0)), { ...step(1), credits: 5 });
    expect(steps.map((item) => `${String(item.index)}:${String(item.credits)}`)).toEqual([
      "0:1",
      "1:5",
    ]);
    expect(lastStep(steps)).toBe(1);
    expect(lastStep([])).toBeNull();
    // A step that waits for the person changes when it runs: the stream asks for it again
    const waiting = steps.map((item) =>
      item.index === 1 ? { ...item, status: "awaiting_approval" } : item,
    );
    expect(lastStep(waiting)).toBe(0);
    expect(lastStep([{ ...step(0), status: "running" }])).toBeNull();
  });

  it("reads the events of the stream, and leaves a broken one aside", () => {
    expect(
      stepFromEvent({
        index: 2,
        agent: "worker",
        kind: "agent",
        status: "ok",
        credits: 3,
        tool_calls: [{ name: "organization_members", status: "ok" }],
      }),
    ).toEqual({
      index: 2,
      agent: "worker",
      kind: "agent",
      status: "ok",
      summary: null,
      credits: 3,
      tools: [{ name: "organization_members", status: "ok" }],
    });
    expect(stepFromEvent({ agent: "worker" })).toBeNull();
    expect(stepFromEvent(null)).toBeNull();

    const current = run({ steps: [step(0)] });
    const paused = runFromEvent(
      {
        id: "r-1",
        status: "paused",
        pause: {
          reason: "approval",
          message: "We stopped",
          detail: {
            tool: "organization_invite",
            arguments: { email: "ana@example.com" },
            operation: "POST /organization_invitation/add",
          },
        },
        credits: 7,
        max_credits: 50,
      },
      current,
    );
    expect(paused).toEqual(
      expect.objectContaining({ status: "paused", credits: 7, steps: current.steps }),
    );
    expect(pendingCallOf(paused.pause)).toEqual({
      tool: "organization_invite",
      lines: [{ name: "email", value: "ana@example.com" }],
      warning: null,
    });
    // Why it failed, in the words of the backend for the person
    const why = { code: "ai_unavailable", message: "The AI did not answer." };
    expect(runFromEvent({ id: "r-1", status: "failed", error: why }, current).error).toBe(
      "The AI did not answer.",
    );
    // Another run, or a state the web does not know: nothing changes
    expect(runFromEvent({ id: "r-2", status: "completed" }, current)).toBe(current);
    expect(runFromEvent({ id: "r-1", status: "sleeping" }, current)).toBe(current);
  });

  it("a code is shown as a person reads it, also the one the model left out", () => {
    const linesOf = (detail: Record<string, unknown>) =>
      pendingCallOf({ reason: "approval", message: "", detail: { tool: "x", ...detail } })?.lines;
    const texts = { role_code: "Collaborator" };
    expect(linesOf({ arguments: { email: "a@b.co", role_code: "CUSTOMER" }, texts })).toEqual([
      { name: "email", value: "a@b.co" },
      { name: "role_code", value: "Collaborator" },
    ]);
    expect(linesOf({ arguments: { email: "a@b.co" }, texts })).toHaveLength(2);
    expect(linesOf({ arguments: { role_code: "X" }, texts: { role_code: 3 } })).toEqual([
      { name: "role_code", value: "X" },
    ]);
  });

  it("what a call that waits will do, and the question of a run, in words", () => {
    expect(
      pendingCallOf({
        reason: "approval",
        message: "",
        detail: { tool: "x", arguments: { list: ["a", "b"], nested: { a: 1 }, none: null } },
      }),
    ).toEqual({
      tool: "x",
      lines: [
        { name: "list", value: "a, b" },
        { name: "nested", value: '{"a":1}' },
        { name: "none", value: "—" },
      ],
      warning: null,
    });
    // What it read before it asked: only the two warnings the web knows
    const warned = (warning: unknown) =>
      pendingCallOf({ reason: "approval", message: "", detail: { tool: "x", warning } })?.warning;
    expect([warned("suspicious"), warned("outside"), warned("else")]).toEqual([
      "suspicious",
      "outside",
      null,
    ]);
    expect(
      pendingCallOf({ reason: "user", message: "", detail: { question: "Which customer?" } }),
    ).toBeNull();
    expect(
      questionOf({ reason: "user", message: "", detail: { question: "Which customer?" } }),
    ).toBe("Which customer?");
    expect(questionOf(null)).toBeNull();
  });

  it("the title of a run is the one of its agent, else its name", () => {
    expect(titleOf("app-task", [{ name: "app-task", title: "Do a task in the app" }])).toBe(
      "Do a task in the app",
    );
    // Its technical name is never shown: the screen says that the app no longer has it
    expect(titleOf("gone", [])).toBeNull();
  });
});
