"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button, Dialog, Field, Textarea } from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { textProblem } from "../memory-rules";
import { useMemoryText } from "./use-memory-text";

/**
 * One memory to write: "Add" and "Change" of the list, and "Remember this" of the chat (which starts from the text of
 * the message). [onSave] answers why it was not kept (null when it was): the dialog stays open and says it.
 */
export function MemoryFormDialog({
  open,
  onOpenChange,
  title,
  description,
  initial,
  max,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  initial: string;
  max: number;
  onSave: (text: string) => Promise<ErrorView | null>;
}) {
  const t = useTranslations("aiMemory.form");
  const texts = useMemoryText(max);
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const problem = textProblem(value, max);

  const save = () => {
    if (problem !== null) {
      setError(texts.refusal(problem));
      return;
    }
    start(async () => {
      const failed = await onSave(value.trim());
      if (failed === null) onOpenChange(false);
      else setError(texts.ofError(failed));
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) onOpenChange(next);
      }}
      title={title}
      {...(description === undefined ? {} : { description })}
      footer={
        <>
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => {
              onOpenChange(false);
            }}
          >
            {t("cancel")}
          </Button>
          <Button
            variant="primary"
            loading={pending}
            disabled={problem === "required"}
            onClick={save}
            data-testid="memory-save"
          >
            {t("save")}
          </Button>
        </>
      }
    >
      <Field
        label={t("label")}
        help={t("help")}
        helpLabel={t("helpLabel")}
        example={t("example")}
        exampleLabel={t("exampleLabel")}
        hint={t("counter", { count: value.trim().length, max })}
        error={error ?? undefined}
        required
      >
        {(control) => (
          <Textarea
            {...control}
            rows={3}
            value={value}
            invalid={error !== null}
            onChange={(event) => {
              setValue(event.target.value);
              setError(null);
            }}
            data-testid="memory-text"
          />
        )}
      </Field>
    </Dialog>
  );
}
