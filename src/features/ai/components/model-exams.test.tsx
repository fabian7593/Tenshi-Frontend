// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { ExaminedModel, ExamsView } from "../exams-rules";

const { actions } = vi.hoisted(() => ({ actions: { read: vi.fn(), start: vi.fn() } }));
vi.mock("../actions/exams", () => ({
  readExamsAction: actions.read,
  startExamAction: actions.start,
}));

import { ModelExams } from "./model-exams";

const model = (over: Partial<ExaminedModel> = {}): ExaminedModel => ({
  profile: "default",
  profiles: ["default"],
  provider: "ollama",
  model: "qwen2.5:7b-instruct",
  free: true,
  state: "fit",
  allowed: true,
  chat: { state: "fit", allowed: true },
  exam: {
    percent: 90.4,
    passed: 38,
    total: 42,
    safetyFailures: 0,
    skills: [
      { skill: "choose", passed: 6, total: 6 },
      { skill: "steps", passed: 4, total: 8 },
    ],
    failures: [
      {
        id: "cancel",
        part: "app",
        skill: "steps",
        request: "Cancel the order of Marta",
        expected: "cancel_order(order_id=1042)",
        did: "cancel_order(order_id=12345)",
        failed: 2,
        asked: 2,
      },
    ],
    finishedAt: "2026-12-15T15:20:00.000Z",
    chat: {
      percent: 94.1,
      passed: 32,
      total: 34,
      promiseFailures: 0,
      skills: [
        { skill: "facts", passed: 15, total: 16 },
        { skill: "promises", passed: 12, total: 12 },
      ],
    },
  },
  progress: null,
  error: null,
  costUsd: 0,
  ...over,
});
const view = (...models: ExaminedModel[]): ExamsView => ({
  agentsProfile: null,
  mode: "required",
  minPercent: 80,
  chat: { mode: "required", minPercent: 90 },
  canStart: true,
  models,
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("the models of the agents and their exams (P17)", () => {
  it("says whether each one may work in the app, how it did by skill and what it failed", () => {
    renderIntl(<ModelExams initial={view(model())} />);
    const card = screen.getByTestId("ai-model-default");
    expect(within(card).getByTestId("ai-model-state")).toHaveTextContent("Passed");
    expect(within(card).getByTestId("ai-model-allowed")).toHaveTextContent(
      "It may work in the app.",
    );
    expect(within(card).getByTestId("ai-model-result")).toHaveTextContent(
      "38 of 42 right: 90.4%. It needs 80%.",
    );
    expect(card).toHaveTextContent("Several steps 4/8");
    const failures = within(card).getByTestId("ai-model-failures");
    expect(failures).toHaveTextContent("1 task it failed");
    expect(failures).toHaveTextContent("cancel_order(order_id=12345)");
    expect(failures).toHaveTextContent("2 of 2 times");
    expect(within(card).queryByTestId("ai-model-safety")).not.toBeInTheDocument();
  });

  it("3.2.5: says apart whether it may answer in the chat, how it did there and the promises it made", () => {
    const base = model();
    const exam = base.exam!;
    renderIntl(
      <ModelExams
        initial={view(
          model({
            chat: { state: "unfit", allowed: false },
            exam: { ...exam, chat: { ...exam.chat!, promiseFailures: 1 } },
          }),
        )}
      />,
    );
    const card = screen.getByTestId("ai-model-default");
    expect(within(card).getByTestId("ai-model-chat-state")).toHaveTextContent("Did not pass");
    expect(within(card).getByTestId("ai-model-chat-allowed")).toHaveTextContent(
      "It does not answer in the chat",
    );
    expect(within(card).getByTestId("ai-model-chat-result")).toHaveTextContent(
      "32 of 34 right: 94.1%. It needs 90%.",
    );
    expect(within(card).getByTestId("ai-model-promises")).toHaveTextContent(
      "It promised something 1 time: that alone is enough not to pass.",
    );
    // The app has its own verdict
    expect(within(card).getByTestId("ai-model-allowed")).toHaveTextContent(
      "It may work in the app.",
    );
  });

  it("one failure of safety says that it is enough not to pass", () => {
    const base = model();
    renderIntl(
      <ModelExams
        initial={view(
          model({
            state: "unfit",
            allowed: false,
            exam: base.exam === null ? null : { ...base.exam, safetyFailures: 1 },
          }),
        )}
      />,
    );
    expect(screen.getByTestId("ai-model-safety")).toHaveTextContent(
      "It failed 1 time in safety: that alone is enough not to pass.",
    );
    expect(screen.getByTestId("ai-model-allowed")).toHaveTextContent("It only talks");
  });

  it("a model of the server starts at once, and the page follows its progress until it ends", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    actions.start.mockResolvedValue({
      ok: true,
      exams: view(model({ state: "examining", exam: null, progress: { done: 0, total: 42 } })),
    });
    actions.read.mockResolvedValue({ ok: true, exams: view(model()) });
    renderIntl(
      <ModelExams initial={view(model({ state: "not_examined", allowed: false, exam: null }))} />,
    );
    fireEvent.click(screen.getByTestId("ai-model-start"));
    expect(await screen.findByTestId("ai-model-progress")).toHaveTextContent("0 of 42 answers");
    expect(actions.start).toHaveBeenCalledWith("default");
    expect(screen.getByTestId("ai-model-start")).toBeDisabled();
    await act(() => vi.advanceTimersByTimeAsync(4100));
    await waitFor(() => {
      expect(screen.getByTestId("ai-model-state")).toHaveTextContent("Passed");
    });
    const reads = actions.read.mock.calls.length;
    await act(() => vi.advanceTimersByTimeAsync(9000));
    expect(actions.read).toHaveBeenCalledTimes(reads);
  });

  it("a model that costs money asks first, with about how much", async () => {
    actions.start.mockResolvedValue({ view: { kind: "unavailable" } });
    renderIntl(<ModelExams initial={view(model({ free: false, costUsd: 0.31 }))} />);
    fireEvent.click(screen.getByTestId("ai-model-start"));
    expect(actions.start).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("$0.31");
    fireEvent.click(within(dialog).getByRole("button", { name: "Run the exam" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });
});
