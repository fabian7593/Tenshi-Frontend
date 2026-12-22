"use client";

import { Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle, Select, Switch } from "@/components/ui";
import {
  defaultScope,
  humanizeCode,
  switchState,
  type PermissionGroup,
  type PermissionView,
  type Scope,
} from "../roles-rules";

/**
 * The permissions of a role grouped by module, one switch each. A switch the person cannot give is off and says why;
 * a permission that can be limited to "their own rows" lets them pick that or "everything".
 */
export function RolePermissions({
  groups,
  chosen,
  onChange,
  readOnly,
}: {
  groups: readonly PermissionGroup[];
  chosen: ReadonlyMap<string, Scope>;
  /** `null` turns the permission off. */
  onChange: (key: string, scope: Scope | null) => void;
  readOnly?: boolean;
}) {
  const t = useTranslations("organizations.roles.permissions");
  const modules = useTranslations("modules.names");
  // The name every module already has in the app; inside a company "Companies" reads better as "Company"
  const moduleName = (module: string) =>
    t.has(`modules.${module}`)
      ? t(`modules.${module}`)
      : modules.has(`${module}.title`)
        ? modules(`${module}.title`)
        : humanizeCode(module);
  const count = (items: readonly PermissionView[]) =>
    items.filter((item) => chosen.has(item.key)).length;
  return (
    <div className="flex flex-col gap-4" data-testid="permissions">
      {groups.length === 0 ? (
        <p className="text-sm text-muted">{t("none")}</p>
      ) : (
        groups.map((group) => (
          <Card key={group.module} data-testid={`group-${group.module}`}>
            <CardHeader className="flex-row items-center justify-between gap-3 pb-3">
              <CardTitle className="text-base">{moduleName(group.module)}</CardTitle>
              <span className="text-[13px] text-muted">
                {t("count", { on: count(group.items), total: group.items.length })}
              </span>
            </CardHeader>
            <CardContent className="flex flex-col divide-y divide-border p-0">
              {group.items.map((item) => (
                <PermissionRow
                  key={item.key}
                  item={item}
                  chosen={chosen}
                  onChange={onChange}
                  readOnly={readOnly === true}
                />
              ))}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}

function PermissionRow({
  item,
  chosen,
  onChange,
  readOnly,
}: {
  item: PermissionView;
  chosen: ReadonlyMap<string, Scope>;
  onChange: (key: string, scope: Scope | null) => void;
  readOnly: boolean;
}) {
  const t = useTranslations("organizations.roles.permissions");
  const state = switchState(item, chosen, item.key);
  const locked = state.disabled || readOnly;
  const scopeLocked = state.scopeLocked || readOnly;
  // "Everything" is not offered to a person who can only give "their own rows" (unless the role already has it)
  const scopes: Scope[] = state.canChooseAll || state.scope === "all" ? ["all", "own"] : ["own"];
  const scope = state.on ? state.scope : null;
  const scoped = scope !== null;
  // The switch sits beside the text; on a phone the choice of "everything" or "their own" goes under the text, so that
  // the text keeps the width of the row instead of a column of two or three words
  return (
    <div
      className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-2 px-5 py-3.5"
      data-testid={`permission-${item.key}`}
    >
      <div className={`flex min-w-0 flex-col gap-0.5${scoped ? " sm:row-span-2" : ""}`}>
        <span className="text-sm font-semibold">{item.name}</span>
        {item.description === null ? null : (
          <span className="text-[13px] text-muted">{item.description}</span>
        )}
        {state.reason === null ? null : (
          <span className="mt-1 flex items-center gap-1.5 text-[13px] text-muted">
            <Lock className="size-3.5 shrink-0" aria-hidden="true" />
            {t(`reason.${state.reason}`)}
          </span>
        )}
      </div>
      <div className="justify-self-end">
        <Switch
          label={item.name}
          checked={state.on}
          disabled={locked}
          onCheckedChange={(next) => {
            onChange(item.key, next ? defaultScope(item) : null);
          }}
        />
      </div>
      {scope !== null ? (
        <div
          className="col-span-2 sm:col-span-1 sm:col-start-2 sm:min-w-44"
          data-testid="permission-scope"
        >
          <Select
            label={t("scopeOf", { name: item.name })}
            value={scope}
            disabled={scopeLocked}
            onValueChange={(value) => {
              onChange(item.key, value === "own" ? "own" : "all");
            }}
            options={scopes.map((scope) => ({ value: scope, label: t(`scope.${scope}`) }))}
          />
        </div>
      ) : null}
    </div>
  );
}
