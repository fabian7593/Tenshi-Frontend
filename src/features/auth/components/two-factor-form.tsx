"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { Button, Field, InlineAlert, Input, OtpInput } from "@/components/ui";
import { cancelTwoFactorAction, verifyCodeAction } from "../actions/two-factor";
import { useHelp } from "@/lib/i18n/use-help";
import type { AuthFormState } from "../schemas";

/** The 2FA step: six digits from the authenticator app, or a recovery code. The code is never stored. */
export function TwoFactorForm() {
  const t = useTranslations("auth");
  const [state, action, pending] = useActionState<AuthFormState, FormData>(verifyCodeAction, {});
  const [recovery, setRecovery] = useState(false);
  const help = useHelp("auth.help");
  const error = state.error === undefined ? null : t(`errors.${state.error}`);
  return (
    <div className="mx-auto flex w-full max-w-[400px] flex-col gap-5">
      <form action={action} className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-[26px] font-semibold">{t("twoFactor.title")}</h1>
          <p className="text-[15px] text-muted">{t("twoFactor.subtitle")}</p>
        </div>
        {error === null ? null : <InlineAlert tone="danger">{error}</InlineAlert>}
        {recovery ? (
          <Field
            label={t("twoFactor.recoveryLabel")}
            {...help("recovery", t("twoFactor.recoveryLabel"))}
          >
            {(control) => (
              <Input
                {...control}
                name="code"
                required
                autoComplete="one-time-code"
                autoCapitalize="characters"
                spellCheck={false}
                placeholder="AAAA-BBBB-CCCC"
              />
            )}
          </Field>
        ) : (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold">{t("twoFactor.codeLabel")}</span>
            <OtpInput
              name="code"
              label={t("twoFactor.codeLabel")}
              invalid={error !== null}
              focusOnMount
            />
          </div>
        )}
        <Button type="submit" variant="primary" size="lg" loading={pending} className="w-full">
          {t("twoFactor.submit")}
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            setRecovery((value) => !value);
          }}
        >
          {recovery ? t("twoFactor.useApp") : t("twoFactor.useRecovery")}
        </Button>
      </form>
      <form action={cancelTwoFactorAction}>
        <Button type="submit" variant="ghost" className="w-full">
          {t("twoFactor.cancel")}
        </Button>
      </form>
    </div>
  );
}
