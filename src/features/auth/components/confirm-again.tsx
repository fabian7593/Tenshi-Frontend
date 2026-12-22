"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition, type SyntheticEvent } from "react";
import { Button, Field, InlineAlert, Input } from "@/components/ui";
import { resendConfirmationAction, type ResendState } from "../actions/resend";
import { forgotSchema } from "../schemas";

/**
 * Under a confirmation link that no longer works: another one, without signing up again. The notice after it is the same
 * for every address, so it never says if the account exists.
 */
export function ConfirmAgain() {
  const t = useTranslations("auth");
  const [state, setState] = useState<ResendState>({});
  const [wrong, setWrong] = useState(false);
  const [pending, startTransition] = useTransition();
  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = forgotSchema.safeParse({
      email: new FormData(event.currentTarget).get("email"),
    });
    setWrong(!parsed.success);
    if (!parsed.success) return;
    startTransition(async () => {
      setState(await resendConfirmationAction(parsed.data.email));
    });
  };
  return (
    <form
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5"
    >
      <h2 className="m-0 text-base font-semibold">{t("confirm.againTitle")}</h2>
      {state.sent === true ? (
        <InlineAlert tone="success">{t("resend.sent")}</InlineAlert>
      ) : (
        <>
          {state.error === undefined ? null : (
            <InlineAlert tone="danger">{t(`errors.${state.error}`)}</InlineAlert>
          )}
          <Field
            label={t("signIn.email")}
            hint={t("confirm.againHint")}
            error={wrong ? t("fields.invalidEmail") : undefined}
          >
            {(control) => (
              <Input
                {...control}
                name="email"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                placeholder={t("signIn.emailPlaceholder")}
              />
            )}
          </Field>
          <Button type="submit" variant="secondary" loading={pending}>
            {t("confirm.againButton")}
          </Button>
        </>
      )}
    </form>
  );
}
