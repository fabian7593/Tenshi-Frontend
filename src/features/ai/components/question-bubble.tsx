"use client";

import { BookmarkPlus, ClipboardList } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, type ReactNode } from "react";
import { IconButton } from "@/components/ui";
import type { UsedTask } from "../tasks-rules";
import { AnswerText } from "./answer-text";

/**
 * A question of the person: on the end side, in a soft bubble. 5c: the one of a task shows its title and what was
 * written, and "See the text" opens what was asked; one the person wrote may be saved as a task ([onSave]).
 */
export function QuestionBubble({
  text,
  task = null,
  onSave = null,
  actions = null,
}: {
  text: string;
  task?: UsedTask | null;
  onSave?: ((text: string) => void) | null;
  /** Phase 4: more buttons beside it ("Remember this" of the memory). */
  actions?: ReactNode;
}) {
  const t = useTranslations("ai.tasks");
  const [open, setOpen] = useState(false);
  const panel = useId();
  return (
    <div className="group flex items-start justify-end gap-1" data-testid="chat-question">
      {actions}
      {task !== null || onSave === null ? null : (
        <IconButton
          label={t("saveAs")}
          variant="ghost"
          className="[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100"
          onClick={() => {
            onSave(text);
          }}
          data-testid="chat-save-task"
        >
          <BookmarkPlus aria-hidden />
        </IconButton>
      )}
      <div className="max-w-[85%] rounded-lg bg-accent-soft px-3 py-2 text-text">
        {task === null ? (
          <AnswerText text={text} plain />
        ) : (
          <div className="flex flex-col gap-1" data-testid="chat-task">
            <p className="m-0 flex items-start gap-2 font-semibold">
              <ClipboardList className="mt-1 size-4 shrink-0" aria-hidden />
              <span className="[overflow-wrap:anywhere]">{task.title}</span>
            </p>
            {task.values.length === 0 ? null : (
              <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
                {task.values.map((item) => (
                  <div key={item.label} className="contents">
                    <dt className="text-muted">{item.label}</dt>
                    <dd className="m-0 whitespace-pre-wrap [overflow-wrap:anywhere]">
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            <button
              type="button"
              aria-expanded={open}
              aria-controls={panel}
              onClick={() => {
                setOpen((now) => !now);
              }}
              className="min-h-8 self-start text-xs text-muted underline hover:text-text focus-visible:outline-2 focus-visible:outline-accent"
            >
              {open ? t("hideText") : t("seeText")}
            </button>
            <div id={panel} hidden={!open} className="border-t border-border pt-2 text-sm">
              <AnswerText text={text} plain />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
