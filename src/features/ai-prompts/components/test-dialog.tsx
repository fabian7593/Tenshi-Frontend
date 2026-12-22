"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button, Dialog, Field, InlineAlert, NumberField, Select } from "@/components/ui";
import { startTestAction } from "../actions/prompts";
import { MAX_SHARE, newBlanks, seenOf, testable, versionOf, type PromptDetail } from "../rules";
import { usePromptError } from "../use-prompt-error";
import { BlanksWarning } from "./blanks-warning";
import { useDecision } from "./use-decision";

/** The parts people start a test with: a few at first, more when it goes well. */
const SHARES = [5, 10, 20, 50];

/** A test: which version, and how many people get it. The rest keep the one that answers now. */
export function TestDialog({
  prompt,
  version,
  onClose,
}: {
  prompt: PromptDetail;
  /** The version chosen at first. */
  version: number;
  onClose: () => void;
}) {
  const t = useTranslations("aiPrompts.test");
  const locale = useLocale();
  const errorText = usePromptError();
  const { pending, failure, run } = useDecision(onClose);
  const running = prompt.test;
  const [chosen, setChosen] = useState(version);
  const [percent, setPercent] = useState<number | null>(running?.percent ?? 10);
  const picked = versionOf(prompt, chosen);
  const valid =
    percent !== null && Number.isInteger(percent) && percent >= 1 && percent <= MAX_SHARE;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t(running === null ? "title" : "changeTitle")}
      description={t("body")}
    >
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!valid) return;
          run(
            () =>
              startTestAction({ key: prompt.key, version: chosen, percent, seen: seenOf(prompt) }),
            t("done", { version: chosen, percent }),
          );
        }}
        data-testid="prompt-test"
      >
        <Field
          label={t("version")}
          help={t("versionHelp")}
          example={t("versionExample")}
          helpLabel={t("helpLabel", { name: t("version") })}
          exampleLabel={t("example")}
        >
          {(control) => (
            <Select
              id={control.id}
              label={t("version")}
              value={String(chosen)}
              options={testable(prompt).map((item) => ({
                value: String(item.version),
                label: t(item.state === "draft" ? "draft" : "published", { version: item.version }),
              }))}
              onValueChange={(value) => {
                setChosen(Number(value));
              }}
            />
          )}
        </Field>
        <Field
          label={t("percent")}
          help={t("percentHelp")}
          example={t("percentExample")}
          helpLabel={t("helpLabel", { name: t("percent") })}
          exampleLabel={t("example")}
          hint={
            valid
              ? t("percentHint", { percent, version: chosen, active: prompt.active ?? 0 })
              : undefined
          }
          error={valid ? undefined : t("percentWrong", { max: MAX_SHARE })}
        >
          {(control) => (
            <div className="flex flex-wrap items-center gap-2">
              <NumberField
                {...control}
                locale={locale}
                value={percent}
                min={1}
                max={MAX_SHARE}
                onValueChange={setPercent}
                className="w-24"
              />
              {SHARES.map((share) => (
                <Button
                  key={share}
                  size="sm"
                  className="min-h-10"
                  aria-pressed={percent === share}
                  variant={percent === share ? "primary" : "secondary"}
                  onClick={() => {
                    setPercent(share);
                  }}
                >
                  {t("share", { percent: share })}
                </Button>
              ))}
            </div>
          )}
        </Field>
        {picked?.state === "draft" ? (
          <InlineAlert tone="info">{t("closes", { version: chosen })}</InlineAlert>
        ) : null}
        <BlanksWarning names={newBlanks(picked?.blanks ?? [], versionOf(prompt, prompt.active))} />
        {failure === null ? null : (
          <InlineAlert tone="danger">{errorText(failure, "decide")}</InlineAlert>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button type="submit" variant="primary" loading={pending} data-testid="prompt-test-start">
            {t(running === null ? "start" : "save")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
