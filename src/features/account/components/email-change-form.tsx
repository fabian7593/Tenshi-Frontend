"use client";

import { submitKeeping } from "@/components/ui";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button, Field, InlineAlert, Input, PasswordInput } from "@/components/ui";
import type { Profile } from "../dal/profile";
import { changeEmailAction } from "../actions/profile";
import type { AccountState } from "../schemas";
import { FormStatus } from "./form-status";
import { SectionCard } from "./section-card";

/** Change of email (`POST /me/email`): new address plus the current password; the change waits for the link of the new inbox. */
export function EmailChangeForm({ profile }: { profile: Profile }) {
  const t = useTranslations("account.email");
  const fields = useTranslations("auth.fields");
  const [state, action, pending] = useActionState<AccountState, FormData>(changeEmailAction, {});
  const message = (name: string) => {
    const code = state.fields?.[name];
    if (code === undefined) return undefined;
    return fields(code);
  };
  return (
    <SectionCard title={t("title")} description={t("description")}>
      <div className="flex max-w-md flex-col gap-5">
        {profile.pendingEmail === "" ? null : (
          <div data-testid="pending-email">
            <InlineAlert tone="info">{t("pending", { email: profile.pendingEmail })}</InlineAlert>
          </div>
        )}
        <form
          key={state.ok === true ? "sent" : "editing"}
          onSubmit={submitKeeping(action)}
          className="flex flex-col gap-5"
        >
          <FormStatus state={state} success={t("sent")} />
          <Field label={t("newEmail")} error={message("newEmail")}>
            {(control) => (
              <Input
                {...control}
                name="newEmail"
                type="email"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
              />
            )}
          </Field>
          <Field label={t("currentPassword")} error={message("currentPassword")}>
            {(control) => (
              <PasswordInput {...control} name="currentPassword" autoComplete="current-password" />
            )}
          </Field>
          <Button type="submit" variant="primary" loading={pending} className="self-start">
            {t("submit")}
          </Button>
        </form>
      </div>
    </SectionCard>
  );
}
