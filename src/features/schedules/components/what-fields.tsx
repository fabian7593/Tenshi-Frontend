"use client";

import Link from "@/components/ui/link";
import { useTranslations } from "next-intl";
import { Combobox, Field, RadioGroup, Textarea } from "@/components/ui";
import {
  KNOWLEDGE_KINDS,
  KnowledgeSwitches,
  isShown,
  type KnowledgeChoice,
  type KnowledgeView,
} from "@/features/ai";
import { useHelp } from "@/lib/i18n/use-help";
import { WRITE, type DraftProblem, type ScheduleDraft } from "../rules";
import type { Target } from "./schedule-dialog";

/** What a person needs to write here what they want done; null for who may not write tasks. */
export interface Writer {
  /** What the AI may use here; null when it was not read: it goes as the company says. */
  knowledge: KnowledgeView | null;
  maxText: number;
}

/**
 * What runs by itself: something written here in the words of the person, or a task or a dashboard they already have.
 * [free]: the person has not come for one, so the window offers both.
 */
export function WhatFields({
  draft,
  target,
  options,
  writer,
  free,
  uses,
  problems,
  onChange,
  onUses,
}: {
  draft: ScheduleDraft;
  target: Target | undefined;
  options: readonly { value: string; label: string }[];
  writer: Writer | null;
  free: boolean;
  uses: KnowledgeChoice | null;
  problems: readonly DraftProblem[];
  onChange: (change: Partial<ScheduleDraft>) => void;
  onUses: (uses: KnowledgeChoice) => void;
}) {
  const t = useTranslations("schedules.form");
  const help = useHelp("schedules.help");
  const writing = draft.target === WRITE;
  const knowledge = writer?.knowledge ?? null;
  const wrong = problems.includes("written")
    ? t("problem.written")
    : problems.includes("blanks")
      ? t("problem.blanks")
      : undefined;
  return (
    <>
      {free && options.length > 0 ? (
        <RadioGroup
          label={t("what")}
          name="schedule-what"
          value={writing ? "write" : "choose"}
          onValueChange={(value) => {
            onChange({ target: value === "write" ? WRITE : "", values: {} });
          }}
          options={[
            { value: "write", label: t("whatWrite") },
            { value: "choose", label: t("whatChoose") },
          ]}
        />
      ) : null}
      {writing ? (
        <>
          <Field label={t("written")} required error={wrong} {...help("written", t("written"))}>
            {(control) => (
              <Textarea
                {...control}
                rows={3}
                value={draft.written}
                maxLength={writer?.maxText}
                placeholder={t("writtenPlaceholder")}
                invalid={wrong !== undefined}
                onChange={(event) => {
                  onChange({ written: event.target.value });
                }}
                data-testid="schedule-written"
              />
            )}
          </Field>
          {knowledge === null || uses === null ? null : (
            <fieldset className="m-0 border-0 p-0" data-testid="schedule-uses">
              <legend className="mb-3 p-0 text-sm font-medium">{t("uses")}</legend>
              <KnowledgeSwitches
                view={knowledge}
                kinds={KNOWLEDGE_KINDS.filter((kind) => isShown(knowledge.rules[kind]))}
                choice={uses}
                onChoose={(kind, on) => {
                  onUses({ ...uses, [kind]: on });
                }}
                testId="schedule-uses"
              />
            </fieldset>
          )}
        </>
      ) : (
        <Field
          label={t("what")}
          required
          error={problems.includes("target") ? t("problem.target") : undefined}
          {...help("what", t("what"))}
        >
          {(control) => (
            <Combobox
              {...control}
              label={t("what")}
              value={draft.target}
              onValueChange={(value) => {
                onChange({ target: value, values: {} });
              }}
              options={[...options]}
              placeholder={t("choose")}
              searchPlaceholder={t("search")}
              emptyText={t("nothingFound")}
            />
          )}
        </Field>
      )}
      {target === undefined || target.mine === null ? null : (
        <div className="rounded-md bg-surface-2 px-3 py-2 text-sm" data-testid="schedule-asks">
          <p className="m-0 line-clamp-3 text-muted [overflow-wrap:anywhere]">{target.mine}</p>
          <Link href="/ai/tasks" className="text-accent underline">
            {t("changeText")}
          </Link>
        </div>
      )}
    </>
  );
}
