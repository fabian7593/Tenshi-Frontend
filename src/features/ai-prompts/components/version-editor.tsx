"use client";

import { useRouter } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Button,
  Card,
  CardContent,
  Field,
  InlineAlert,
  Input,
  NumberField,
  Textarea,
  toast,
} from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { saveVersionAction } from "../actions/prompts";
import { forgetText, keepText, keptText, slotOf } from "../kept-text";
import {
  MAX_NOTES,
  MAX_TEMPERATURE,
  MAX_TEXT,
  newBlanks,
  versionOf,
  type PromptDetail,
} from "../rules";
import { settled } from "../settled";
import { problemsOf, readBlanks, type VersionText } from "../text-rules";
import { usePromptError } from "../use-prompt-error";
import { BlanksWarning } from "./blanks-warning";

/** What is being written: a draft that exists, or a new version that starts from another one (`null`: from nothing). */
export interface Writing {
  draft: number | null;
  base: number | null;
}

/**
 * The editor of a version. What is written is kept in the tab on every key, so a failed save, a reload or a wrong click
 * never loses it; nothing reaches anybody until the version is published.
 */
export function VersionEditor({
  prompt,
  writing,
  person,
  onClose,
  onSaved,
}: {
  prompt: PromptDetail;
  writing: Writing;
  /** Whose text it is: another account in the same tab never finds it. */
  person: string;
  onClose: () => void;
  onSaved: (version: number) => void;
}) {
  const t = useTranslations("aiPrompts.editor");
  const locale = useLocale();
  const format = useFormatter();
  const errorText = usePromptError();
  const router = useRouter();
  const { draft, base } = writing;
  const source = versionOf(prompt, draft ?? base);
  const slot = slotOf(person, prompt.key, draft);
  const start: VersionText = {
    text: source?.text ?? "",
    temperature: source?.temperature ?? null,
    notes: draft === null || source?.fromApp === true ? "" : (source?.notes ?? ""),
  };
  const [found] = useState(() => keptText(slot));
  const [written, setWritten] = useState<VersionText>(found ?? start);
  const [restored, setRestored] = useState(found !== null);
  const [tried, setTried] = useState(false);
  const [failure, setFailure] = useState<ErrorView | null>(null);
  const [pending, run] = useTransition();

  const problems = problemsOf(written, MAX_TEXT, MAX_TEMPERATURE);
  const blanks = readBlanks(written.text);
  const write = (change: Partial<VersionText>) => {
    const next = { ...written, ...change };
    setWritten(next);
    keepText(slot, next);
  };
  const save = (target: number | null) => {
    setTried(true);
    setFailure(null);
    if (problems.length > 0) return;
    run(async () => {
      const result = await settled(
        saveVersionAction({ key: prompt.key, draft: target, base: draft ?? base, ...written }),
      );
      if (result.ok !== true) {
        setFailure(result.view);
        return;
      }
      forgetText(slot);
      toast({ tone: "success", title: t("saved", { version: result.value }) });
      onSaved(result.value);
      router.refresh();
    });
  };
  const textError = problems.includes("mixed")
    ? t("mixed", { names: format.list(blanks.mixed) })
    : problems.includes("long")
      ? t("long", { max: MAX_TEXT })
      : tried && problems.includes("empty")
        ? t("empty")
        : undefined;

  return (
    <Card className="min-w-0">
      <CardContent>
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            save(draft);
          }}
          data-testid="prompt-editor"
        >
          <div className="flex flex-col gap-1">
            <h2 className="m-0 text-base font-semibold">
              {draft !== null
                ? t("draft", { version: draft })
                : base !== null
                  ? t("from", { version: base })
                  : t("first")}
            </h2>
            <p className="m-0 text-sm text-muted">{t("body")}</p>
          </div>
          {restored ? (
            <InlineAlert tone="info">
              <span className="flex flex-wrap items-center gap-2">
                {t("restored")}
                <Button
                  size="sm"
                  className="min-h-10"
                  onClick={() => {
                    forgetText(slot);
                    setWritten(start);
                    setRestored(false);
                  }}
                >
                  {t("discard")}
                </Button>
              </span>
            </InlineAlert>
          ) : null}
          <Field
            label={t("text")}
            required
            help={t("textHelp")}
            example={t("textExample", { blank: "{{question}}" })}
            helpLabel={t("helpLabel", { name: t("text") })}
            exampleLabel={t("example")}
            hint={
              blanks.names.length === 0
                ? t("noBlanks")
                : t("blanks", { names: format.list(blanks.names.map((name) => `{{${name}}}`)) })
            }
            error={textError}
          >
            {(control) => (
              <Textarea
                {...control}
                rows={16}
                value={written.text}
                invalid={textError !== undefined}
                className="font-mono text-[13px] leading-6"
                onChange={(event) => {
                  write({ text: event.target.value });
                }}
              />
            )}
          </Field>
          <BlanksWarning names={newBlanks(blanks.names, versionOf(prompt, prompt.active))} />
          <Field
            label={t("notes")}
            help={t("notesHelp")}
            example={t("notesExample")}
            helpLabel={t("helpLabel", { name: t("notes") })}
            exampleLabel={t("example")}
            hint={t("notesHint")}
          >
            {(control) => (
              <Input
                {...control}
                value={written.notes}
                maxLength={MAX_NOTES}
                onChange={(event) => {
                  write({ notes: event.target.value });
                }}
              />
            )}
          </Field>
          <Field
            label={t("creativity")}
            help={t("creativityHelp")}
            example={t("creativityExample")}
            helpLabel={t("helpLabel", { name: t("creativity") })}
            exampleLabel={t("example")}
            hint={t("creativityHint")}
          >
            {(control) => (
              <NumberField
                {...control}
                locale={locale}
                value={written.temperature}
                min={0}
                max={MAX_TEMPERATURE}
                className="max-w-40"
                onValueChange={(temperature) => {
                  if (temperature !== written.temperature) write({ temperature });
                }}
              />
            )}
          </Field>
          {failure === null ? null : (
            <InlineAlert tone="danger">
              <span className="flex flex-wrap items-center gap-2">
                {errorText(failure, "write")}
                {/* Somebody published the draft meanwhile: what was written goes on as another version */}
                {draft !== null && failure.reason === "prompt_conflict" ? (
                  <Button
                    size="sm"
                    className="min-h-10"
                    loading={pending}
                    onClick={() => {
                      save(null);
                    }}
                    data-testid="prompt-save-new"
                  >
                    {t("saveNew")}
                  </Button>
                ) : null}
              </span>
            </InlineAlert>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <p className="m-0 mr-auto text-[13px] text-muted">{t("kept")}</p>
            <Button variant="ghost" onClick={onClose}>
              {t("close")}
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={pending}
              data-testid="prompt-save-draft"
            >
              {t("save")}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
