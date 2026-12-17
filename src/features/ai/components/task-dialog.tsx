"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, Dialog } from "@/components/ui";
import { readTaskValues, type TaskProblem, type TaskView } from "../tasks-rules";
import { TaskFields } from "./task-fields";

/**
 * P18, the small window of a task: it asks only for its blanks, and "Start" asks it in the chat. What it asks may be
 * read before starting. Every blank is needed; a wrong one says what to do.
 */
export function TaskDialog({
  task,
  initial,
  onClose,
  onStart,
}: {
  task: TaskView;
  /** What was written the last time and did not start (a refusal): nothing written is lost. */
  initial: Readonly<Record<string, string>>;
  onClose: () => void;
  onStart: (values: Record<string, string>) => void;
}) {
  const t = useTranslations("ai.tasks");
  const [values, setValues] = useState<Record<string, string>>({ ...initial });
  const [problems, setProblems] = useState<Record<string, TaskProblem>>({});
  const start = () => {
    const read = readTaskValues(task.fields, values);
    setProblems(read.problems);
    if (Object.keys(read.problems).length === 0) onStart(read.values);
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={task.title}
      {...(task.description === "" ? {} : { description: task.description })}
    >
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          start();
        }}
        data-testid="task-dialog"
      >
        <TaskFields
          fields={task.fields}
          values={values}
          problems={problems}
          onChange={(name, value) => {
            setValues({ ...values, [name]: value });
            if (problems[name] !== undefined)
              setProblems(
                Object.fromEntries(Object.entries(problems).filter(([field]) => field !== name)),
              );
          }}
        />
        <details className="text-sm">
          <summary className="cursor-pointer text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-accent">
            {t("seeAsked")}
          </summary>
          <p className="m-0 mt-2 whitespace-pre-wrap rounded-md border border-border bg-surface-2 p-3 text-sm [overflow-wrap:anywhere]">
            {task.text}
          </p>
        </details>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button type="submit" variant="primary" data-testid="task-start">
            {t("start")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
