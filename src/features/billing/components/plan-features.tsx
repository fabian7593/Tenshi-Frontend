"use client";

import { useTranslations } from "next-intl";
import type { ApiIssue } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { PlanDraft } from "../plan-draft";
import { featureGroups, type PlanOptions } from "../plan-options";
import { AddOwnFeature } from "./plan-own";
import { SwitchRow } from "./switch-row";

/**
 * What the plan unlocks: a list with switches, by group, each one with its name and what it does. The backend says which ones
 * exist (`GET /plan/options`): nobody types a code by heart. The ones a plan has and nobody declares are kept under "of your app".
 */
export function PlanFeatures({
  draft,
  onChange,
  issues,
  options,
}: {
  draft: PlanDraft;
  onChange: (next: PlanDraft) => void;
  issues: readonly ApiIssue[];
  options: PlanOptions;
}) {
  const t = useTranslations("billing.editor.features");
  const errors = useErrorText();
  const problem = issues.find((item) => item.field === "features");
  const groups = featureGroups(options, draft.features);
  return (
    <div className="flex flex-col gap-5">
      {groups.map((group) => (
        <div key={group.key} className="flex flex-col gap-3" data-testid={`features-${group.key}`}>
          <h3 className="m-0 text-[13px] font-semibold text-muted">
            {group.name ?? t("own.title")}
          </h3>
          {group.items.map((item) => (
            <SwitchRow
              key={item.code}
              testId={`feature-${item.code}`}
              title={item.name}
              hint={
                item.available
                  ? (item.description ?? (item.declared ? "" : t("own.unknown")))
                  : t("off")
              }
              checked={draft.features.includes(item.code)}
              onChange={(on) => {
                onChange({
                  ...draft,
                  features: on
                    ? [...draft.features, item.code]
                    : draft.features.filter((code) => code !== item.code),
                });
              }}
            />
          ))}
        </div>
      ))}
      {problem === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {errors.issueText(problem, t("title"))}
        </p>
      )}
      <AddOwnFeature draft={draft} onChange={onChange} />
    </div>
  );
}
