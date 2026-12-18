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
    app: rule(),
  },
  appLevel: "approve",
  appTiers: { standard: true },
  scope: "company",
  custom: false,
  canEdit: true,
  webCredits: 1,
  webSource: "web",
  updatedAt: null,
  files: null,
};

afterEach(() => {
  vi.clearAllMocks();
});

describe("what the AI may use, for the company (P11)", () => {
  it("says where the search looks: the web, or only Wikipedia", () => {
    const { unmount } = renderIntl(<KnowledgeEditor initial={VIEW} />);
    expect(screen.getByTestId("ai-knowledge-web")).toHaveTextContent("goes to the search engine");
    unmount();
    renderIntl(<KnowledgeEditor initial={{ ...VIEW, webSource: "wikipedia" }} />);
    expect(screen.getByTestId("ai-knowledge-web")).toHaveTextContent("not for news nor prices");
    expect(screen.getByTestId("ai-knowledge-web")).toHaveTextContent("goes to Wikipedia");
  });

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
        app: { mode: "choice", default: true, level: "approve" },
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
    expect(web).toHaveTextContent("The platform has no search of the web turned on.");
    expect(within(web).getByRole("radio", { name: "Off" })).toBeChecked();
    expect(within(web).getByRole("radio", { name: "On" })).toBeDisabled();
    expect(screen.queryByTestId("ai-knowledge-web-cost")).not.toBeInTheDocument();
  });

  it("refuses to save with nothing to answer with", () => {
    renderIntl(<KnowledgeEditor initial={VIEW} />);
    for (const kind of ["sources", "general", "web", "app"]) {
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

  it("the app: what it may do, saved with the rest (5b)", async () => {
    save.mockResolvedValue({ ok: true, knowledge: { ...VIEW, appLevel: "read" } });
    renderIntl(<KnowledgeEditor initial={VIEW} />);
    const level = screen.getByTestId("ai-knowledge-app-level");
    expect(within(level).getByRole("radio", { name: /Read, and change/ })).toBeChecked();
    fireEvent.click(within(level).getByRole("radio", { name: /Only read/ }));
    fireEvent.click(screen.getByTestId("ai-knowledge-save"));
    await waitFor(() => {
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({ app: { mode: "choice", default: true, level: "read" } }),
      );
    });
    expect(await screen.findByText("Saved.")).toBeInTheDocument();
    // Off: what it may do is not asked
    const off = within(screen.getByTestId("ai-knowledge-app")).getByRole("radio", { name: "Off" });
    await waitFor(() => {
      expect(off).toBeEnabled();
    });
    fireEvent.click(off);
    expect(screen.queryByTestId("ai-knowledge-app-level")).not.toBeInTheDocument();
  });

  it("the app while its model has not passed the exam: the company decides, and it says why it waits", () => {
    renderIntl(
      <KnowledgeEditor
        initial={{
          ...VIEW,
          rules: {
            ...VIEW.rules,
            app: rule({
              available: false,
              unavailableReason: "model_not_fit",
              locked: true,
              value: false,
            }),
          },
        }}
      />,
    );
    const app = screen.getByTestId("ai-knowledge-app");
    expect(app).toHaveTextContent("has not passed the exam to work in the app yet");
    expect(within(app).getByRole("radio", { name: "On" })).toBeEnabled();
  });
});
