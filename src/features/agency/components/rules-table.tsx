"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button, InfoTip, InlineAlert, Select, toast } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { useFieldHelp } from "@/lib/i18n/use-field-help";
import { removeRuleAction, setRuleAction } from "../actions/access";
import type { AgencyRule } from "../schemas";

const NONE = "__none";

export interface RuleRole {
  code: string;
  name: string;
}

/**
 * One row per role of the agency: the role it gets inside the client spaces and where (all, or only the assigned
 * ones). The selects hold only what the person may give; the backend decides again (`403 forbidden_level`) and its
 * answer is shown under the table. A change closes the open sessions of that role in the spaces, and the page says so.
 */
export function RulesTable({
  agencyRoles,
  clientRoles,
  rules,
  canEdit,
}: {
  agencyRoles: readonly RuleRole[];
  clientRoles: readonly RuleRole[];
  rules: readonly AgencyRule[];
  canEdit: boolean;
}) {
  const t = useTranslations("agency.rules");
  const errors = useErrorText();
  const help = useFieldHelp("agency.help");
  const tip = (field: string, label: string) => {
    const { helpLabel, ...rest } = help(field, label);
    return <InfoTip label={helpLabel} {...rest} />;
  };
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [drafts, setDrafts] = useState<Record<string, { client: string; scope: string }>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const current = (role: string) => rules.find((rule) => rule.agencyRole === role);
  const draftOf = (role: string) =>
    drafts[role] ?? {
      client: current(role)?.clientRole ?? NONE,
      scope: current(role)?.scope ?? "assigned",
    };
  const change = (role: string, patch: Partial<{ client: string; scope: string }>) => {
    setDrafts({ ...drafts, [role]: { ...draftOf(role), ...patch } });
  };
  const run = (role: string, task: () => ReturnType<typeof setRuleAction>, done: string) => {
    setBusy(role);
    startTransition(async () => {
      const result = await task();
      setBusy(null);
      if (result.ok === true) {
        setFailure(undefined);
        toast({ title: done, tone: "success" });
        setDrafts((previous) =>
          Object.fromEntries(Object.entries(previous).filter(([key]) => key !== role)),
        );
      } else setFailure(errors.text(result.view));
    });
  };
  return (
    <div className="flex flex-col gap-4" data-testid="rules">
      <InlineAlert tone="warning">{t("warning")}</InlineAlert>
      {failure === undefined ? null : <InlineAlert tone="danger">{failure}</InlineAlert>}
      {agencyRoles.length === 0 ? (
        <p className="m-0 text-sm text-muted">{t("empty")}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0" aria-label={t("table")}>
          {agencyRoles.map((role) => {
            const draft = draftOf(role.code);
            const saved = current(role.code);
            const dirty =
              draft.client !== (saved?.clientRole ?? NONE) ||
              (draft.client !== NONE && draft.scope !== (saved?.scope ?? "assigned"));
            return (
              <li
                key={role.code}
                data-testid={`rule-${role.code}`}
                className="grid gap-3 rounded-md border border-border bg-surface p-4 sm:grid-cols-2 sm:items-end xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
              >
                <div className="flex flex-col gap-1 sm:max-xl:col-span-2">
                  <span className="text-[13px] text-muted">{t("agencyRole")}</span>
                  <span className="font-semibold">{role.name}</span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="flex items-center gap-1.5 text-[13px] text-muted">
                    {t("clientRole")}
                    {tip("ruleRole", t("clientRole"))}
                  </span>
                  <Select
                    label={`${t("clientRole")}: ${role.name}`}
                    value={draft.client}
                    disabled={!canEdit}
                    options={[
                      { value: NONE, label: t("none") },
                      ...clientRoles.map((item) => ({ value: item.code, label: item.name })),
                    ]}
                    onValueChange={(value) => {
                      change(role.code, { client: value });
                    }}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="flex items-center gap-1.5 text-[13px] text-muted">
                    {t("scope")}
                    {tip("ruleScope", t("scope"))}
                  </span>
                  <Select
                    label={`${t("scope")}: ${role.name}`}
                    value={draft.scope}
                    disabled={!canEdit || draft.client === NONE}
                    options={[
                      { value: "all", label: t("scopeAll") },
                      { value: "assigned", label: t("scopeAssigned") },
                    ]}
                    onValueChange={(value) => {
                      change(role.code, { scope: value });
                    }}
                  />
                </div>
                {canEdit ? (
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      loading={busy === role.code}
                      disabled={!dirty || busy !== null}
                      onClick={() => {
                        if (draft.client === NONE) {
                          run(role.code, () => removeRuleAction(role.code), t("removed"));
                        } else {
                          run(
                            role.code,
                            () => setRuleAction(role.code, draft.client, draft.scope),
                            t("saved"),
                          );
                        }
                      }}
                    >
                      {t("save")}
                    </Button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {canEdit ? null : <p className="m-0 text-sm text-muted">{t("readOnly")}</p>}
    </div>
  );
}
