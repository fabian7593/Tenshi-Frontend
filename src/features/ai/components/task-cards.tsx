"use client";

import { ClipboardList } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/components/ui";
import { unavailableText, type TaskView } from "../tasks-rules";

/** The tasks as cards to press: the title and what it does (or why it cannot be used now). */
export function TaskCards({
  tasks,
  onPick,
  busy = false,
  className,
}: {
  tasks: readonly TaskView[];
  onPick: (task: TaskView) => void;
  busy?: boolean;
  className?: string;
}) {
  const t = useTranslations("ai.tasks");
  return (
    <ul
      aria-label={t("title")}
      className={cn("m-0 grid w-full list-none gap-2 p-0 text-start", className)}
    >
      {tasks.map((task) => (
        <li key={task.id} className="flex">
          <button
            type="button"
            disabled={busy || task.unavailable !== null}
            onClick={() => {
              onPick(task);
            }}
            className="flex min-h-16 w-full cursor-pointer items-start gap-3 rounded-lg border border-border bg-surface p-3 text-start transition-colors duration-[var(--duration)] hover:border-accent hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent active:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-border disabled:hover:bg-surface"
            data-testid={`task-card-${task.id}`}
          >
            <ClipboardList className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm font-semibold [overflow-wrap:anywhere]">{task.title}</span>
              {task.unavailable !== null ? (
                <span className="text-xs text-muted">
                  {t(`unavailable.${unavailableText(task.unavailable)}`)}
                </span>
              ) : task.description === "" ? null : (
                <span className="text-xs text-muted [overflow-wrap:anywhere]">
                  {task.description}
                </span>
              )}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
