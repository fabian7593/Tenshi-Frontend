"use client";

import { submitKeeping } from "@/components/ui";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { useHelp } from "@/lib/i18n/use-help";
import Link from "@/components/ui/link";
import { useActionState, useState } from "react";
import {
  Button,
  Card,
  CardContent,
  Field,
  Fold,
  InlineAlert,
  Input,
  PasswordChecklist,
  PasswordInput,
  Select,
  useRuleMessages,
} from "@/components/ui";
import type { PasswordPolicy } from "@/lib/validation";
import { languageName } from "@/lib/i18n/languages";
import { createUserAction, updateUserAction } from "../actions/users";
import type { RoleOption, UserRow } from "../dal/users";
import { USER_STATUSES, type UsersState } from "../schemas";

function Notice({ state, saved }: { state: UsersState; saved?: string }) {
  const t = useTranslations("users.errors");
  const errors = useErrorText();
  if (state.ok === true && saved !== undefined)
    return <InlineAlert tone="success">{saved}</InlineAlert>;
  if (state.error === undefined) return null;
  return <InlineAlert tone="danger">{errors.orElse(state.backend, t(state.error))}</InlineAlert>;
}

/** The role a new account starts with: the ordinary one, else the lowest the person may give (never the top one). */
const startingRole = (roles: readonly RoleOption[]): string =>
  (roles.find((role) => role.isDefault) ?? [...roles].sort((a, b) => a.level - b.level)[0])?.code ??
  "";

/**
 * Create a user (`user` undefined) or edit one. The role of an existing user changes in its own card. Whoever creates
 * an account never has to invent a password: the person chooses theirs with the link of the email.
 */
export function UserForm({
  user,
  roles,
  canEdit = true,
  policy,
  language,
}: {
  user?: UserRow;
  /** The roles the person may give. */
  roles: readonly RoleOption[];
  canEdit?: boolean;
  policy?: PasswordPolicy;
  /** A new account: the languages it may have, starting with the one of whoever creates it. */
  language?: { preset: string; options: readonly string[] };
}) {
  const t = useTranslations("users");
  const help = useHelp("users.help");
  const fields = useTranslations("auth.fields");
  const [state, action, pending] = useActionState<UsersState, FormData>(
    user === undefined ? createUserAction : updateUserAction,
    {},
  );
  const [password, setPassword] = useState("");
  const [role, setRole] = useState(user?.roleCode ?? startingRole(roles));
  const [status, setStatus] = useState(user?.status ?? "active");
  const [chosen, setChosen] = useState(language?.preset ?? "");
  const ruleText = useRuleMessages();
  const error = (name: string) => {
    const code = state.fields?.[name];
    if (code === undefined) return undefined;
    return name === "password" ? (ruleText(state.passwordRules) ?? fields(code)) : fields(code);
  };
  const readOnly = !canEdit;
  const about = roles.find((item) => item.code === role)?.description ?? "";
  // Only what an administrator decides: active or not. The state it has now stays in the list
  const statuses = USER_STATUSES.filter(
    (value) => value === "active" || value === "suspended" || value === user?.status,
  );
  return (
    <Card>
      <CardContent>
        <form onSubmit={submitKeeping(action)} className="flex max-w-xl flex-col gap-5">
          <Notice state={state} saved={t("saved")} />
          {user === undefined ? null : <input type="hidden" name="id" value={user.id} />}
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              label={t("form.firstName")}
              {...help("firstName", t("form.firstName"))}
              error={error("firstName")}
              required
            >
              {(control) => (
                <Input
                  {...control}
                  name="firstName"
                  readOnly={readOnly}
                  defaultValue={user?.firstName}
                />
              )}
            </Field>
            <Field label={t("form.lastName")} error={error("lastName")} required>
              {(control) => (
                <Input
                  {...control}
                  name="lastName"
                  readOnly={readOnly}
                  defaultValue={user?.lastName}
                />
              )}
            </Field>
          </div>
          <Field
            label={t("form.email")}
            {...help(user === undefined ? "email" : "emailEdit", t("form.email"))}
            error={error("email")}
            required
          >
            {(control) => (
              <Input
                {...control}
                name="email"
                type="email"
                autoCapitalize="none"
                readOnly={readOnly}
                defaultValue={user?.email}
              />
            )}
          </Field>
          {user === undefined ? (
            <>
              <Field
                label={t("form.role")}
                {...help("role", t("form.role"))}
                hint={about === "" ? undefined : about}
                error={error("roleCode")}
                required
              >
                {(control) => (
                  <Select
                    id={control.id}
                    label={t("form.role")}
                    name="roleCode"
                    value={role}
                    onValueChange={setRole}
                    options={roles.map((item) => ({ value: item.code, label: item.name }))}
                  />
                )}
              </Field>
              {language === undefined ? null : language.options.length < 2 ? (
                <input type="hidden" name="language" value={chosen} />
              ) : (
                <Field
                  label={t("form.language")}
                  {...help("language", t("form.language"))}
                  error={error("language")}
                >
                  {(control) => (
                    <Select
                      id={control.id}
                      label={t("form.language")}
                      name="language"
                      value={chosen}
                      onValueChange={setChosen}
                      options={language.options.map((value) => ({
                        value,
                        label: languageName(value),
                      }))}
                    />
                  )}
                </Field>
              )}
              <InlineAlert tone="info">{t("form.emailTells")}</InlineAlert>
              <Fold
                title={t("form.more")}
                defaultOpen={state.fields?.password !== undefined}
                bodyClassName="flex flex-col gap-3"
              >
                <Field
                  label={t("form.password")}
                  {...help("password", t("form.password"))}
                  error={error("password")}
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
                {password === "" ? null : <PasswordChecklist password={password} policy={policy} />}
              </Fold>
            </>
          ) : (
            <>
              <input type="hidden" name="roleCode" value={role} />
              <Field
                label={t("form.status")}
                {...help("status", t("form.status"))}
                hint={t(
                  `statusHint.${USER_STATUSES.find((value) => value === status) ?? "active"}`,
                )}
              >
                {(control) => (
                  <Select
                    id={control.id}
                    label={t("form.status")}
                    name="status"
                    value={status}
                    disabled={readOnly}
                    onValueChange={setStatus}
                    options={statuses.map((value) => ({ value, label: t(`status.${value}`) }))}
                  />
                )}
              </Field>
            </>
          )}
          <div className="flex flex-wrap gap-2">
            {readOnly ? null : (
              <Button type="submit" variant="primary" loading={pending}>
                {user === undefined ? t("form.create") : t("form.save")}
              </Button>
            )}
            <Button asChild variant="ghost">
              <Link href="/platform/users">{t("form.back")}</Link>
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
