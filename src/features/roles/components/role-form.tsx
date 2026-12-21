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
  Checkbox,
  Field,
  Fold,
  InlineAlert,
  Input,
  Select,
  Textarea,
} from "@/components/ui";
import { createRoleAction, updateRoleAction } from "../actions/roles";
import type { Role } from "../dal/roles";
import type { Position } from "../level-rules";
import type { RolesState } from "../schemas";

/**
 * Create a role, or edit the details of one. Nobody types its code (it comes from the name and never changes) nor its
 * level: the person picks the role it goes under.
 */
export function RoleForm({
  role,
  canManage,
  positions,
  superAdmin,
  companies,
}: {
  role?: Role;
  canManage: boolean;
  /** The places the role can have (`positionsOf`), the highest first. */
  positions: readonly Position[];
  /** Only the super admin says which roles the companies may give. */
  superAdmin: boolean;
  /** The app has companies (multi-tenant). */
  companies: boolean;
}) {
  const t = useTranslations("roles");
  const help = useHelp("roles.help");
  const errors = useErrorText();
  const [state, action, pending] = useActionState<RolesState, FormData>(
    role === undefined ? createRoleAction : updateRoleAction,
    {},
  );
  const [level, setLevel] = useState(
    String(role?.level ?? positions.at(-2)?.level ?? positions[0]?.level ?? 10),
  );
  const error = (name: string) => {
    const code = state.fields?.[name];
    return code === undefined ? undefined : t(`fields.${code}`);
  };
  const locked = role?.systemKey === "super_admin" || !canManage;
  // The roles Tenshi ships keep their place: the rest of the app counts on it
  const canMove =
    !locked && (role === undefined || role.systemKey === null) && positions.length > 0;
  const place = (position: Position) =>
    position.above === null
      ? t("form.placeTop", { below: position.below ?? "" })
      : position.below === null
        ? t("form.placeBottom", { above: position.above })
        : t("form.placeBetween", { above: position.above, below: position.below });
  const more = (
    <fieldset className="m-0 flex flex-col border-0 px-4 pb-4">
      <legend className="sr-only">{t("form.options")}</legend>
      <Checkbox
        name="isDefault"
        label={t("form.isDefault")}
        hint={t("form.isDefaultHint")}
        disabled={locked}
        defaultChecked={role?.isDefault}
      />
      <Checkbox
        name="isPublic"
        label={t("form.isPublic")}
        hint={t("form.isPublicHint")}
        disabled={locked}
        defaultChecked={role?.isPublic}
      />
      {companies && superAdmin ? (
        <>
          <input type="hidden" name="marksCompanies" value="on" />
          <Checkbox
            name="isOrgAssignable"
            label={t("form.isOrgAssignable")}
            hint={t("form.isOrgAssignableHint")}
            disabled={locked}
            defaultChecked={role?.isOrgAssignable}
          />
        </>
      ) : null}
    </fieldset>
  );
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
          {role === undefined ? null : <input type="hidden" name="code" value={role.code} />}
          <Field
            label={t("form.name")}
            {...help("name", t("form.name"))}
            error={error("name")}
            required
          >
            {(control) => (
              <Input {...control} name="name" readOnly={locked} defaultValue={role?.name} />
            )}
          </Field>
          <Field
            label={t("form.description")}
            {...help("description", t("form.description"))}
            error={error("description")}
          >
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
          <input type="hidden" name="level" value={level} />
          {canMove ? (
            <Field
              label={t("form.level")}
              {...help("level", t("form.level"))}
              hint={t("form.levelHint")}
              error={error("level")}
            >
              {(control) => (
                <Select
                  id={control.id}
                  label={t("form.level")}
                  value={level}
                  onValueChange={setLevel}
                  // A place is said with the names of two roles: on a phone it takes two lines, never cut
                  className="h-auto min-h-[46px] py-2 [&>span:first-child]:whitespace-normal"
                  options={positions.map((position) => ({
                    value: String(position.level),
                    label: place(position),
                  }))}
                />
              )}
            </Field>
          ) : null}
          {locked && role?.systemKey === "super_admin" ? null : (
            <Fold title={t("form.more")} bodyClassName="p-0">
              {more}
            </Fold>
          )}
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
