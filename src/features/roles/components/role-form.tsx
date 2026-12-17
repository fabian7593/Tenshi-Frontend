"use client";

import { submitKeeping } from "@/components/ui";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/api-error/use-error-text";
import Link from "@/components/ui/link";
import { useActionState } from "react";
import {
  Button,
  Card,
  CardContent,
  Checkbox,
  Field,
  InlineAlert,
  Input,
  Textarea,
} from "@/components/ui";
import { createRoleAction, updateRoleAction } from "../actions/roles";
import type { Role } from "../dal/roles";
import type { RolesState } from "../schemas";

/** Create a role, or edit the details of one (its code never changes). */
export function RoleForm({ role, canManage }: { role?: Role; canManage: boolean }) {
  const t = useTranslations("roles");
  const errors = useErrorText();
  const [state, action, pending] = useActionState<RolesState, FormData>(
    role === undefined ? createRoleAction : updateRoleAction,
    {},
  );
  const error = (name: string) => {
    const code = state.fields?.[name];
    return code === undefined ? undefined : t(`fields.${code}`);
  };
  const locked = role?.systemKey === "super_admin" || !canManage;
  return (
    <Card>
      <CardContent>
        <form onSubmit={submitKeeping(action)} className="flex max-w-xl flex-col gap-5">
          {state.ok === true ? <InlineAlert tone="success">{t("saved")}</InlineAlert> : null}
          {state.error === undefined ? null : (
            <InlineAlert tone="danger">
              {errors.orElse(state.backend, t(`errors.${state.error}`))}
            </InlineAlert>
          )}
          <Field label={t("form.code")} hint={t("form.codeHint")} error={error("code")}>
            {(control) =>
              role === undefined ? (
                <Input {...control} name="code" autoCapitalize="none" spellCheck={false} />
              ) : (
                <>
                  <Input {...control} value={role.code} readOnly />
                  <input type="hidden" name="code" value={role.code} />
                </>
              )
            }
          </Field>
          <Field label={t("form.name")} error={error("name")}>
            {(control) => (
              <Input {...control} name="name" readOnly={locked} defaultValue={role?.name} />
            )}
          </Field>
          <Field label={t("form.description")} error={error("description")}>
            {(control) => (
              <Textarea
                {...control}
                name="description"
                rows={3}
                readOnly={locked}
                defaultValue={role?.description}
              />
            )}
          </Field>
          <Field label={t("form.level")} hint={t("form.levelHint")} error={error("level")}>
            {(control) => (
              <Input
                {...control}
                name="level"
                type="number"
                min={1}
                max={99}
                readOnly={locked}
                defaultValue={role?.level ?? 10}
              />
            )}
          </Field>
          <fieldset className="m-0 flex flex-col border-0 p-0">
            <legend className="sr-only">{t("form.options")}</legend>
            <Checkbox
              name="isPublic"
              label={t("form.isPublic")}
              hint={t("form.isPublicHint")}
              disabled={locked}
              defaultChecked={role?.isPublic}
            />
            <Checkbox
              name="isDefault"
              label={t("form.isDefault")}
              hint={t("form.isDefaultHint")}
              disabled={locked}
              defaultChecked={role?.isDefault}
            />
            <Checkbox
              name="isOrgAssignable"
              label={t("form.isOrgAssignable")}
              hint={t("form.isOrgAssignableHint")}
              disabled={locked}
              defaultChecked={role?.isOrgAssignable}
            />
          </fieldset>
          <div className="flex gap-2">
            {locked ? null : (
              <Button type="submit" variant="primary" loading={pending}>
                {role === undefined ? t("form.create") : t("form.save")}
              </Button>
            )}
            <Button asChild variant="ghost">
              <Link href="/platform/roles">{t("form.back")}</Link>
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
