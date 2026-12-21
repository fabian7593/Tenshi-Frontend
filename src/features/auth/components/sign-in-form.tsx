"use client";

import { useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { useActionState } from "react";
import { Button, Field, InlineAlert, Input, PasswordInput } from "@/components/ui";
import type { OAuthErrorCode } from "@/lib/config/oauth";
import type { SessionEndNotice } from "@/lib/session/payload";
import { intentQuery, type PlanIntent } from "@/lib/session/plan-intent";
import { signInAction } from "../actions/sign-in";
import type { AuthFormState } from "../schemas";
import { AuthTitle } from "./auth-title";
import { OAuthButtons } from "./oauth-buttons";
import { ResendConfirmation } from "./resend-confirmation";
import { LockedCountdown } from "./locked-countdown";

export interface SignInNotice {
  /** The sign-in took too long (the 2FA step expired). */
  expired?: boolean;
  /** The password was just changed. */
  reset?: boolean;
  /** The email was just changed (every session was closed). */
  emailChanged?: boolean;
  /** A social sign-in failed: the code of the closed list (`generic` for any other). */
  oauth?: OAuthErrorCode | "generic";
  /** The person just left a company (the sessions in it ended). */
  left?: boolean;
  /** The session was closed on purpose: from another device, by an administrator, by a new password, or a suspension. */
  ended?: SessionEndNotice;
  /** The person just handed their company over: the sessions in it ended, and they enter again with their new role. */
  transferred?: boolean;
  /**
   * The visit of the platform to a company ran out of time, or the company was suspended or closed while the person was
   * in it.
   */
  support?: "ended" | "suspended" | "closed" | "paused";
  /**
   * At the own domain of a company: the account has nothing in that company (`none`, with the name it shows), or the
   * backend could not say (`retry`).
   */
  access?: { kind: "none"; company: string } | { kind: "retry" };
}

/** The sign-in card: one email, one password, one action. A wrong answer keeps the email and never the password. */
export function SignInForm({
  returnTo,
  notice = {},
  providers = [],
  registration = true,
  passwordRecovery = true,
  plan = null,
}: {
  returnTo?: string;
  /** The plan chosen on the price page: kept through the sign-in (phase 2b.2 subscribes with it). */
  plan?: PlanIntent | null;
  notice?: SignInNotice;
  providers?: readonly string[];
  /** The backend offers registration and the configuration shows it (`FEATURES.REGISTRATION`). */
  registration?: boolean;
  /** The same for "forgot your password" (`FEATURES.PASSWORD_RECOVERY`). */
  passwordRecovery?: boolean;
}) {
  const t = useTranslations("auth");
  const [state, action, pending] = useActionState<AuthFormState, FormData>(signInAction, {});
  let alert: { tone: "danger" | "warning" | "success"; text: string } | null = null;
  if (state.error === "accountLocked") alert = null;
  else if (state.error !== undefined) alert = { tone: "danger", text: t(`errors.${state.error}`) };
  else if (notice.access?.kind === "none")
    alert = { tone: "warning", text: t("signIn.noAccess", { company: notice.access.company }) };
  else if (notice.access !== undefined) alert = { tone: "danger", text: t("errors.unavailable") };
  else if (notice.reset === true) alert = { tone: "success", text: t("signIn.resetDone") };
  else if (notice.emailChanged === true)
    alert = { tone: "success", text: t("signIn.emailChanged") };
  else if (notice.left === true) alert = { tone: "success", text: t("signIn.left") };
  else if (notice.transferred === true) alert = { tone: "success", text: t("signIn.transferred") };
  else if (notice.ended !== undefined)
    alert = {
      tone: notice.ended === "account_suspended" ? "danger" : "warning",
      text: t(`signIn.ended.${notice.ended}`),
    };
  else if (notice.support !== undefined)
    alert = {
      // A paused client space is not a failure: the person is told why, and their other companies are still there
      tone: notice.support === "paused" ? "warning" : "danger",
      text: t(`signIn.support.${notice.support}`),
    };
  else if (notice.expired === true) alert = { tone: "danger", text: t("errors.expired") };
  else if (notice.oauth !== undefined)
    alert = { tone: "danger", text: t(`oauthErrors.${notice.oauth}`) };
  return (
    <div className="mx-auto flex w-full max-w-[400px] flex-col gap-5">
      <form action={action} key={state.email ?? ""} className="flex flex-col gap-5">
        <AuthTitle title={t("signIn.title")} subtitle={t("signIn.subtitle")} />
        {alert === null ? null : <InlineAlert tone={alert.tone}>{alert.text}</InlineAlert>}
        {state.error === "accountLocked" ? (
          <LockedCountdown key={state.email} seconds={state.retryAfter} />
        ) : null}
        {state.error === "accountNotConfirmed" && state.email !== undefined ? (
          <ResendConfirmation email={state.email} />
        ) : null}
        {returnTo === undefined ? null : <input type="hidden" name="returnTo" value={returnTo} />}
        {plan === null ? null : (
          <>
            <input type="hidden" name="plan" value={plan.plan} />
            {plan.price === null ? null : <input type="hidden" name="price" value={plan.price} />}
            {plan.seats === undefined ? null : (
              <input type="hidden" name="seats" value={plan.seats} />
            )}
          </>
        )}
        <Field label={t("signIn.email")}>
          {(control) => (
            <Input
              {...control}
              name="email"
              type="email"
              required
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              defaultValue={state.email}
              placeholder={t("signIn.emailPlaceholder")}
            />
          )}
        </Field>
        <Field
          label={t("signIn.password")}
          labelAside={
            passwordRecovery ? (
              <Link href="/forgot-password" className="text-[13px] font-medium">
                {t("signIn.forgot")}
              </Link>
            ) : undefined
          }
        >
          {(control) => (
            <PasswordInput {...control} name="password" required autoComplete="current-password" />
          )}
        </Field>
        <Button type="submit" variant="primary" size="lg" loading={pending} className="w-full">
          {t("signIn.submit")}
        </Button>
      </form>
      <OAuthButtons providers={providers} plan={plan} />
      {registration ? (
        <p className="text-center text-sm text-muted">
          {t("signIn.noAccount")}{" "}
          <Link href={`/register${intentQuery(plan)}`} className="underline underline-offset-4">
            {t("signIn.createAccount")}
          </Link>
        </p>
      ) : null}
    </div>
  );
}
