"use client";

import { submitKeeping } from "@/components/ui";
import { useTranslations } from "next-intl";
import { useHelp } from "@/lib/i18n/use-help";
import { useActionState, useState } from "react";
import { Button, Field, PasswordChecklist, PasswordInput, useRuleMessages } from "@/components/ui";
import type { PasswordPolicy } from "@/lib/validation";
import { changePasswordAction } from "../actions/profile";
import type { AccountState } from "../schemas";
import { FormStatus } from "./form-status";
import { SectionCard } from "./section-card";

/** The current and the new password and its checklist; the state lives here so a saved form starts empty again. */
function PasswordFields({
  currentError,
  newError,
  policy,
}: {
  currentError?: string;
  newError?: string;
  policy?: PasswordPolicy;
}) {
  const t = useTranslations("account");
  const help = useHelp("account.help");
  const [password, setPassword] = useState("");
  return (
    <>
      <Field
        label={t("password.current")}
        {...help("currentPassword", t("password.current"))}
        error={currentError}
        required
      >
        {(control) => (
          <PasswordInput {...control} name="currentPassword" autoComplete="current-password" />
        )}
      </Field>
      <Field
        label={t("password.new")}
        {...help("newPassword", t("password.new"))}
        error={newError}
        required
      >
        {(control) => (
          <PasswordInput
            {...control}
            name="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
            }}
          />
        )}
      </Field>
      <PasswordChecklist password={password} policy={policy} />
    </>
  );
}

/**
 * Change the password (`POST /me/password`). The checklist ticks the rules while the person types; a wrong current
 * password shows beside its own field, and the success says that the other sessions were closed.
 */
export function PasswordForm({ policy }: { policy?: PasswordPolicy }) {
  const t = useTranslations("account");
  const fields = useTranslations("auth.fields");
  const [state, action, pending] = useActionState<AccountState, FormData>(changePasswordAction, {});
  const ruleText = useRuleMessages();
  const newCode = state.fields?.password;
  const currentCode = state.fields?.currentPassword;
  return (
    <SectionCard title={t("password.title")} description={t("password.description")}>
      <form onSubmit={submitKeeping(action)} className="flex max-w-md flex-col gap-5">
        <FormStatus state={state} success={t("password.saved")} />
        <PasswordFields
          key={state.ok === true ? "saved" : "editing"}
          currentError={currentCode === undefined ? undefined : fields(currentCode)}
          newError={
            newCode === undefined ? undefined : (ruleText(state.passwordRules) ?? fields(newCode))
          }
          policy={policy}
        />
        <Button type="submit" variant="primary" loading={pending} className="self-start">
          {t("password.save")}
        </Button>
      </form>
    </SectionCard>
  );
}
