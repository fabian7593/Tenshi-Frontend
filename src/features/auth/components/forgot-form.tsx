"use client";

import { MailCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { useActionState } from "react";
import { Button, EmptyState, Field, InlineAlert, Input } from "@/components/ui";
import { forgotPasswordAction } from "../actions/recover";
import { forgotSchema, type AuthFormState } from "../schemas";
import { AuthTitle } from "./auth-title";
import { useClientValidation } from "./use-client-validation";

/** Asks for the email and always answers the same: if the account exists, an email is on its way. */
export function ForgotPasswordForm() {
  const t = useTranslations("auth");
  const [state, action, pending] = useActionState<AuthFormState, FormData>(
    forgotPasswordAction,
    {},
  );
  const { errors, onSubmit } = useClientValidation(forgotSchema);
  if (state.done === true) {
    return (
      <div className="mx-auto w-full max-w-[400px]">
        <EmptyState
          heading="h1"
          icon={MailCheck}
          title={t("forgot.doneTitle")}
          description={t("forgot.doneBody")}
          action={
            <Button asChild variant="secondary">
              <Link href="/sign-in">{t("register.toSignIn")}</Link>
            </Button>
          }
        />
      </div>
    );
  }
  const code = errors.email ?? state.fields?.email;
  return (
    <form
      action={action}
      key={state.values?.email ?? ""}
      onSubmit={onSubmit}
      noValidate
      className="mx-auto flex w-full max-w-[400px] flex-col gap-5"
    >
      <AuthTitle title={t("forgot.title")} subtitle={t("forgot.subtitle")} />
      {state.error === undefined ? null : (
        <InlineAlert tone="danger">{t(`errors.${state.error}`)}</InlineAlert>
      )}
      <Field label={t("signIn.email")} error={code === undefined ? undefined : t(`fields.${code}`)}>
        {(control) => (
          <Input
            {...control}
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            defaultValue={state.values?.email}
            placeholder={t("signIn.emailPlaceholder")}
          />
        )}
      </Field>
      <Button type="submit" variant="primary" size="lg" loading={pending} className="w-full">
        {t("forgot.submit")}
      </Button>
      <p className="text-center text-sm">
        <Link href="/sign-in" className="underline underline-offset-4">
          {t("forgot.back")}
        </Link>
      </p>
    </form>
  );
}
