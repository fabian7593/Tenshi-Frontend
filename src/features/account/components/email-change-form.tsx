"use client";

import { submitKeeping } from "@/components/ui";
import { useTranslations } from "next-intl";
import { useActionState, useState, useTransition } from "react";
import { Button, Field, InlineAlert, Input, PasswordInput, toast } from "@/components/ui";
import { useHelp } from "@/lib/i18n/use-help";
import type { Profile } from "../dal/profile";
import { cancelEmailChangeAction, changeEmailAction } from "../actions/profile";
import type { AccountState } from "../schemas";
import { FormStatus } from "./form-status";
import { SectionCard } from "./section-card";

/**
 * The email of the account, and its change (`POST /me/email`): the new address plus the current password. The change waits
 * for the link of the new inbox, and until then it can be taken back.
 */
export function EmailChangeForm({ profile }: { profile: Profile }) {
  const t = useTranslations("account.email");
  const help = useHelp("account.help");
  const fields = useTranslations("auth.fields");
  const [state, action, pending] = useActionState<AccountState, FormData>(changeEmailAction, {});
  const [open, setOpen] = useState(false);
  const [canceling, startCancel] = useTransition();
  const waiting = profile.pendingEmail !== "";
  const message = (name: string) => {
    const code = state.fields?.[name];
    if (code === undefined) return undefined;
    return fields(code);
  };
  return (
    <SectionCard title={t("title")} description={t("now", { email: profile.email })}>
      <div className="flex max-w-md flex-col gap-5">
        {waiting ? (
          <div data-testid="pending-email" className="flex flex-col items-start gap-3">
            <InlineAlert tone="info">{t("pending", { email: profile.pendingEmail })}</InlineAlert>
            <Button
              variant="secondary"
              loading={canceling}
              onClick={() => {
                startCancel(async () => {
                  const result = await cancelEmailChangeAction();
                  if (result.ok === true) setOpen(false);
                  toast(
                    result.ok === true
                      ? { title: t("canceled"), tone: "success" }
                      : { title: t("cancelFailed"), tone: "danger" },
                  );
                });
              }}
            >
              {t("cancelChange")}
            </Button>
          </div>
        ) : open ? (
          <form onSubmit={submitKeeping(action)} className="flex flex-col gap-5">
            <FormStatus state={state} />
            <Field
              label={t("newEmail")}
              {...help("newEmail", t("newEmail"))}
              error={message("newEmail")}
              required
            >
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
            <Field
              label={t("currentPassword")}
              {...help("currentPassword", t("currentPassword"))}
              error={message("currentPassword")}
              required
            >
              {(control) => (
                <PasswordInput
                  {...control}
                  name="currentPassword"
                  autoComplete="current-password"
                />
              )}
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="primary" loading={pending}>
                {t("submit")}
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setOpen(false);
                }}
              >
                {t("cancel")}
              </Button>
            </div>
          </form>
        ) : (
          <Button
            variant="secondary"
            className="self-start"
            onClick={() => {
              setOpen(true);
            }}
          >
            {t("change")}
          </Button>
        )}
      </div>
    </SectionCard>
  );
}
