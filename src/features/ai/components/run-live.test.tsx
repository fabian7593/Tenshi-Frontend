// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { RunStepView, RunView } from "../agents-rules";
import type { ToolUse } from "../chat-rules";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("../actions/agents", () => ({
  cancelRunAction: vi.fn(),
  continueRunAction: vi.fn(),
  retryRunAction: vi.fn(),
}));

import { UsedTools } from "./chat-tools";
import { RunApproval } from "./run-approval";
import { RunLive } from "./run-live";

/** A run says in words where it looks and what it does: never the technical name of a tool. */

const step = (index: number, tool: string, status = "ok"): RunStepView => ({
  index,
  agent: "guide",
  kind: "agent",
  status: "ok",
  summary: null,
  credits: 2,
  tools: [{ name: tool, status }],
});
const run = (over: Partial<RunView> = {}): RunView => ({
  id: "r-1",
  name: "guide",
  conversationId: null,
  status: "completed",
  pause: null,
  isPartial: false,
  closeReason: null,
  cancelRequested: false,
  output: "Done.",
  outputPreview: null,
  error: null,
  stepsCount: 1,
  maxCredits: 50,
  credits: 2,
  knowledge: ["sources", "web"],
  createdDate: "2026-01-01T00:00:00Z",
  finishedDate: "2026-01-01T00:01:00Z",
  steps: [step(1, "search_web")],
  ...over,
});
const live = (webSource: "web" | "wikipedia", over: Partial<RunView> = {}, locale?: "es") =>
  renderIntl(
    <RunLive initial={run(over)} maxCredits={500} webSource={webSource} canDecide />,
    locale === undefined ? {} : { locale },
  );

describe("where a run looks", () => {
  it("says Wikipedia when the app searches only there", () => {
    live("wikipedia");
    expect(screen.getByTestId("ai-run-uses")).toHaveTextContent("Our files and Wikipedia");
    expect(screen.getByTestId("ai-run-steps")).toHaveTextContent("Search Wikipedia");
    expect(screen.getByTestId("ai-run")).not.toHaveTextContent(/the web|Web/);
  });

  it("says the web when the app searches all of it", () => {
    live("web");
    expect(screen.getByTestId("ai-run-uses")).toHaveTextContent("Our files and Web");
    expect(screen.getByTestId("ai-run-steps")).toHaveTextContent("Search the web");
  });
});

describe("a tool the app gave no words to", () => {
  it("is an action of this app in the steps", () => {
    const { unmount } = live("web", { steps: [step(1, "acme_sync_orders")] });
    const steps = screen.getByTestId("ai-run-steps");
    expect(steps).toHaveTextContent("An action of this app");
    expect(steps).not.toHaveTextContent("acme_sync_orders");
    unmount();
    live("web", { steps: [step(1, "acme_sync_orders")] }, "es");
    expect(screen.getByTestId("ai-run-steps")).toHaveTextContent("Una acción de esta app");
  });

  it("keeps its values in what waits for the approval, with a neutral name", () => {
    renderIntl(
      <RunApproval
        runId="r-1"
        call={{
          tool: "acme_sync_orders",
          lines: [
            { name: "email", value: "ana@example.com" },
            { name: "order_ref", value: "A-100" },
          ],
          warning: null,
        }}
        pending={false}
        act={vi.fn()}
      />,
    );
    const call = screen.getByTestId("ai-run-call");
    expect(call).toHaveTextContent("An action of this app");
    expect(call).toHaveTextContent("Emailana@example.com");
    expect(call).toHaveTextContent("DetailA-100");
    expect(call).not.toHaveTextContent(/acme_sync_orders|order_ref/);
  });

  it("is said once under an answer of the chat, beside the ones that have a name", () => {
    const tools: ToolUse[] = ["acme_a", "acme_b", "organization_members"].map((name) => ({
      name,
      status: "ok",
    }));
    renderIntl(<UsedTools tools={tools} />);
    expect(screen.getByTestId("chat-used-app")).toHaveTextContent(
      "It used the app: An action of this app, List the members",
    );
  });
});

describe("the state of a step", () => {
  it("is said in words, and a state this web does not know shows no code", () => {
    live("web", {
      steps: [
        { ...step(1, "search_web"), status: "ok" },
        { ...step(2, "search_web"), status: "waiting_for_moon" },
      ],
      stepsCount: 2,
    });
    expect(screen.getAllByText("Done").length).toBeGreaterThan(0);
    expect(document.body).not.toHaveTextContent("waiting_for_moon");
  });
});
