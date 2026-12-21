"use client";

import { useTranslations } from "next-intl";
import { Field, Input, Textarea } from "@/components/ui";
import type { ApiIssue } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { PLAN_DESCRIPTION_MAX, PLAN_NAME_MAX, type PlanDraft } from "../plan-draft";
import { followName } from "../plan-options";
import { Folded } from "./folded";
import { SwitchRow } from "./switch-row";
import { useFieldHelp } from "./use-field-help";

/**
 * Name, description, and the two switches of a plan (public, and the plan everybody starts with). The code is made out of the name
 * and stays folded: only the links, the coupons and the reports use it.
 */
export function PlanBasics({
  draft,
  onChange,
  issues,
  creating,
}: {
  draft: PlanDraft;
  onChange: (next: PlanDraft) => void;
  issues: readonly ApiIssue[];
  /** The code can be typed only while the plan is new: it never changes afterwards. */
  creating: boolean;
}) {
  const t = useTranslations("billing.editor.basics");
  const errors = useErrorText();
  const help = useFieldHelp("plan");
  const set = <K extends keyof PlanDraft>(key: K, value: PlanDraft[K]) => {
    onChange({ ...draft, [key]: value });
  };
  const issueOf = (field: string) => issues.find((item) => item.field === field);
  const errorOf = (field: string, label: string) => {
    const found = issueOf(field);
    return found === undefined ? undefined : errors.issueText(found, label);
  };
  return (
    <>
      <Field
        label={t("name")}
        {...help("name", t("name"))}
        required
        error={errorOf("name", t("name"))}
      >
        {(control) => (
          <Input
            {...control}
            name="name"
            autoComplete="off"
            maxLength={PLAN_NAME_MAX}
            value={draft.name}
            invalid={issueOf("name") !== undefined}
            onChange={(event) => {
              const name = event.target.value;
              onChange({
                ...draft,
                name,
                // The code follows the name until somebody writes another one (below, folded)
                code: creating ? followName(draft.code, draft.name, name) : draft.code,
              });
            }}
          />
        )}
      </Field>
      <Field
        label={t("description")}
        {...help("description", t("description"))}
        error={errorOf("description", t("description"))}
      >
        {(control) => (
          <Textarea
            {...control}
            name="description"
            rows={3}
            maxLength={PLAN_DESCRIPTION_MAX}
            value={draft.description}
            onChange={(event) => {
              set("description", event.target.value);
            }}
          />
        )}
      </Field>
      <SwitchRow
        title={t("public")}
        hint={t("publicHint")}
        help={help("public", t("public"))}
        checked={draft.isPublic}
        onChange={(value) => {
          set("isPublic", value);
        }}
      />
      <SwitchRow
        title={t("default")}
        hint={t("defaultHint")}
        help={help("default", t("default"))}
        checked={draft.isDefault}
        onChange={(value) => {
          set("isDefault", value);
        }}
      />
      <Folded title={t("technical")} open={issueOf("code") !== undefined}>
        <Field
          label={t("code")}
          {...help("code", t("code"))}
          hint={creating ? t("codeHint") : t("codeFixed")}
          error={errorOf("code", t("code"))}
        >
          {(control) => (
            <Input
              {...control}
              name="code"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={50}
              value={draft.code}
              readOnly={!creating}
              disabled={!creating}
              invalid={issueOf("code") !== undefined}
              onChange={(event) => {
                set("code", event.target.value);
              }}
            />
          )}
        </Field>
      </Folded>
    </>
  );
}
