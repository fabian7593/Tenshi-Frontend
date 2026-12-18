"use client";

import { useTranslations } from "next-intl";
import { ConfirmDialog } from "@/components/ui";
import { goBackAction, publishAction, stopTestAction } from "../actions/prompts";
import { newBlanks, seenOf, versionOf, type PromptDetail } from "../rules";
import { usePromptError } from "../use-prompt-error";
import { BlanksWarning } from "./blanks-warning";
import { useDecision } from "./use-decision";

/** A change of who answers. `version`: the one that is published, the one that comes back, or the one on trial. */
export interface Change {
  kind: "publish" | "back" | "stop";
  version: number;
}

/** Asks before publishing for everybody, going back or stopping a test: it says who notices it and what can be undone. */
export function ChangeDialog({
  prompt,
  change,
  companies,
  onClose,
}: {
  prompt: PromptDetail;
  change: Change | null;
  /** The app has companies: "everybody" is the people of all of them. */
  companies: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("aiPrompts.change");
  const errorText = usePromptError();
  const { pending, failure, forget, run } = useDecision(onClose);
  if (change === null) return null;
  const { kind, version } = change;
  const { active, test } = prompt;
  const chosen = versionOf(prompt, version);
  const who = companies ? "companies" : "app";

  const facts: string[] = [];
  if (kind === "stop") {
    facts.push(
      test?.percent == null
        ? t("stop.group", { version, active: active ?? 0 })
        : t("stop.share", { version, active: active ?? 0, percent: test.percent }),
      t("stop.kept", { version }),
    );
  } else {
    facts.push(t(`everybody.${who}`, { version }));
    if (active !== null && active !== version)
      facts.push(t(kind === "back" ? "back.old" : "publish.old", { active }));
    if (test !== null)
      facts.push(
        test.version === version
          ? t("testEnds")
          : t("otherTestEnds", { version: test.version, active: version }),
      );
    if (chosen?.state === "draft") facts.push(t("publish.closed"));
  }

  const confirm = () => {
    const input = { key: prompt.key, version, seen: seenOf(prompt) };
    run(
      () =>
        kind === "publish"
          ? publishAction(input)
          : kind === "back"
            ? goBackAction(input)
            : stopTestAction(input),
      t(`${kind}.done`, { version }),
    );
  };

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => {
        if (open) return;
        forget();
        onClose();
      }}
      title={t(`${kind}.title`, { version })}
      confirmLabel={t(`${kind}.confirm`, { version })}
      cancelLabel={t("cancel")}
      confirmVariant="primary"
      pending={pending}
      error={failure === null ? undefined : errorText(failure, "decide")}
      onConfirm={confirm}
    >
      <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5 text-sm" data-testid="prompt-facts">
        {facts.map((fact) => (
          <li key={fact}>{fact}</li>
        ))}
      </ul>
      {kind === "stop" ? null : (
        <BlanksWarning names={newBlanks(chosen?.blanks ?? [], versionOf(prompt, active))} />
      )}
    </ConfirmDialog>
  );
}
