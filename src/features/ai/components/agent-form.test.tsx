// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { AgentView } from "../agents-rules";
import type { KnowledgeRule, KnowledgeView } from "../knowledge-rules";

/** 3.1.27: what an agent may look in, chosen before it starts (P11). */

const { begin, push } = vi.hoisted(() => ({ begin: vi.fn(), push: vi.fn() }));
vi.mock("../actions/agents", () => ({ startAgentAction: begin }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

import { AgentForm } from "./agent-form";

const rule = (value: boolean, over: Partial<KnowledgeRule> = {}): KnowledgeRule => ({
  mode: "choice",
  default: value,
  available: true,
  unavailableReason: null,
  locked: false,
  value,
  ...over,
});
const view = (over: Partial<KnowledgeView["rules"]> = {}): KnowledgeView => ({
  rules: {
    sources: rule(true),
    general: rule(true),
    web: rule(false),
    app: rule(true),
    ...over,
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
});
const agent = (over: Partial<AgentView> = {}): AgentView => ({
  name: "app-task",
  title: "Do a task in the app",
  description: "It does it",
  fields: [
    {
      name: "task",
      kind: "long_text",
      required: true,
      label: "What should it do?",
      placeholder: null,
      max: 200,
      min: null,
      choices: null,
    },
  ],
  estimateCredits: 10,
  usesApp: true,
  asksApproval: true,
  knowledge: ["sources", "general", "web"],
  unavailable: null,
  ...over,
});
const form = (
  of: AgentView,
  knowledge: KnowledgeView | null = view(),
  cap: number | null = 50,
  locale: "en" | "es" = "en",
) =>
  renderIntl(<AgentForm agent={of} caps={{ default: cap, max: 500 }} knowledge={knowledge} />, {
    locale,
  });
const start = (text = "Who is in the team?") => {
  fireEvent.change(screen.getByTestId("ai-agent-field-task"), { target: { value: text } });
  fireEvent.click(screen.getByTestId("ai-agent-start"));
};

afterEach(() => {
  vi.clearAllMocks();
});

describe("what an agent may look in", () => {
  it("starts as the company says, and what the person turns on is sent", async () => {
    begin.mockResolvedValue({ ok: true, id: "r-1" });
    form(agent());
    expect(screen.getByRole("switch", { name: "Our files" })).toBeChecked();
    const web = screen.getByRole("switch", { name: "Web" });
    expect(web).not.toBeChecked();
    expect(screen.getByTestId("ai-agent-uses-web")).toHaveTextContent("2 credits per search.");
    expect(screen.getByText("It also works in the app, with your permissions.")).toBeVisible();
    fireEvent.click(web);
    fireEvent.click(screen.getByRole("switch", { name: "General knowledge" }));
    start();
    await waitFor(() => {
      expect(begin).toHaveBeenCalledWith(
        expect.objectContaining({ uses: { sources: true, general: false, web: true } }),
      );
    });
    await waitFor(() => {
      expect(push).toHaveBeenCalledWith("/ai/runs/r-1");
    });
  });

  it("what the company decides cannot be changed nor is sent, and what it does not have is not offered", async () => {
    begin.mockResolvedValue({ ok: true, id: "r-1" });
    form(
      agent(),
      view({
        sources: rule(true, { mode: "on", locked: true }),
        web: rule(false, { available: false, locked: true }),
      }),
    );
    expect(screen.getByRole("switch", { name: "Our files" })).toBeDisabled();
    expect(screen.getByTestId("ai-agent-uses-sources")).toHaveTextContent("Set by your company");
    expect(screen.queryByRole("switch", { name: "Web" })).toBeNull();
    start();
    await waitFor(() => {
      expect(begin).toHaveBeenCalledWith(expect.objectContaining({ uses: { general: true } }));
    });
  });

  it("one that does not work in the app keeps something to answer with", () => {
    form(agent({ usesApp: false, knowledge: ["sources", "web"] }), view({ sources: rule(false) }));
    // Nothing was on: the files, never the web, which costs
    const files = screen.getByRole("switch", { name: "Our files" });
    expect(files).toBeChecked();
    expect(files).toBeDisabled();
    fireEvent.click(screen.getByRole("switch", { name: "Web" }));
    expect(files).toBeEnabled();
  });

  it("one that looks nowhere says it works only with what is written", async () => {
    begin.mockResolvedValue({ ok: true, id: "r-2" });
    form(agent({ usesApp: false, asksApproval: false, knowledge: [] }));
    expect(screen.getByText("It works only with what you write here.")).toBeVisible();
    expect(screen.queryByTestId("ai-agent-uses")).toBeNull();
    start();
    await waitFor(() => {
      expect(begin).toHaveBeenCalledWith(expect.objectContaining({ uses: {} }));
    });
  });

  it("says what an empty cap does: the one of the app, or none when the app has none", () => {
    const { unmount } = form(agent());
    const cap = screen.getByTestId("ai-agent-cap");
    expect(cap).toHaveValue("50");
    expect(cap).toHaveAttribute("placeholder", "50");
    expect(screen.getByText(/pauses and asks you\. Empty: 50 credits\.$/)).toBeVisible();
    unmount();
    const spanish = form(agent(), view(), 1, "es");
    expect(screen.getByText(/Vacío: 1 crédito\.$/)).toBeVisible();
    spanish.unmount();
    form(agent(), view(), null);
    expect(screen.getByTestId("ai-agent-cap")).toHaveAttribute("placeholder", "No cap");
    expect(screen.getByText(/Empty: no cap\.$/)).toBeVisible();
  });

  it("without the policy it starts as the company says, and a lock put meanwhile is said in words", async () => {
    begin.mockResolvedValue({ view: { kind: "refused", reason: "knowledge_locked" } });
    form(agent(), null);
    expect(screen.queryByTestId("ai-agent-uses")).toBeNull();
    start();
    expect(
      await screen.findByText(
        "Your company changed what the AI may use. Reload the page and try again.",
      ),
    ).toBeInTheDocument();
  });
});
