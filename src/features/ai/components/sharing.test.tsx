// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { ChatMessage, ConversationRow, ConversationView } from "../chat-rules";
import type { ChatSharing, ShareState } from "../sharing-rules";

const { actions, push } = vi.hoisted(() => ({
  actions: { state: vi.fn(), save: vi.fn(), find: vi.fn(), shared: vi.fn(), copy: vi.fn() },
  push: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
  usePathname: () => "/ai/chat/c-1",
}));
vi.mock("../actions/chat", () => ({
  conversationsAction: vi.fn(() => new Promise(() => undefined)),
  stopAnswerAction: vi.fn(),
  reloadConversationAction: vi.fn(() => new Promise(() => undefined)),
  renameConversationAction: vi.fn(),
  deleteConversationAction: vi.fn(),
  feedbackAction: vi.fn(),
}));
vi.mock("../actions/context", () => ({
  contextAction: vi.fn(() => Promise.resolve({ view: { kind: "refused" } })),
  summarizeAction: vi.fn(),
}));
vi.mock("../actions/sharing", () => ({
  shareStateAction: actions.state,
  saveShareAction: actions.save,
  findPeopleAction: actions.find,
  sharedAction: actions.shared,
  copyConversationAction: actions.copy,
}));

import { ChatScreen } from "./chat-screen";

const message = (over: Partial<ChatMessage>): ChatMessage => ({
  id: 1,
  role: "user",
  kind: "message",
  content: "",
  credits: 0,
  tokens: null,
  citations: [],
  feedback: null,
  knowledge: [],
  webCredits: 0,
  rulesCredits: 0,
  outOfBounds: null,
  tools: [],
  cards: [],
  unconfirmed: false,
  runId: null,
  run: null,
  task: null,
  ...over,
});
const conversation = (over: Partial<ConversationView> = {}): ConversationView => ({
  id: "c-1",
  title: "Prices of Christmas",
  updatedAt: new Date().toISOString(),
  answering: false,
  readOnly: false,
  summary: null,
  messages: [
    message({ id: 1, content: "How much is the panettone?" }),
    message({ id: 2, role: "assistant", content: "12 dollars.", credits: 4 }),
  ],
  ...over,
});
const SHARING: ChatSharing = {
  piece: "on",
  company: { id: "org-1", name: "Panadería Luna" },
  canShare: true,
  plansHref: "/billing/plans",
  paid: true,
  withMe: { rows: [], total: 0 },
};
const marco = { id: "u-2", name: "Marco Solís" };
const sofia = { id: "u-3", name: "Sofía Núñez" };

const draw = (
  sharing: Partial<ChatSharing> | null = {},
  open: ConversationView | null = conversation(),
  rows: ConversationRow[] = open === null || open.readOnly ? [] : [open],
) =>
  renderIntl(
    <ChatScreen
      conversation={open}
      rows={rows}
      tiers={["standard"]}
      available={50}
      feedback={{ reasons: ["incorrect"], maxComment: 1000 }}
      rights={{ rename: true, remove: true }}
      sharing={sharing === null ? null : { ...SHARING, ...sharing }}
    />,
  );
const opened = async () => {
  fireEvent.click(screen.getByTestId("chat-share"));
  await screen.findByRole("radio", { name: /Only me/ });
};

beforeEach(() => {
  vi.clearAllMocks();
  actions.state.mockResolvedValue({ ok: true, share: { audience: "none", people: [] } });
  actions.save.mockImplementation(
    (_id: string, asked: { audience: ShareState["audience"]; userIds: string[] }) =>
      Promise.resolve({
        ok: true,
        share: {
          audience: asked.audience,
          people: [marco, sofia].filter((person) => asked.userIds.includes(person.id)),
        },
      }),
  );
  actions.find.mockResolvedValue({ ok: true, people: [marco, sofia] });
});

describe("sharing a conversation of mine", () => {
  it("shares it with the whole company at once, says what they see and lets the link be copied", async () => {
    const { user } = draw();
    await opened();
    expect(screen.getByTestId("share-copy")).toBeDisabled();
    await user.click(screen.getByRole("radio", { name: /The whole company \(Panadería Luna\)/ }));
    expect(actions.save).toHaveBeenCalledWith("c-1", { audience: "organization", userIds: [] });
    await waitFor(() => {
      expect(screen.getByTestId("share-copy")).toBeEnabled();
    });
    const what = screen.getByTestId("share-what");
    expect(what).toHaveTextContent("They can read it and continue in their own copy.");
    expect(what).toHaveTextContent("They also see what you ask later");
    expect(what).toHaveTextContent("Each person pays for their own questions.");
    expect(what).toHaveTextContent("Nobody gets a notice: they find it under “Shared with me”");
    await user.click(screen.getByTestId("share-copy"));
    await expect(navigator.clipboard.readText()).resolves.toBe(
      `${window.location.origin}/open?company=org-1&to=%2Fai%2Fchat%2Fc-1`,
    );
    await user.click(screen.getByTestId("share-done"));
    expect(screen.queryByTestId("share-dialog")).toBeNull();
    // The button and the list say that it is shared
    expect(screen.getByTestId("chat-share")).toHaveTextContent("Shared");
    expect(screen.getByTestId("chat-row-shared")).toBeInTheDocument();
  });

  it("chooses people: nobody reads it until the first one is marked, nor after the last one is taken out", async () => {
    const { user } = draw();
    await opened();
    await user.click(screen.getByRole("radio", { name: /Chosen people/ }));
    expect(screen.getByTestId("share-nobody")).toHaveTextContent("only you can read it");
    expect(actions.save).not.toHaveBeenCalled();
    expect(screen.getByTestId("share-copy")).toBeDisabled();
    const person = await screen.findByRole("checkbox", { name: /Marco Solís/ });
    await user.click(person);
    expect(actions.save).toHaveBeenLastCalledWith("c-1", { audience: "people", userIds: ["u-2"] });
    await waitFor(() => {
      expect(screen.getByTestId("share-copy")).toBeEnabled();
    });
    expect(screen.getByTestId("share-what")).toHaveTextContent("They get a notice with a button");
    await user.click(screen.getByRole("checkbox", { name: /Marco Solís/ }));
    expect(actions.save).toHaveBeenLastCalledWith("c-1", { audience: "none", userIds: [] });
    await waitFor(() => {
      expect(screen.getByTestId("share-copy")).toBeDisabled();
    });
  });

  it("stops sharing with one press", async () => {
    actions.state.mockResolvedValue({ ok: true, share: { audience: "people", people: [marco] } });
    const { user } = draw({}, conversation({ shared: true }));
    await opened();
    await user.click(screen.getByRole("radio", { name: /Only me/ }));
    expect(actions.save).toHaveBeenCalledWith("c-1", { audience: "none", userIds: [] });
    await waitFor(() => {
      expect(screen.queryByTestId("chat-row-shared")).toBeNull();
    });
  });

  it("goes back to what is saved when the backend refuses a person who left the company", async () => {
    actions.save.mockResolvedValue({
      view: { kind: "invalid", issues: [{ field: "user_ids", code: "invalid" }] },
    });
    const { user } = draw();
    await opened();
    await user.click(screen.getByRole("radio", { name: /Chosen people/ }));
    await user.click(await screen.findByRole("checkbox", { name: /Marco Solís/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/no longer works in the company/);
    expect(screen.getByRole("radio", { name: /Only me/ })).toBeChecked();
  });

  it("saves what was chosen last when the person is faster than the network", async () => {
    let answer: (value: unknown) => void = () => undefined;
    actions.save.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    const { user } = draw();
    await opened();
    await user.click(screen.getByRole("radio", { name: /The whole company/ }));
    await user.click(screen.getByRole("radio", { name: /Chosen people/ }));
    await user.click(screen.getByRole("radio", { name: /Only me/ }));
    expect(actions.save).toHaveBeenCalledTimes(1);
    answer({ ok: true, share: { audience: "organization", people: [] } });
    await waitFor(() => {
      expect(actions.save).toHaveBeenCalledTimes(2);
    });
    expect(actions.save).toHaveBeenLastCalledWith("c-1", { audience: "none", userIds: [] });
  });

  it("looks for people in the backend and keeps the chosen ones when it does not find them", async () => {
    actions.state.mockResolvedValue({ ok: true, share: { audience: "people", people: [marco] } });
    const { user } = draw();
    await opened();
    await screen.findByRole("checkbox", { name: /Sofía Núñez/ });
    actions.find.mockResolvedValue({ ok: true, people: [sofia] });
    await user.type(screen.getByTestId("share-find"), "sof");
    await waitFor(() => {
      expect(actions.find).toHaveBeenLastCalledWith("sof");
    });
    // It waits until the person stops writing: the list on opening and one search, not one by letter
    expect(actions.find).toHaveBeenCalledTimes(2);
    const names = () => screen.getAllByTestId("share-person").length;
    expect(names()).toBe(2);
    expect(screen.getByRole("checkbox", { name: /Marco Solís/ })).toBeChecked();
    actions.find.mockResolvedValue({ ok: true, people: [] });
    await user.type(screen.getByTestId("share-find"), "x");
    expect(await screen.findByText("Nobody has that name.")).toBeInTheDocument();
    expect(names()).toBe(1);
    expect(screen.getByRole("checkbox", { name: /Marco Solís/ })).toBeChecked();
  });

  it("is not offered while it is off, without the permission or before the first question", () => {
    const first = draw(null);
    expect(screen.queryByTestId("chat-share")).toBeNull();
    first.unmount();
    const second = draw({ canShare: false });
    expect(screen.queryByTestId("chat-share")).toBeNull();
    second.unmount();
    draw({}, null);
    expect(screen.queryByTestId("chat-share")).toBeNull();
  });

  it("explains it when the plan does not include it, with the plans for who manages them", async () => {
    const { user, unmount } = draw({ piece: "not_in_plan" });
    await user.click(screen.getByTestId("chat-share"));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("Your plan does not include sharing.");
    expect(screen.getByTestId("share-plans")).toHaveAttribute("href", "/billing/plans");
    expect(actions.state).not.toHaveBeenCalled();
    unmount();
    draw({ piece: "not_in_plan", plansHref: null });
    fireEvent.click(screen.getByTestId("chat-share"));
    expect(screen.getByRole("dialog")).toHaveTextContent("Ask who manages the plan");
    expect(screen.queryByTestId("share-stop")).toBeNull();
  });

  it("stops sharing what was shared before also when the plan does not include it now", async () => {
    actions.save.mockResolvedValueOnce({ view: { kind: "unavailable" } });
    const { user } = draw({ piece: "not_in_plan" }, conversation({ shared: true }));
    await user.click(screen.getByTestId("chat-share"));
    expect(screen.getByTestId("share-still")).toHaveTextContent("the others can read it");
    await user.click(screen.getByTestId("share-stop"));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByTestId("chat-row-shared")).toBeInTheDocument();
    await user.click(screen.getByTestId("share-stop"));
    expect(actions.save).toHaveBeenLastCalledWith("c-1", { audience: "none", userIds: [] });
    expect(await screen.findByText("Only you can read it now.")).toBeInTheDocument();
    expect(screen.queryByTestId("share-stop")).toBeNull();
    expect(screen.queryByTestId("chat-row-shared")).toBeNull();
    expect(screen.getByTestId("share-plans")).toBeInTheDocument();
  });
});

describe("a conversation shared with me", () => {
  const shared = (over: Partial<ConversationView> = {}) =>
    conversation({ id: "c-7", readOnly: true, shared: true, owner: "Marco Solís", ...over });

  it("is read: who shares it, and nothing to write, vote, ask again nor share", () => {
    draw({}, shared());
    expect(screen.getByTestId("chat-title")).toHaveTextContent("Prices of Christmas");
    expect(screen.getByTestId("chat-shared-by")).toHaveTextContent("Shared by Marco Solís");
    for (const id of ["chat-input", "chat-again", "chat-useful", "chat-share", "chat-tier"])
      expect(screen.queryByTestId(id)).toBeNull();
    expect(screen.getByTestId("chat-read-only")).toHaveTextContent(
      "only your new questions are charged to you",
    );
  });

  it("says no name when it is not given (a person of the agency)", () => {
    draw({}, shared({ owner: null }));
    expect(screen.getByTestId("chat-shared-by")).toHaveTextContent("Shared by somebody");
    expect(screen.getByTestId("chat-copy-mine")).toBeInTheDocument();
  });

  it("one that the platform opens and nobody shares says whose it is, without a copy", () => {
    const { unmount } = draw({}, shared({ shared: false }));
    expect(screen.getByTestId("chat-shared-by")).toHaveTextContent("Conversation of Marco Solís");
    expect(screen.queryByTestId("chat-copy-mine")).toBeNull();
    expect(screen.queryByTestId("chat-input")).toBeNull();
    unmount();
    draw({}, shared({ shared: false, owner: null }));
    expect(screen.getByTestId("chat-shared-by")).toHaveTextContent("Conversation of somebody else");
  });

  it("continues in my copy, which opens", async () => {
    actions.copy.mockResolvedValue({ ok: true, id: "c-9" });
    const { user } = draw({}, shared());
    await user.click(screen.getByTestId("chat-copy-mine"));
    expect(actions.copy).toHaveBeenCalledWith("c-7");
    await waitFor(() => {
      expect(push).toHaveBeenCalledWith("/ai/chat/c-9");
    });
  });

  it("says it kindly when it is not shared any more", async () => {
    actions.copy.mockResolvedValue({ view: { kind: "notFound" } });
    const { user } = draw({}, shared());
    await user.click(screen.getByTestId("chat-copy-mine"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/no longer shared with you/);
  });

  it("offers no copy when the plan does not include sharing now", () => {
    draw({ piece: "not_in_plan" }, shared());
    expect(screen.queryByTestId("chat-copy-mine")).toBeNull();
    expect(screen.getByTestId("chat-read-only")).toHaveTextContent("not write in it");
  });

  it("says what is not there: the passage of a private file, a chart and an empty answer", async () => {
    const citation = {
      n: 1,
      title: "Salaries",
      source: "salaries.pdf",
      excerpt: null,
      fromAgency: false,
      attachment: true,
      web: false,
      url: null,
    };
    const tools = [{ name: "report_query", status: "ok" as const }];
    const { user } = draw(
      {},
      shared({
        messages: [
          message({ id: 1, role: "assistant", content: "See it [1].", citations: [citation] }),
          message({ id: 2, role: "assistant", content: "Here is the chart.", tools }),
          message({ id: 3, role: "assistant", content: " " }),
        ],
      }),
    );
    expect(screen.getByTestId("chat-no-chart")).toHaveTextContent(/only the person who asked/);
    expect(screen.getByTestId("chat-empty-answer")).not.toHaveTextContent(/Ask again/);
    await user.click(screen.getByTestId("chat-source"));
    expect(screen.getByTestId("chat-cite-no-passage")).toHaveTextContent(
      /only be opened by the person who attached it/,
    );
  });

  it("does not stop the answer of its owner, nor joins the list of mine", () => {
    draw({}, shared({ answering: true }));
    expect(screen.getByTestId("chat-live")).toBeInTheDocument();
    expect(screen.queryByTestId("chat-stop")).toBeNull();
    expect(screen.queryByTestId("chat-row")).toBeNull();
  });
});

describe("Shared with me", () => {
  const row = (n: number) => ({
    id: `s-${String(n)}`,
    title: `Conversation ${String(n)}`,
    owner: n === 2 ? null : "Marco Solís",
  });

  it("shows the first ones with who shares them, then the rest and the next page", async () => {
    actions.shared.mockResolvedValue({ ok: true, page: { rows: [row(6)], total: 6 } });
    const { user } = draw({ withMe: { rows: [1, 2, 3, 4, 5].map(row), total: 6 } });
    const list = screen.getByTestId("chat-shared-list");
    expect(within(list).getByText("Shared with me")).toBeInTheDocument();
    expect(within(list).getAllByTestId("chat-shared-row")).toHaveLength(3);
    expect(list).toHaveTextContent("From Marco Solís");
    expect(list).toHaveTextContent("From somebody");
    await user.click(within(list).getByTestId("chat-shared-more"));
    expect(within(list).getAllByTestId("chat-shared-row")).toHaveLength(5);
    await user.click(within(list).getByTestId("chat-shared-more"));
    expect(actions.shared).toHaveBeenCalledWith(2);
    await waitFor(() => {
      expect(within(list).getAllByTestId("chat-shared-row")).toHaveLength(6);
    });
    expect(within(list).queryByTestId("chat-shared-more")).toBeNull();
  });

  it("is not there while nobody shares anything", () => {
    draw();
    expect(screen.queryByTestId("chat-shared-list")).toBeNull();
  });

  it("warns that deleting one of mine takes it from who reads it", async () => {
    const { user } = draw({}, conversation({ shared: true }));
    await user.click(screen.getByTestId("chat-row-menu"));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    expect(screen.getByRole("dialog")).toHaveTextContent(/will stop seeing it too/);
  });
});
