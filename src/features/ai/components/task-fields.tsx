"use client";

import { useTranslations } from "next-intl";
import { Field, Input, Select, Textarea } from "@/components/ui";
import { useHelp } from "@/lib/i18n/use-help";
import type { TaskField, TaskProblem } from "../tasks-rules";

/** The blanks of a task, each with its control and what is wrong with it: to use it now, and to schedule it. */
export function TaskFields({
  fields,
  values,
  problems,
  onChange,
}: {
  fields: readonly TaskField[];
  values: Readonly<Record<string, string>>;
  problems: Readonly<Record<string, TaskProblem>>;
  onChange: (name: string, value: string) => void;
}) {
  const t = useTranslations("ai.tasks");
  const help = useHelp("ai.help");
  return fields.map((field) => {
    const problem = problems[field.name];
    return (
      <Field
        key={field.name}
        label={field.label}
        {...help("taskField", field.label)}
        required
        error={problem === undefined ? undefined : t(`problem.${problem}`, { max: field.max })}
      >
        {(control) =>
          field.kind === "choice" ? (
            <Select
              id={control.id}
              label={field.label}
              value={values[field.name] ?? ""}
              onValueChange={(value) => {
                onChange(field.name, value);
              }}
              options={[...(field.choices ?? [])]}
              placeholder={field.placeholder ?? t("choose")}
            />
          ) : field.kind === "long_text" ? (
            <Textarea
              {...control}
              rows={2}
              placeholder={field.placeholder ?? undefined}
              value={values[field.name] ?? ""}
              invalid={problem !== undefined}
              onChange={(event) => {
                onChange(field.name, event.target.value);
              }}
              data-testid={`task-field-${field.name}`}
            />
          ) : (
            <Input
              {...control}
              type={field.kind === "email" ? "email" : "text"}
              placeholder={field.placeholder ?? undefined}
              value={values[field.name] ?? ""}
              invalid={problem !== undefined}
              onChange={(event) => {
                onChange(field.name, event.target.value);
              }}
              data-testid={`task-field-${field.name}`}
            />
          )
        }
      </Field>
    );
  });
}
