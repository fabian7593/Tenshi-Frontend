"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Button,
  Checkbox,
  Dialog,
  Field,
  InlineAlert,
  Input,
  RadioGroup,
  Textarea,
  toast,
} from "@/components/ui";
import { useHelp } from "@/lib/i18n/use-help";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { saveTaskAction } from "../actions/tasks";
import { KNOWLEDGE_KINDS, type KnowledgeKind } from "../knowledge-rules";
import {
  blanksOf,
  draftOf,
  draftProblems,
  type TaskDraft,
  type TasksView,
  type TaskView,
} from "../tasks-rules";

/** What the editor needs to know of who writes: what they may do, and what the AI may use here. */
export type TaskWriter = Pick<TasksView, "canManage" | "canShare" | "roles" | "limits"> & {
  /** The kinds the company leaves open (the others follow the company). */
  kinds: readonly KnowledgeKind[];
};

type Who = "me" | "team" | "some";
const whoOf = (draft: TaskDraft): Who =>
  draft.scope === "person" ? "me" : draft.roles === null ? "team" : "some";

/**
 * P20, the editor of a task: its title, one line, what the AI should do (what changes each time goes between brackets,
 * and the blanks found show as they are written), what it uses and who sees it. Whose it is does not change once it is
 * saved; the ones of the company need `ai.tasks`.
 */
export function TaskEditor({
  task,
  text = "",
  writer,
  onClose,
  onSaved,
}: {
  /** The task to change, or null for a new one. */
  task: TaskView | null;
  /** The text a new one begins with ("Save as a task" of the chat). */
  text?: string;
  writer: TaskWriter;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("ai.tasks.editor");
  const help = useHelp("ai.help");
  const kind = useTranslations("ai.chat.knowledge.kind");
  const errors = useErrorText();
  const [draft, setDraft] = useState<TaskDraft>(() => draftOf(task, text));
  const [tried, setTried] = useState(false);
  const [failure, setFailure] = useState<ErrorView | null>(null);
  const [pending, start] = useTransition();
  const set = (change: Partial<TaskDraft>) => {
    setDraft((now) => ({ ...now, ...change }));
  };
  const problems = draftProblems(draft, writer.limits);
  const blanks = blanksOf(draft.text);
  // Too many blanks shows at once; what is missing, only after trying to save
  const problem = (name: (typeof problems)[number]) =>
    problems.includes(name) && (tried || name === "blanks")
      ? t(`problem.${name}`, { max: writer.limits.blanks })
      : undefined;
  const who = whoOf(draft);
  const choosesWho = task === null ? writer.canManage : task.origin === "company";
  const own = (chosen: boolean) =>
    chosen
      ? Object.fromEntries(writer.kinds.map((name) => [name, draft.uses?.[name] ?? true]))
      : null;

  const save = () => {
    setTried(true);
    setFailure(null);
    if (problems.length > 0) return;
    start(async () => {
      const result = await saveTaskAction(task?.id ?? null, draft);
      if (result.ok === true) {
        toast({ tone: "success", title: t("saved") });
        onSaved();
      } else setFailure(result.view);
    });
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={task === null ? t("newTitle") : t("editTitle")}
      className="max-w-xl"
    >
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
        data-testid="task-editor"
      >
        <Field label={t("name")} {...help("taskName", t("name"))} required error={problem("title")}>
          {(control) => (
            <Input
              {...control}
              value={draft.title}
              maxLength={writer.limits.title}
              placeholder={t("namePlaceholder")}
              invalid={problem("title") !== undefined}
              onChange={(event) => {
                set({ title: event.target.value });
              }}
              data-testid="task-title"
            />
          )}
        </Field>
        <Field label={t("line")} {...help("taskLine", t("line"))}>
          {(control) => (
            <Input
              {...control}
              value={draft.description}
              maxLength={writer.limits.description}
              placeholder={t("linePlaceholder")}
              onChange={(event) => {
                set({ description: event.target.value });
              }}
              data-testid="task-description"
            />
          )}
        </Field>
        <Field
          label={t("text")}
          {...help("taskText", t("text"))}
          required
          hint={t("textHint")}
          error={problem("text") ?? problem("blanks")}
        >
          {(control) => (
            <Textarea
              {...control}
              rows={5}
              value={draft.text}
              maxLength={writer.limits.text}
              placeholder={t("textPlaceholder")}
              invalid={(problem("text") ?? problem("blanks")) !== undefined}
              onChange={(event) => {
                set({ text: event.target.value });
              }}
              data-testid="task-text"
            />
          )}
        </Field>
        {blanks.length === 0 ? null : (
          <p
            className="m-0 flex flex-wrap items-center gap-2 text-sm text-muted"
            aria-live="polite"
            data-testid="task-blanks"
          >
            {t("asksFor")}
            {blanks.map((blank) => (
              <span
                key={blank}
                className="rounded-full bg-accent-soft px-2.5 py-0.5 text-text [overflow-wrap:anywhere]"
              >
                {blank}
              </span>
            ))}
          </p>
        )}
        {writer.kinds.length === 0 ? null : (
          <fieldset className="m-0 flex flex-col border-0 p-0">
            <legend className="p-0 text-sm font-semibold">{t("uses")}</legend>
            <RadioGroup
              label={t("uses")}
              name="task-uses"
              value={draft.uses === null ? "chat" : "own"}
              onValueChange={(value) => {
                set({ uses: own(value === "own") });
              }}
              options={[
                { value: "chat", label: t("usesChat") },
                { value: "own", label: t("usesOwn") },
              ]}
            />
            {draft.uses === null ? null : (
              <div className="flex flex-wrap gap-x-5 ps-8" data-testid="task-kinds">
                {KNOWLEDGE_KINDS.filter((name) => writer.kinds.includes(name)).map((name) => (
                  <Checkbox
                    key={name}
                    label={kind(`${name}.title`)}
                    checked={draft.uses?.[name] === true}
                    onChange={(event) => {
                      set({ uses: { ...draft.uses, [name]: event.target.checked } });
                    }}
                  />
                ))}
              </div>
            )}
            {problem("uses") === undefined ? null : (
              <p role="alert" className="m-0 text-[13px] font-medium text-danger">
                {problem("uses")}
              </p>
            )}
          </fieldset>
        )}
        {choosesWho ? (
          <fieldset className="m-0 flex flex-col border-0 p-0">
            <legend className="p-0 text-sm font-semibold">{t("who")}</legend>
            <RadioGroup
              label={t("who")}
              name="task-who"
              value={who}
              onValueChange={(value) => {
                set({
                  scope: value === "me" ? "person" : "space",
                  roles: value === "some" ? [] : null,
                  sharedWithClients: value === "me" || !writer.canShare ? null : false,
                });
              }}
              options={[
                ...(task === null ? [{ value: "me", label: t("whoMe") }] : []),
                { value: "team", label: t("whoTeam") },
                { value: "some", label: t("whoSome") },
              ]}
            />
            {who === "some" ? (
              <div className="flex flex-wrap gap-x-5 ps-8" data-testid="task-roles">
                {writer.roles.map((role) => (
                  <Checkbox
                    key={role.code}
                    label={role.name}
                    checked={draft.roles?.includes(role.code) === true}
                    onChange={(event) => {
                      const others = (draft.roles ?? []).filter((code) => code !== role.code);
                      set({ roles: event.target.checked ? [...others, role.code] : others });
                    }}
                  />
                ))}
              </div>
            ) : null}
            {problem("roles") === undefined ? null : (
              <p role="alert" className="m-0 text-[13px] font-medium text-danger">
                {problem("roles")}
              </p>
            )}
            {writer.canShare && draft.scope === "space" ? (
              <Checkbox
                label={t("share")}
                checked={draft.sharedWithClients === true}
                onChange={(event) => {
                  set({ sharedWithClients: event.target.checked });
                }}
                data-testid="task-share"
              />
            ) : null}
          </fieldset>
        ) : null}
        {failure === null ? null : (
          <InlineAlert tone="danger">
            {failure.reason === "too_many_tasks"
              ? t("tooMany", { max: Number(failure.facts?.max ?? 0) })
              : errors.text(failure)}
          </InlineAlert>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button type="submit" variant="primary" disabled={pending} data-testid="task-save">
            {pending ? t("saving") : t("save")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
