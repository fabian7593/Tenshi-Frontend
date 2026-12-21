"use client";

import { useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { useActionState, useState } from "react";
import {
  Button,
  Field,
  InlineAlert,
  PasswordChecklist,
  PasswordInput,
  useRuleMessages,
} from "@/components/ui";
import { resetPasswordAction } from "../actions/recover";
import { DEFAULT_PASSWORD_POLICY, type PasswordPolicy } from "@/lib/validation";
import { useHelp } from "@/lib/i18n/use-help";
import { resetSchemaFor, type AuthFormState } from "../schemas";
import { AuthTitle } from "./auth-title";
import { useClientValidation } from "./use-client-validation";

/** New password from the link of the email. Every session of the account ends when it is saved. */
export function ResetPasswordForm({ token, policy }: { token: string; policy?: PasswordPolicy }) {
  const t = useTranslations("auth");
  const [state, action, pending] = useActionState<AuthFormState, FormData>(resetPasswordAction, {});
  const [password, setPassword] = useState("");
  const { errors, onSubmit } = useClientValidation(
    resetSchemaFor(policy ?? DEFAULT_PASSWORD_POLICY),
  );
  const ruleText = useRuleMessages();
  const help = useHelp("auth.help");
  const code = errors.password ?? state.fields?.password;
  const passwordError =
    code === undefined
      ? undefined
      : errors.password === undefined && state.passwordRules !== undefined
        ? ruleText(state.passwordRules)
        : t(`fields.${code}`);
  return (
    <form
      action={action}
      onSubmit={onSubmit}
      noValidate
      className="mx-auto flex w-full max-w-[400px] flex-col gap-5"
    >
      <AuthTitle title={t("reset.title")} subtitle={t("reset.subtitle")} />
      {state.error === undefined ? null : (
        <InlineAlert tone="danger">
          {t(`errors.${state.error}`)}{" "}
          {state.error === "linkExpired" ? (
            <Link href="/forgot-password" className="font-semibold">
              {t("reset.expiredAction")}
            </Link>
          ) : null}
        </InlineAlert>
      )}
      <input type="hidden" name="token" value={token} />
      <Field
        label={t("reset.password")}
        {...help("password", t("reset.password"))}
        error={passwordError}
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
      <Button type="submit" variant="primary" size="lg" loading={pending} className="w-full">
        {t("reset.submit")}
      </Button>
    </form>
  );
}
