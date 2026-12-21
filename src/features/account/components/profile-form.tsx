"use client";

import { submitKeeping } from "@/components/ui";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { Button, Field, Fold, Input, PhoneInput } from "@/components/ui";
import { useHelp } from "@/lib/i18n/use-help";
import type { Profile } from "../dal/profile";
import { saveProfileAction } from "../actions/profile";
import type { AccountState } from "../schemas";
import { FormStatus } from "./form-status";
import { SectionCard } from "./section-card";

/**
 * The profile (`PUT /me/profile`): any role edits its own name, phone and picture. The email changes in its own card (it
 * needs the password) and the language in Preferences (it applies at once), so neither is here twice.
 */
export function ProfileForm({ profile }: { profile: Profile }) {
  const t = useTranslations("account");
  const help = useHelp("account.help");
  const fields = useTranslations("auth.fields");
  const [state, action, pending] = useActionState<AccountState, FormData>(saveProfileAction, {});
  const message = (name: string) => {
    const code = state.fields?.[name];
    return code === undefined ? undefined : fields(code);
  };
  return (
    <SectionCard title={t("profile.title")} description={t("profile.description")}>
      <form onSubmit={submitKeeping(action)} className="flex flex-col gap-5">
        <FormStatus state={state} success={t("status.saved")} />
        <div className="grid gap-5 md:grid-cols-2">
          <Field
            label={t("profile.firstName")}
            {...help("firstName", t("profile.firstName"))}
            error={message("firstName")}
            required
          >
            {(control) => (
              <Input
                {...control}
                name="firstName"
                autoComplete="given-name"
                defaultValue={profile.firstName}
              />
            )}
          </Field>
          <Field label={t("profile.lastName")} error={message("lastName")} required>
            {(control) => (
              <Input
                {...control}
                name="lastName"
                autoComplete="family-name"
                defaultValue={profile.lastName}
              />
            )}
          </Field>
          <Field
            label={t("profile.phone")}
            {...help("phone", t("profile.phone"))}
            error={message("phone")}
          >
            {(control) => (
              <PhoneInput
                {...control}
                name="phone"
                label={t("profile.phone")}
                defaultValue={profile.phone}
              />
            )}
          </Field>
          {profile.userName === "" ? null : (
            <Field
              label={t("profile.userName")}
              {...help("userName", t("profile.userName"))}
              hint={t("profile.userNameHint")}
            >
              {(control) => <Input {...control} readOnly value={profile.userName} />}
            </Field>
          )}
        </div>
        <Fold title={t("profile.more")} defaultOpen={state.fields?.avatarUrl !== undefined}>
          <Field
            label={t("profile.avatarUrl")}
            {...help("avatarUrl", t("profile.avatarUrl"))}
            hint={t("profile.avatarUrlHint")}
            error={message("avatarUrl")}
          >
            {(control) => (
              <Input
                {...control}
                name="avatarUrl"
                inputMode="url"
                autoComplete="off"
                defaultValue={profile.avatarUrl}
              />
            )}
          </Field>
        </Fold>
        <Button type="submit" variant="primary" loading={pending} className="self-start">
          {t("profile.save")}
        </Button>
      </form>
    </SectionCard>
  );
}
