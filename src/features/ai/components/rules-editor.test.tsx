// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { RulesView, StoppedPage } from "../company-rules";

const { save, load } = vi.hoisted(() => ({ save: vi.fn(), load: vi.fn() }));
vi.mock("../actions/rules", () => ({ saveRulesAction: save, loadStoppedAction: load }));

import { RulesEditor } from "./rules-editor";
import { StoppedList } from "./stopped-list";

const VIEW: RulesView = {
  scope: "company",
  custom: false,
  canEdit: true,
  canSeeStopped: true,
  rules: {
    business: "",
    competitors: [],
    onlyWork: true,
    speakWell: true,
    forbiddenTopics: [],
    blockedWords: [],
    noPromises: true,
    harmful: "standard",
    message: "",
  },
  agency: null,
  platform: { forbiddenTopics: [], blockedWords: [] },
  sharedWithClients: null,
  defaultMessage: "I can only help with matters of Bakery.",
  checkEnabled: true,
  tokens: 61,
  limits: {
    businessChars: 300,
    messageChars: 300,
    competitors: 30,
    competitorChars: 80,
    topics: 20,
    topicNameChars: 120,
    topicExampleChars: 200,
    words: 100,
    wordChars: 60,
  },
  updatedBy: null,
  updatedAt: null,
};

afterEach(() => {
  vi.clearAllMocks();
});

describe("the rules of the AI, for the company (P13)", () => {
  it("saves the business, a competitor and a forbidden topic, clean", async () => {
    save.mockImplementation((draft: { rules: RulesView["rules"] }) =>
      Promise.resolve({ ok: true, rules: { ...VIEW, custom: true, rules: draft.rules } }),
    );
    renderIntl(<RulesEditor initial={VIEW} />);
    expect(screen.getByTestId("ai-rules-defaults")).toBeInTheDocument();
    expect(screen.getByTestId("ai-rules-message")).toHaveAttribute(
      "placeholder",
      "I can only help with matters of Bakery.",
    );
    expect(screen.getByTestId("ai-rules-tokens")).toHaveTextContent("go with every question");
    const button = screen.getByTestId("ai-rules-save");
    expect(button).toBeDisabled();

    fireEvent.change(screen.getByTestId("ai-rules-business"), { target: { value: "A bakery" } });
    const competitors = screen.getByRole("textbox", { name: "Competitors" });
    fireEvent.change(competitors, { target: { value: "Acme Bread" } });
    fireEvent.keyDown(competitors, { key: "Enter" });
    fireEvent.click(screen.getByTestId("ai-rules-topic-add"));
    const topic = screen.getByTestId("ai-rules-topic");
    fireEvent.change(within(topic).getByRole("textbox", { name: "Topic" }), {
      target: { value: "Politics" },
    });
    fireEvent.click(screen.getByRole("radio", { name: /Strict/ }));
    expect(button).toBeEnabled();
    fireEvent.click(button);
    await waitFor(() => {
      expect(save).toHaveBeenCalledWith({
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- a matcher of vitest
        rules: expect.objectContaining({
          business: "A bakery",
          competitors: ["Acme Bread"],
          forbiddenTopics: [{ name: "Politics", example: "" }],
          harmful: "strict",
        }),
        sharedWithClients: null,
      });
    });
    expect(await screen.findByText("Saved.")).toBeInTheDocument();
    expect(screen.queryByTestId("ai-rules-defaults")).not.toBeInTheDocument();
  });

  it("only the topics of the company: on from the start, and the company may turn it off", async () => {
    save.mockImplementation((draft: { rules: RulesView["rules"] }) =>
      Promise.resolve({ ok: true, rules: { ...VIEW, custom: true, rules: draft.rules } }),
    );
    renderIntl(<RulesEditor initial={VIEW} />);
    const only = screen.getByTestId("ai-rules-only-work");
    expect(only).toBeChecked();
    fireEvent.click(only);
    fireEvent.click(screen.getByTestId("ai-rules-save"));
    await waitFor(() => {
      expect(save).toHaveBeenCalledWith({
        rules: { ...VIEW.rules, onlyWork: false },
        sharedWithClients: null,
      });
    });
    expect(only).not.toBeChecked();
  });

  it("is read only without ai.rules, and shows the rules of the agency and of the platform", () => {
    renderIntl(
      <RulesEditor
        initial={{
          ...VIEW,
          canEdit: false,
          agency: { ...VIEW.rules, competitors: ["Acme Bread"], harmful: "strict" },
          platform: { forbiddenTopics: [{ name: "Gambling", example: "" }], blockedWords: [] },
          checkEnabled: false,
        }}
      />,
    );
    expect(screen.queryByTestId("ai-rules-save")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ai-rules-topic-add")).not.toBeInTheDocument();
    expect(screen.getByTestId("ai-rules-business")).toBeDisabled();
    expect(
      screen.getByText("Only who may manage the rules of the AI can change them."),
    ).toBeInTheDocument();
    const others = screen.getAllByTestId("ai-rules-others");
    expect(others[0]).toHaveTextContent("Competitors: Acme Bread");
    expect(others[0]).toHaveTextContent("Harmful content: Strict");
    expect(others[1]).toHaveTextContent("Forbidden topics: Gambling");
    expect(screen.getByTestId("ai-rules-tokens")).toHaveTextContent(
      "The check of the topic is off",
    );
  });

  it("an agency shares them with its client workspaces", async () => {
    save.mockResolvedValue({ ok: true, rules: { ...VIEW, sharedWithClients: true } });
    renderIntl(<RulesEditor initial={{ ...VIEW, sharedWithClients: false }} />);
    fireEvent.click(screen.getByTestId("ai-rules-share"));
    fireEvent.click(screen.getByTestId("ai-rules-save"));
    await waitFor(() => {
      expect(save).toHaveBeenCalledWith(expect.objectContaining({ sharedWithClients: true }));
    });
  });

  it("does not save what is too long", () => {
    renderIntl(<RulesEditor initial={VIEW} />);
    fireEvent.change(screen.getByTestId("ai-rules-business"), {
      target: { value: "x".repeat(301) },
    });
    expect(screen.getByText("Too long.")).toBeInTheDocument();
    expect(screen.getByTestId("ai-rules-save")).toBeDisabled();
  });
});

const PAGE: StoppedPage = {
  days: 30,
  total: 3,
  byRule: { blocked_word: 1, competitor: 1, off_topic: 1, forbidden_topic: 0, harmful: 0 },
  items: [
    {
      id: "3",
      rule: "competitor",
      detail: "Acme Bread",
      stage: "question",
      date: "2026-12-14T10:00:00Z",
      person: "Ana Rojas",
    },
    {
      id: "2",
      rule: "off_topic",
      detail: null,
      stage: "question",
      date: "2026-12-13T10:00:00Z",
      person: null,
    },
  ],
};

describe("the questions the rules stopped (P14)", () => {
  it("counts each rule, lists who and which rule without the text, and reads more", async () => {
    load.mockResolvedValue({
      ok: true,
      page: {
        ...PAGE,
        items: [
          {
            id: "1",
            rule: "blocked_word",
            detail: "refund",
            stage: "answer",
            date: "2026-12-12T10:00:00Z",
            person: "Ana Rojas",
          },
        ],
      },
    });
    renderIntl(<StoppedList initial={PAGE} />);
    expect(screen.getByTestId("ai-stopped-count-competitor")).toHaveTextContent("Competitor: 1");
    expect(screen.getByTestId("ai-stopped-count-harmful")).toHaveTextContent("Harmful content: 0");
    const list = screen.getByTestId("ai-stopped-list");
    expect(list).toHaveTextContent("Ana Rojas");
    expect(list).toHaveTextContent("«Acme Bread»");
    expect(list).toHaveTextContent("A person who left");
    fireEvent.click(screen.getByTestId("ai-stopped-more"));
    await waitFor(() => {
      expect(load).toHaveBeenCalledWith({ days: 30, offset: 2 });
    });
    expect(await screen.findByText("«refund»")).toBeInTheDocument();
    expect(screen.queryByTestId("ai-stopped-more")).not.toBeInTheDocument();
  });

  it("changes the period, and says when nothing was stopped", async () => {
    load.mockResolvedValue({
      ok: true,
      page: {
        days: 7,
        total: 0,
        byRule: { blocked_word: 0, competitor: 0, off_topic: 0, forbidden_topic: 0, harmful: 0 },
        items: [],
      },
    });
    renderIntl(<StoppedList initial={PAGE} />);
    fireEvent.click(screen.getByRole("radio", { name: "Last 7 days" }));
    await waitFor(() => {
      expect(load).toHaveBeenCalledWith({ days: 7, offset: 0 });
    });
    expect(await screen.findByTestId("ai-stopped-empty")).toBeInTheDocument();
  });
});
