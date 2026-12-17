"use client";

import { ClipboardList, MessagesSquare } from "lucide-react";
import Link from "@/components/ui/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, Dialog } from "@/components/ui";
import { fillBlanks, startCards, usedTask, type TaskView, type UsedTask } from "../tasks-rules";
import { TaskCards } from "./task-cards";
import { TaskDialog } from "./task-dialog";
import { TaskEditor, type TaskWriter } from "./task-editor";

const TASKS_HREF = "/ai/tasks";

/** What the chat knows of the tasks (5c): the ones this person may use, and whether they may save one. */
export interface ChatTasksView {
  tasks: readonly TaskView[];
  /** Null: the person may not write tasks. */
  writer: TaskWriter | null;
  /** The task the page was opened with ("Use" in the page of the tasks): its window opens, nothing runs by itself. */
  opened: string | null;
}

export const NO_TASKS: ChatTasksView = { tasks: [], writer: null, opened: null };

/** A task with its values, as the chat asks it. */
export interface TaskToAsk {
  /** The question as the backend writes it, for the screen. */
  message: string;
  from: { id: string; values: Record<string, string>; used: UsedTask };
}

/**
 * The tasks of the chat (P18): which window is open, what was written and did not start, and how one is asked. A card
 * without blanks asks at once; one with blanks opens its window first. [onAsk] says whether the question started: when
 * it was refused, what was written comes back with the window.
 */
export function useChatTasks(
  view: ChatTasksView | null,
  onAsk: (task: TaskToAsk) => Promise<boolean>,
) {
  const [using, setUsing] = useState<TaskView | null>(
    () => view?.tasks.find((task) => task.id === view.opened && task.unavailable === null) ?? null,
  );
  const [listing, setListing] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [kept, setKept] = useState<Readonly<Record<string, Record<string, string>>>>({});

  const ask = async (task: TaskView, values: Record<string, string>) => {
    setUsing(null);
    setListing(false);
    const started = await onAsk({
      message: fillBlanks(task.text, values),
      from: { id: task.id, values, used: usedTask(task, values) },
    });
    setKept((now) => ({ ...now, [task.id]: started ? {} : values }));
  };
  const pick = (task: TaskView) => {
    setListing(false);
    if (task.fields.length === 0) void ask(task, {});
    else setUsing(task);
  };
  const save =
    view === null || view.writer === null
      ? null
      : (text: string) => {
          setSaving(text);
        };
  return { view, using, setUsing, listing, setListing, saving, setSaving, kept, ask, pick, save };
}

type ChatTasks = ReturnType<typeof useChatTasks>;

/** The chat before the first question: what it is, and the tasks to begin with one click (P18). */
export function ChatStart({ tasks, busy }: { tasks: ChatTasks; busy: boolean }) {
  const t = useTranslations("ai.chat");
  return (
    <div className="m-auto flex w-full max-w-2xl flex-col items-center gap-2 py-6 text-center">
      <MessagesSquare className="size-8 text-accent" aria-hidden />
      <p className="m-0 font-semibold">{t("startTitle")}</p>
      <p className="m-0 max-w-md text-sm text-muted">{t("startBody")}</p>
      <StartTasks tasks={tasks} busy={busy} />
    </div>
  );
}

/** The cards of an empty chat, mine first, and the way to all of them. Nothing without tasks. */
function StartTasks({ tasks, busy }: { tasks: ChatTasks; busy: boolean }) {
  const t = useTranslations("ai.tasks");
  const cards = startCards(tasks.view?.tasks ?? []);
  if (tasks.view === null || cards.length === 0) return null;
  return (
    <section className="flex w-full flex-col gap-2 pt-6" data-testid="chat-tasks">
      <div className="flex items-center justify-between gap-3">
        <h3 className="m-0 text-sm font-semibold">{t("startTitle")}</h3>
        <Link
          href={TASKS_HREF}
          className="inline-flex min-h-9 items-center text-sm text-accent hover:underline"
        >
          {t("seeAll")}
        </Link>
      </div>
      <TaskCards tasks={cards} busy={busy} onPick={tasks.pick} className="sm:grid-cols-2" />
    </section>
  );
}

/** In a conversation that already began: the tasks from the box of the question. */
export function TasksButton({ tasks, busy }: { tasks: ChatTasks; busy: boolean }) {
  const t = useTranslations("ai.tasks");
  if (tasks.view === null || tasks.view.tasks.length === 0) return null;
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={busy}
      onClick={() => {
        tasks.setListing(true);
      }}
      data-testid="chat-tasks-open"
    >
      <ClipboardList aria-hidden />
      {t("title")}
    </Button>
  );
}

/** The windows of the tasks in the chat: the list, the blanks of one, and "Save as a task". */
export function TaskWindows({ tasks }: { tasks: ChatTasks }) {
  const t = useTranslations("ai.tasks");
  if (tasks.view === null) return null;
  const { using, writer } = { using: tasks.using, writer: tasks.view.writer };
  return (
    <>
      {tasks.listing ? (
        <Dialog
          open
          onOpenChange={tasks.setListing}
          title={t("title")}
          description={t("subtitle")}
          className="max-w-xl"
          footer={
            <Button variant="secondary" size="sm" asChild>
              <Link href={TASKS_HREF}>{t("seeAll")}</Link>
            </Button>
          }
        >
          <TaskCards tasks={tasks.view.tasks} onPick={tasks.pick} className="sm:grid-cols-2" />
        </Dialog>
      ) : null}
      {using === null ? null : (
        <TaskDialog
          key={using.id}
          task={using}
          initial={tasks.kept[using.id] ?? {}}
          onClose={() => {
            tasks.setUsing(null);
          }}
          onStart={(values) => void tasks.ask(using, values)}
        />
      )}
      {tasks.saving === null || writer === null ? null : (
        <TaskEditor
          task={null}
          text={tasks.saving}
          writer={writer}
          onClose={() => {
            tasks.setSaving(null);
          }}
          onSaved={() => {
            tasks.setSaving(null);
          }}
        />
      )}
    </>
  );
}
