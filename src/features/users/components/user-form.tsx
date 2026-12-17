"use client";

import { submitKeeping } from "@/components/ui";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/api-error/use-error-text";
import Link from "@/components/ui/link";
import { useActionState, useState } from "react";
import {
  Button,
  Card,
  CardContent,
  Field,
  InlineAlert,
  Input,
  PasswordChecklist,
  PasswordInput,
  Select,
  useRuleMessages,
} from "@/components/ui";
import type { PasswordPolicy } from "@/lib/validation";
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

/** Create a user (`user` undefined) or edit one. The role of an existing user changes in its own card. */
export function UserForm({
  user,
  roles,
  canEdit = true,
  policy,
}: {
  user?: UserRow;
  roles: readonly RoleOption[];
  canEdit?: boolean;
  policy?: PasswordPolicy;
}) {
  const t = useTranslations("users");
  const fields = useTranslations("auth.fields");
  const [state, action, pending] = useActionState<UsersState, FormData>(
    user === undefined ? createUserAction : updateUserAction,
    {},
  );
  const [password, setPassword] = useState("");
  const [role, setRole] = useState(user?.roleCode ?? roles[0]?.code ?? "");
  const [status, setStatus] = useState(user?.status ?? "active");
  const ruleText = useRuleMessages();
  const error = (name: string) => {
    const code = state.fields?.[name];
    if (code === undefined) return undefined;
    return name === "password" ? (ruleText(state.passwordRules) ?? fields(code)) : fields(code);
  };
  const readOnly = !canEdit;
  return (
    <Card>
      <CardContent>
        <form onSubmit={submitKeeping(action)} className="flex max-w-xl flex-col gap-5">
          <Notice state={state} saved={t("saved")} />
          {user === undefined ? null : <input type="hidden" name="id" value={user.id} />}
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label={t("form.firstName")} error={error("firstName")}>
              {(control) => (
                <Input
                  {...control}
                  name="firstName"
                  readOnly={readOnly}
                  defaultValue={user?.firstName}
                />
              )}
            </Field>
            <Field label={t("form.lastName")} error={error("lastName")}>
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
          <Field label={t("form.email")} error={error("email")}>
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
              <Field label={t("form.role")} error={error("roleCode")}>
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
              <Field label={t("form.password")} error={error("password")}>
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
            </>
          ) : (
            <>
              <input type="hidden" name="roleCode" value={role} />
              <Field label={t("form.status")}>
                {(control) => (
                  <Select
                    id={control.id}
                    label={t("form.status")}
                    name="status"
                    value={status}
                    disabled={readOnly}
                    onValueChange={setStatus}
                    options={USER_STATUSES.map((value) => ({ value, label: t(`status.${value}`) }))}
                  />
                )}
              </Field>
            </>
          )}
          <div className="flex gap-2">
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
