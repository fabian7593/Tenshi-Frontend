"use client";

import { submitKeeping } from "@/components/ui";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { Button, Field, Input, Select } from "@/components/ui";
import type { Profile } from "../dal/profile";
import { saveProfileAction } from "../actions/profile";
import type { AccountState } from "../schemas";
import { FormStatus } from "./form-status";
import { SectionCard } from "./section-card";

/** The profile (`PUT /me/profile`): any role edits its own name, phone, language and picture; email and user name show. */
export function ProfileForm({
  profile,
  locales,
}: {
  profile: Profile;
  locales: readonly string[];
}) {
  const t = useTranslations("account");
  const shell = useTranslations("shell");
  const fields = useTranslations("auth.fields");
  const [state, action, pending] = useActionState<AccountState, FormData>(saveProfileAction, {});
  const [language, setLanguage] = useState(profile.language);
  const message = (name: string) => {
    const code = state.fields?.[name];
    return code === undefined ? undefined : fields(code);
  };
  // A language the interface does not translate (for example "pt") stays selectable so saving does not change it
  const values =
    profile.language === "" || locales.includes(profile.language)
      ? locales
      : [...locales, profile.language];
  return (
    <SectionCard title={t("profile.title")} description={t("profile.description")}>
      <form onSubmit={submitKeeping(action)} className="flex flex-col gap-5">
        <FormStatus state={state} success={t("status.saved")} />
        <div className="grid gap-5 md:grid-cols-2">
          <Field label={t("profile.firstName")} error={message("firstName")}>
            {(control) => (
              <Input
                {...control}
                name="firstName"
                autoComplete="given-name"
                defaultValue={profile.firstName}
              />
            )}
          </Field>
          <Field label={t("profile.lastName")} error={message("lastName")}>
            {(control) => (
              <Input
                {...control}
                name="lastName"
                autoComplete="family-name"
                defaultValue={profile.lastName}
              />
            )}
          </Field>
          <Field label={t("profile.email")} hint={t("profile.emailHint")}>
            {(control) => <Input {...control} type="email" readOnly value={profile.email} />}
          </Field>
          <Field label={t("profile.userName")} hint={t("profile.userNameHint")}>
            {(control) => <Input {...control} readOnly value={profile.userName} />}
          </Field>
          <Field label={t("profile.phone")} error={message("phone")}>
            {(control) => (
              <Input
                {...control}
                name="phone"
                type="tel"
                autoComplete="tel"
                defaultValue={profile.phone}
              />
            )}
          </Field>
          <Field label={t("profile.language")} error={message("language")}>
            {(control) => (
              <Select
                id={control.id}
                name="language"
                label={t("profile.language")}
                value={language}
                options={values.map((value) => ({
                  value,
                  label: locales.includes(value) ? shell(`languages.${value}`) : value,
                }))}
                onValueChange={setLanguage}
              />
            )}
          </Field>
        </div>
        <Field
          label={t("profile.avatarUrl")}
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
        <Button type="submit" variant="primary" loading={pending} className="self-start">
          {t("profile.save")}
        </Button>
      </form>
    </SectionCard>
  );
}
