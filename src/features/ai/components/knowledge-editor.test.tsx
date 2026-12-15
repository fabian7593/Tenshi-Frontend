// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { KnowledgeRule, KnowledgeView } from "../knowledge-rules";

const { save } = vi.hoisted(() => ({ save: vi.fn() }));
vi.mock("../actions/knowledge", () => ({ saveKnowledgeAction: save }));

import { KnowledgeEditor } from "./knowledge-editor";

const rule = (over: Partial<KnowledgeRule> = {}): KnowledgeRule => ({
  mode: "choice",
  default: true,
  available: true,
  unavailableReason: null,
  locked: false,
  value: true,
  ...over,
});

const VIEW: KnowledgeView = {
  rules: {
    sources: rule(),
    general: rule(),
    web: rule({ default: false, value: false }),
  },
  scope: "company",
  custom: false,
  canEdit: true,
  webCredits: 1,
  updatedAt: null,
};

afterEach(() => {
  vi.clearAllMocks();
});

describe("what the AI may use, for the company (P11)", () => {
  it("saves each kind with its mode and its default", async () => {
    save.mockImplementation((policy: unknown) =>
      Promise.resolve({
        ok: true,
        knowledge: {
          ...VIEW,
          custom: true,
          rules: {
            ...VIEW.rules,
            general: rule({ mode: "off", default: false, locked: true, value: false }),
          },
        },
        policy,
      }),
    );
    renderIntl(<KnowledgeEditor initial={VIEW} />);
    expect(screen.getByTestId("ai-knowledge-web-cost")).toHaveTextContent("1 credit per search.");
    const button = screen.getByTestId("ai-knowledge-save");
    expect(button).toBeDisabled();
    const general = screen.getByTestId("ai-knowledge-general");
    fireEvent.click(within(general).getByRole("radio", { name: "Off" }));
    expect(within(general).queryByTestId("ai-knowledge-general-default")).not.toBeInTheDocument();
    expect(button).toBeEnabled();
    fireEvent.click(button);
    await waitFor(() => {
      expect(save).toHaveBeenCalledWith({
        sources: { mode: "choice", default: true },
        general: { mode: "off", default: true },
        web: { mode: "choice", default: false },
      });
    });
    expect(await screen.findByText("Saved.")).toBeInTheDocument();
    expect(button).toBeDisabled();
  });

  it("shows a kind the platform does not have as off, with why", () => {
    renderIntl(
      <KnowledgeEditor
        initial={{
          ...VIEW,
          rules: {
            ...VIEW.rules,
            web: rule({
              default: false,
              available: false,
              unavailableReason: "no_provider",
              locked: true,
              value: false,
            }),
          },
        }}
      />,
    );
    const web = screen.getByTestId("ai-knowledge-web");
    expect(web).toHaveTextContent("The platform has no web search set up.");
    expect(within(web).getByRole("radio", { name: "Off" })).toBeChecked();
    expect(within(web).getByRole("radio", { name: "On" })).toBeDisabled();
    expect(screen.queryByTestId("ai-knowledge-web-cost")).not.toBeInTheDocument();
  });

  it("refuses to save with nothing to answer with", () => {
    renderIntl(<KnowledgeEditor initial={VIEW} />);
    for (const kind of ["sources", "general", "web"]) {
      fireEvent.click(
        within(screen.getByTestId(`ai-knowledge-${kind}`)).getByRole("radio", { name: "Off" }),
      );
    }
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Turn on at least one, or let each person choose it: the AI needs something to answer with.",
    );
    expect(screen.getByTestId("ai-knowledge-save")).toBeDisabled();
  });

  it("is read only without the permission", () => {
    renderIntl(<KnowledgeEditor initial={{ ...VIEW, canEdit: false }} />);
    expect(screen.queryByTestId("ai-knowledge-save")).not.toBeInTheDocument();
    expect(
      screen.getByText("Only who may manage the AI of the company can change this."),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId("ai-knowledge-sources")).getByRole("radio", { name: "On" }),
    ).toBeDisabled();
  });
});
