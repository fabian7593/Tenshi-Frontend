"use client";

import { CalendarClock, ClipboardList, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  ConfirmDialog,
  EmptyState,
  IconButton,
  toast,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { scheduleHref } from "@/features/schedules";
import { deleteTaskAction } from "../actions/tasks";
import { tasksByOrigin, unavailableText, type TaskView } from "../tasks-rules";
import { TaskEditor, type TaskWriter } from "./task-editor";

/**
 * P19, the board of the tasks: a group for whose they are, a card for each one with what it does, who sees it (to who
 * writes the ones of the company) and "Use", which opens the chat with the task ready. The ones the person may write
 * also have "Edit" and "Delete".
 */
export function TaskBoard({
  tasks,
  writer,
  rights,
}: {
  tasks: readonly TaskView[];
  /** Null: the person may not write tasks. */
  writer: TaskWriter | null;
  rights: { edit: boolean; remove: boolean; schedule: boolean };
}) {
  const t = useTranslations("ai.tasks");
  const errors = useErrorText();
  const router = useRouter();
  /** `new`, the task being changed, or nothing open. */
  const [editing, setEditing] = useState<TaskView | "new" | null>(null);
  const [deleting, setDeleting] = useState<TaskView | null>(null);
  const [pending, start] = useTransition();
  const groups = tasksByOrigin(tasks);
  const written = tasks.some((task) => task.origin !== "app");

  const remove = () => {
    if (deleting === null) return;
    const id = deleting.id;
    start(async () => {
      const result = await deleteTaskAction(id);
      setDeleting(null);
      if (result.ok === true) {
        toast({ tone: "success", title: t("deleted") });
        router.refresh();
      } else toast({ tone: "danger", title: errors.text(result.view) });
    });
  };
  const add =
    writer === null ? null : (
      <Button
        variant="primary"
        onClick={() => {
          setEditing("new");
        }}
        data-testid="task-new"
      >
        <Plus aria-hidden />
        {t("new")}
      </Button>
    );
  return (
    <div className="flex flex-col gap-6" data-testid="task-board">
      {written ? (
        <div className="flex justify-end">{add}</div>
      ) : (
        <EmptyState
          icon={ClipboardList}
          title={t("empty.title")}
          description={t("empty.description")}
          action={add}
          className="py-8"
        />
      )}
      {groups.map((group) => (
        <section
          key={group.origin}
          className="flex flex-col gap-3"
          aria-labelledby={`tasks-${group.origin}`}
          data-testid={`task-group-${group.origin}`}
        >
          <h2 id={`tasks-${group.origin}`} className="m-0 text-base font-semibold">
            {t(`group.${group.origin}`)}
          </h2>
          <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
            {group.tasks.map((task) => (
              <li key={task.id} className="flex">
                <TaskCard
                  task={task}
                  roleName={(code) =>
                    writer?.roles.find((role) => role.code === code)?.name ?? code
                  }
                  canManage={writer?.canManage === true}
                  onSchedule={
                    rights.schedule && task.unavailable === null
                      ? () => {
                          router.push(scheduleHref("task", task.id));
                        }
                      : null
                  }
                  onEdit={
                    task.canEdit && rights.edit && writer !== null
                      ? () => {
                          setEditing(task);
                        }
                      : null
                  }
                  onDelete={
                    task.canEdit && rights.remove
                      ? () => {
                          setDeleting(task);
                        }
                      : null
                  }
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {editing === null || writer === null ? null : (
        <TaskEditor
          task={editing === "new" ? null : editing}
          writer={writer}
          onClose={() => {
            setEditing(null);
          }}
          onSaved={() => {
            setEditing(null);
            router.refresh();
          }}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={t("deleteTitle", { title: deleting?.title ?? "" })}
        description={t(deleting?.origin === "company" ? "deleteBodyCompany" : "deleteBody")}
        confirmLabel={t("delete")}
        cancelLabel={t("cancel")}
        confirmVariant="danger"
        pending={pending}
        onConfirm={remove}
      />
    </div>
  );
}

function TaskCard({
  task,
  roleName,
  canManage,
  onSchedule,
  onEdit,
  onDelete,
}: {
  task: TaskView;
  roleName: (code: string) => string;
  /** Who sees a task of the company is said only to who decides it. */
  canManage: boolean;
  /** "Schedule": the task runs by itself at an hour (step 6b); null: not here, or not this one. */
  onSchedule: (() => void) | null;
  onEdit: (() => void) | null;
  onDelete: (() => void) | null;
}) {
  const t = useTranslations("ai.tasks");
  const seen = task.origin === "company" && canManage;
  return (
    <Card className="flex w-full flex-col" data-testid={`task-${task.id}`}>
      <CardContent className="flex flex-1 flex-col gap-3">
        <div className="flex flex-1 flex-col gap-1">
          <h3 className="m-0 text-base font-semibold [overflow-wrap:anywhere]">{task.title}</h3>
          {task.description === "" ? null : (
            <p className="m-0 text-sm text-muted [overflow-wrap:anywhere]">{task.description}</p>
          )}
          {task.unavailable === null ? null : (
            <p className="m-0 text-sm" data-testid={`task-${task.id}-unavailable`}>
              {t(`unavailable.${unavailableText(task.unavailable)}`)}
            </p>
          )}
        </div>
        {seen ? (
          <div className="flex flex-wrap gap-2">
            <Badge>
              {task.roles === null
                ? t("seenByAll")
                : t("seenBy", { roles: task.roles.map(roleName).join(", ") })}
            </Badge>
            {task.sharedWithClients ? <Badge>{t("seenByClients")}</Badge> : null}
          </div>
        ) : null}
        <div className="flex items-center gap-1">
          {onEdit === null ? null : (
            <IconButton
              label={t("editLabel", { title: task.title })}
              variant="ghost"
              onClick={onEdit}
            >
              <Pencil aria-hidden />
            </IconButton>
          )}
          {onDelete === null ? null : (
            <IconButton
              label={t("deleteLabel", { title: task.title })}
              variant="ghost"
              onClick={onDelete}
            >
              <Trash2 aria-hidden />
            </IconButton>
          )}
          {onSchedule === null ? null : (
            <IconButton
              label={t("scheduleLabel", { title: task.title })}
              variant="ghost"
              onClick={onSchedule}
            >
              <CalendarClock aria-hidden />
            </IconButton>
          )}
          {task.unavailable !== null ? null : (
            <Button asChild variant="primary" size="sm" className="ms-auto">
              <Link
                href={`/ai/chat?task=${encodeURIComponent(task.id)}`}
                aria-label={t("useLabel", { title: task.title })}
              >
                {t("use")}
              </Link>
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
