"use client";

import { useTranslations } from "next-intl";
import { Field, Input, Switch, Textarea } from "@/components/ui";
import type { ApiIssue } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { PLAN_DESCRIPTION_MAX, PLAN_NAME_MAX, type PlanDraft } from "../plan-draft";

/** Name, code, description, and the two switches of a plan (public, and the plan everybody starts with). */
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
      <Field label={t("name")} required error={errorOf("name", t("name"))}>
        {(control) => (
          <Input
            {...control}
            name="name"
            autoComplete="off"
            maxLength={PLAN_NAME_MAX}
            value={draft.name}
            invalid={issueOf("name") !== undefined}
            onChange={(event) => {
              set("name", event.target.value);
            }}
          />
        )}
      </Field>
      <Field
        label={t("code")}
        required={creating}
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
      <Field label={t("description")} error={errorOf("description", t("description"))}>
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
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-sm font-semibold">{t("public")}</span>
          <span className="text-[13px] text-muted">{t("publicHint")}</span>
        </div>
        <Switch
          label={t("public")}
          checked={draft.isPublic}
          onCheckedChange={(value) => {
            set("isPublic", value);
          }}
        />
      </div>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-sm font-semibold">{t("default")}</span>
          <span className="text-[13px] text-muted">{t("defaultHint")}</span>
        </div>
        <Switch
          label={t("default")}
          checked={draft.isDefault}
          onCheckedChange={(value) => {
            set("isDefault", value);
          }}
        />
      </div>
    </>
  );
}
