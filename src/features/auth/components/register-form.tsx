"use client";

import { MailCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useActionState, useState } from "react";
import {
  Button,
  EmptyState,
  Field,
  InlineAlert,
  Input,
  PasswordChecklist,
  PasswordInput,
  useRuleMessages,
} from "@/components/ui";
import type { OAuthErrorCode } from "@/lib/config/oauth";
import { intentQuery, type PlanIntent } from "@/lib/session/plan-intent";
import { registerAction } from "../actions/register";
import { OAuthButtons } from "./oauth-buttons";
import { DEFAULT_PASSWORD_POLICY, type PasswordPolicy } from "@/lib/validation";
import { registerSchemaFor, type AuthFormState } from "../schemas";
import { AuthTitle } from "./auth-title";
import { ResendConfirmation } from "./resend-confirmation";
import { useClientValidation } from "./use-client-validation";

/** The plan chosen on the price page: it rides along in hidden fields and in the way to sign in. */
export type RegisterChoice = PlanIntent & { name: string };

/** Register: name, email and a password with a checklist that ticks itself. Ends with "check your email". */
export function RegisterForm({
  policy,
  providers = [],
  oauthError,
  choice = null,
}: {
  choice?: RegisterChoice | null;
  policy?: PasswordPolicy;
  /** Login providers the backend offers: the same buttons as the sign-in page, with the "or". */
  providers?: readonly string[];
  /** A social sign-in that started here failed: the code of the closed list. */
  oauthError?: OAuthErrorCode | "generic";
}) {
  const t = useTranslations("auth");
  const [state, action, pending] = useActionState<AuthFormState, FormData>(registerAction, {});
  const [password, setPassword] = useState("");
  const ruleText = useRuleMessages();
  const { errors, onSubmit } = useClientValidation(
    registerSchemaFor(policy ?? DEFAULT_PASSWORD_POLICY),
  );

  if (state.done === true) {
    return (
      <div className="mx-auto flex w-full max-w-[400px] flex-col gap-5">
        <EmptyState
          heading="h1"
          icon={MailCheck}
          title={t("register.doneTitle")}
          description={t("register.doneBody", { email: state.values?.email ?? "" })}
          action={
            <div className="flex flex-col items-stretch gap-3">
              <ResendConfirmation email={state.values?.email ?? ""} />
              <Button asChild variant="secondary">
                <Link href={`/sign-in${intentQuery(choice)}`}>{t("register.toSignIn")}</Link>
              </Button>
            </div>
          }
        />
      </div>
    );
  }
  const fieldError = (name: string) => {
    const code = errors[name] ?? state.fields?.[name];
    if (code === undefined) return undefined;
    return name === "password" && state.passwordRules !== undefined && errors[name] === undefined
      ? ruleText(state.passwordRules)
      : t(`fields.${code}`);
  };
  const values = state.values ?? {};
  return (
    <form
      action={action}
      key={JSON.stringify(values)}
      onSubmit={onSubmit}
      noValidate
      className="mx-auto flex w-full max-w-[400px] flex-col gap-5"
    >
      <AuthTitle title={t("register.title")} subtitle={t("register.subtitle")} />
      {choice === null ? null : (
        <>
          <input type="hidden" name="plan" value={choice.plan} />
          {choice.price === null ? null : <input type="hidden" name="price" value={choice.price} />}
          <InlineAlert tone="info">{t("register.plan", { name: choice.name })}</InlineAlert>
        </>
      )}
      {state.error !== undefined ? (
        <InlineAlert tone="danger">{t(`errors.${state.error}`)}</InlineAlert>
      ) : oauthError !== undefined ? (
        <InlineAlert tone="danger">{t(`oauthErrors.${oauthError}`)}</InlineAlert>
      ) : null}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t("register.firstName")} error={fieldError("firstName")}>
          {(control) => (
            <Input
              {...control}
              name="firstName"
              autoComplete="given-name"
              defaultValue={values.firstName}
            />
          )}
        </Field>
        <Field label={t("register.lastName")} error={fieldError("lastName")}>
          {(control) => (
            <Input
              {...control}
              name="lastName"
              autoComplete="family-name"
              defaultValue={values.lastName}
            />
          )}
        </Field>
      </div>
      <Field label={t("signIn.email")} error={fieldError("email")}>
        {(control) => (
          <Input
            {...control}
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            defaultValue={values.email}
            placeholder={t("signIn.emailPlaceholder")}
          />
        )}
      </Field>
      <Field label={t("signIn.password")} error={fieldError("password")}>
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
        {t("register.submit")}
      </Button>
      <OAuthButtons providers={providers} returnTo="/register" plan={choice} />
      <p className="text-center text-sm text-muted">
        {t("register.haveAccount")}{" "}
        <Link href={`/sign-in${intentQuery(choice)}`} className="underline underline-offset-4">
          {t("signIn.submit")}
        </Link>
      </p>
    </form>
  );
}
