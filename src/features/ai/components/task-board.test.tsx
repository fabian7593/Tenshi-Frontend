// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { TaskView } from "../tasks-rules";

/** 5c: the page of the tasks (P19) and the editor (P20). */

const { save, remove, refresh, push } = vi.hoisted(() => ({
  push: vi.fn(),
  save: vi.fn(),
  remove: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("../actions/tasks", () => ({ saveTaskAction: save, deleteTaskAction: remove }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push }) }));

import { TaskBoard } from "./task-board";
import type { TaskWriter } from "./task-editor";

const task = (id: string, over: Partial<TaskView> = {}): TaskView => ({
  id,
  origin: "app",
  title: `Task ${id}`,
  description: "Does it",
  text: "Do it",
  fields: [],
  uses: null,
  roles: null,
  sharedWithClients: false,
  canEdit: false,
  unavailable: null,
  ...over,
});
const WRITER: TaskWriter = {
  canManage: true,
  canShare: false,
  roles: [
    { code: "sales", name: "Sales" },
    { code: "member", name: "Member" },
  ],
  limits: { title: 80, description: 160, text: 4000, blanks: 6 },
  kinds: ["sources", "general", "app"],
};
const RIGHTS = { edit: true, remove: true, schedule: false };

afterEach(() => {
  vi.clearAllMocks();
});

describe("the board of the tasks", () => {
  it("groups them, says who sees the ones of the company, and offers to change only the ones I may", () => {
    renderIntl(
      <TaskBoard
        writer={WRITER}
        rights={RIGHTS}
        tasks={[
          task("1", { origin: "mine", canEdit: true }),
          task("2", { origin: "company", canEdit: true, roles: ["sales"] }),
          task("ask", { unavailable: "off" }),
        ]}
      />,
    );
    expect(screen.getByTestId("task-group-company")).toHaveTextContent("Seen by: Sales");
    const ofTheApp = within(screen.getByTestId("task-group-app"));
    expect(ofTheApp.queryByRole("button")).toBeNull();
    expect(ofTheApp.queryByRole("link")).toBeNull();
    expect(ofTheApp.getByText("Your company turned off what this task uses.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Use Task 1" })).toHaveAttribute(
      "href",
      "/ai/chat?task=1",
    );
  });

  it("without written ones it explains what a task is with an example, and a reader has no button", () => {
    const { unmount } = renderIntl(
      <TaskBoard writer={WRITER} rights={RIGHTS} tasks={[task("ask")]} />,
    );
    expect(screen.getByText(/Write an email to \[customer\]/)).toBeInTheDocument();
    expect(screen.getByTestId("task-new")).toBeInTheDocument();
    unmount();
    renderIntl(
      <TaskBoard
        writer={null}
        rights={{ edit: false, remove: false, schedule: false }}
        tasks={[task("ask")]}
      />,
    );
    expect(screen.queryByTestId("task-new")).toBeNull();
  });

  it("offers to schedule the ones that work here, only to who may schedule", () => {
    const tasks = [task("1"), task("ask", { unavailable: "off" })];
    const { unmount } = renderIntl(<TaskBoard writer={null} rights={RIGHTS} tasks={tasks} />);
    expect(screen.queryByRole("button", { name: /^Schedule/ })).toBeNull();
    unmount();
    renderIntl(<TaskBoard writer={null} rights={{ ...RIGHTS, schedule: true }} tasks={tasks} />);
    expect(screen.queryByRole("button", { name: "Schedule “Task ask”" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Schedule “Task 1”" }));
    expect(push).toHaveBeenCalledWith("/schedules?new=task:1");
  });

  it("deletes one only after asking", async () => {
    remove.mockResolvedValue({ ok: true });
    renderIntl(
      <TaskBoard
        writer={WRITER}
        rights={RIGHTS}
        tasks={[task("2", { origin: "company", canEdit: true })]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Delete Task 2" }));
    const dialog = await screen.findByRole("alertdialog").catch(() => screen.getByRole("dialog"));
    expect(dialog).toHaveTextContent("Nobody in the company will see it.");
    expect(remove).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => {
      expect(remove).toHaveBeenCalledWith("2");
    });
    await waitFor(() => {
      expect(refresh).toHaveBeenCalled();
    });
  });
});

describe("the editor of a task", () => {
  const openNew = (writer: TaskWriter = WRITER) => {
    renderIntl(<TaskBoard writer={writer} rights={RIGHTS} tasks={[]} />);
    fireEvent.click(screen.getByTestId("task-new"));
  };

  it("shows the blanks as they are written, and saves one for a role with what it uses", async () => {
    save.mockResolvedValue({ ok: true });
    openNew();
    fireEvent.click(screen.getByTestId("task-save"));
    expect(screen.getByText("Write a title.")).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();

    fireEvent.change(screen.getByTestId("task-title"), { target: { value: "Follow up" } });
    fireEvent.change(screen.getByTestId("task-text"), {
      target: { value: "Write to [customer] about [topic]" },
    });
    expect(screen.getByTestId("task-blanks")).toHaveTextContent("It will ask for:customertopic");

    fireEvent.click(screen.getByRole("radio", { name: "Always the same:" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "The app" }));
    fireEvent.click(screen.getByRole("radio", { name: "Only some roles" }));
    fireEvent.click(screen.getByTestId("task-save"));
    expect(screen.getByText("Choose at least one role.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: "Sales" }));
    fireEvent.click(screen.getByTestId("task-save"));
    await waitFor(() => {
      expect(save).toHaveBeenCalledWith(null, {
        scope: "space",
        title: "Follow up",
        description: "",
        text: "Write to [customer] about [topic]",
        uses: { sources: true, general: true, app: false },
        roles: ["sales"],
        sharedWithClients: null,
      });
    });
    await waitFor(() => {
      expect(refresh).toHaveBeenCalled();
    });
  });

  it("who only writes theirs is not asked who sees it, and a full list says so", async () => {
    save.mockResolvedValue({
      view: { kind: "refused", reason: "too_many_tasks", facts: { max: 50 } },
    });
    openNew({ ...WRITER, canManage: false });
    expect(screen.queryByRole("radio", { name: "Only me" })).toBeNull();
    fireEvent.change(screen.getByTestId("task-title"), { target: { value: "Mine" } });
    fireEvent.change(screen.getByTestId("task-text"), { target: { value: "Do it" } });
    fireEvent.click(screen.getByTestId("task-save"));
    expect(await screen.findByText(/There are already 50 tasks/)).toBeInTheDocument();
  });

  it("an agency may share it with its clients, and more than six blanks is said at once", () => {
    openNew({ ...WRITER, canShare: true });
    expect(screen.queryByTestId("task-share")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Everybody in the company" }));
    expect(screen.getByTestId("task-share")).toBeInTheDocument();
    fireEvent.change(screen.getByTestId("task-text"), {
      target: { value: "[a][b][c][d][e][f][g]" },
    });
    expect(screen.getByText("At most 6 blanks in brackets.")).toBeInTheDocument();
  });
});
