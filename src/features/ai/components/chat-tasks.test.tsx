// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { plainMessage, type ConversationView } from "../chat-rules";
import type { TaskView } from "../tasks-rules";
import type { ChatTasksView } from "./chat-tasks";

/** 5c: the tasks in the chat (P18): the cards, the window of the blanks, what the question shows and "Save as a task". */

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/ai/chat",
}));
vi.mock("../actions/chat", () => ({
  conversationsAction: vi.fn(() => Promise.resolve({ ok: false })),
  stopAnswerAction: vi.fn(() => Promise.resolve({ ok: true, stopped: true })),
  reloadConversationAction: vi.fn(() => Promise.resolve({ ok: false })),
  renameConversationAction: vi.fn(),
  deleteConversationAction: vi.fn(),
  feedbackAction: vi.fn(),
}));
vi.mock("../actions/context", () => ({
  contextAction: vi.fn(() => Promise.resolve({ view: { kind: "refused" } })),
  summarizeAction: vi.fn(),
}));
vi.mock("../actions/tasks", () => ({ saveTaskAction: vi.fn(), deleteTaskAction: vi.fn() }));

import { ChatScreen } from "./chat-screen";

const TEAM: TaskView = {
  id: "team-summary",
  origin: "app",
  title: "My team",
  description: "Who is in it",
  text: "Who is in the team?",
  fields: [],
  uses: { app: true },
  roles: null,
  sharedWithClients: false,
  canEdit: false,
  unavailable: null,
};
const EMAIL: TaskView = {
  ...TEAM,
  id: "7",
  origin: "mine",
  title: "Write to a customer",
  text: "Write an email to [customer].",
  fields: [
    {
      name: "customer",
      label: "Customer",
      placeholder: null,
      kind: "text",
      max: 50,
      choices: null,
    },
  ],
};
const TASKS: ChatTasksView = {
  tasks: [EMAIL, TEAM],
  writer: {
    canManage: false,
    canShare: false,
    roles: [],
    limits: { title: 80, description: 160, text: 4000, blanks: 6 },
    kinds: ["general"],
  },
  opened: null,
};

const answer = (text: string) => {
  const data = { conversation_id: "c-9", message_id: 2, answer: text, finish_reason: "stop" };
  return new Response(
    `event: start\ndata: {"conversation_id":"c-9"}\n\nevent: delta\ndata: ${JSON.stringify({ text })}\n\nevent: done\ndata: ${JSON.stringify(data)}\n\n`,
    { headers: { "content-type": "text/event-stream" } },
  );
};
const fetchMock = vi.fn();
const sent = () =>
  JSON.parse(String((fetchMock.mock.calls.at(-1)?.[1] as RequestInit).body)) as Record<
    string,
    unknown
  >;
const show = (tasks: ChatTasksView = TASKS, conversation: ConversationView | null = null) =>
  renderIntl(
    <ChatScreen
      conversation={conversation}
      rows={[]}
      tiers={["standard"]}
      available={null}
      feedback={null}
      rights={{ rename: false, remove: false }}
      tasks={tasks}
    />,
  );

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  window.matchMedia = vi.fn().mockReturnValue({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("the tasks of the chat", () => {
  it("a card without blanks asks at once: the server gets the task, never its text", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(answer("Three people.")));
    show();
    fireEvent.click(screen.getByTestId("task-card-team-summary"));
    expect(await screen.findByText("Three people.")).toBeInTheDocument();
    expect(sent()).toMatchObject({ task: { id: "team-summary", values: {} } });
    expect(sent()).not.toHaveProperty("message");
    expect(screen.getByTestId("chat-title")).toHaveTextContent("My team");
    expect(screen.getByTestId("chat-task")).toHaveTextContent("My team");
    // The cards were of the empty chat; now the tasks are in the box of the question
    expect(screen.queryByTestId("chat-tasks")).toBeNull();
    expect(screen.getByTestId("chat-tasks-open")).toBeInTheDocument();
  });

  it("one with blanks asks for them; the question shows the title and the values, and its text on demand", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(answer("Dear Luis")));
    show();
    fireEvent.click(screen.getByTestId("task-card-7"));
    const dialog = within(await screen.findByRole("dialog"));
    fireEvent.click(dialog.getByTestId("task-start"));
    expect(dialog.getByText("Fill this in.")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.change(dialog.getByTestId("task-field-customer"), { target: { value: "Luis" } });
    fireEvent.click(dialog.getByTestId("task-start"));
    expect(await screen.findByText("Dear Luis")).toBeInTheDocument();
    const question = within(screen.getByTestId("chat-question"));
    expect(question.getByText("Customer")).toBeInTheDocument();
    const text = question.getByText("Write an email to Luis.");
    expect(text).not.toBeVisible();
    fireEvent.click(question.getByRole("button", { name: "See the text" }));
    expect(text).toBeVisible();
  });

  it("a refusal shows why, and what was written comes back with the window", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        Response.json({ view: { kind: "refused", reason: "task_unavailable" } }, { status: 409 }),
      ),
    );
    show();
    fireEvent.click(screen.getByTestId("task-card-7"));
    fireEvent.change(await screen.findByTestId("task-field-customer"), {
      target: { value: "Luis" },
    });
    fireEvent.click(screen.getByTestId("task-start"));
    expect(await screen.findByText(/This task uses something that is off now/)).toBeInTheDocument();
    expect(screen.getByTestId("chat-input")).toHaveValue("");
    fireEvent.click(screen.getByTestId("task-card-7"));
    expect(await screen.findByTestId("task-field-customer")).toHaveValue("Luis");
  });

  it("opened from the page of the tasks it shows the window and runs nothing by itself", async () => {
    show({ ...TASKS, opened: "team-summary" });
    expect(await screen.findByRole("dialog")).toHaveTextContent("My team");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("a question the person wrote may be saved as a task; one of a task, or a shared chat, may not", async () => {
    const conversation: ConversationView = {
      id: "c-1",
      title: "Mine",
      updatedAt: new Date().toISOString(),
      answering: false,
      readOnly: false,
      summary: null,
      messages: [
        { ...plainMessage("user", "Write to [customer]"), id: 1 },
        { ...plainMessage("assistant", "Done"), id: 2 },
        { ...plainMessage("user", "Who?"), id: 3, task: { title: "My team", values: [] } },
        { ...plainMessage("assistant", "Three"), id: 4 },
      ],
    };
    const { unmount } = show(TASKS, conversation);
    expect(screen.getAllByTestId("chat-save-task")).toHaveLength(1);
    fireEvent.click(screen.getByTestId("chat-save-task"));
    expect(await screen.findByTestId("task-text")).toHaveValue("Write to [customer]");
    expect(screen.getByTestId("task-blanks")).toHaveTextContent("customer");
    unmount();
    show(TASKS, { ...conversation, readOnly: true });
    await waitFor(() => {
      expect(screen.queryByTestId("chat-save-task")).toBeNull();
    });
  });
});
