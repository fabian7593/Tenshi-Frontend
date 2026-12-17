"use client";

import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Button,
  Card,
  CardContent,
  Field,
  InlineAlert,
  Input,
  Textarea,
  toast,
} from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { deleteRoleAction, resetRoleAction, saveRoleAction } from "../actions/roles";
import {
  ROLE_DESCRIPTION_MAX,
  ROLE_NAME_MAX,
  grantMap,
  grantsToSend,
  humanizeCode,
  type CompanyRole,
  type Grant,
  type PermissionGroup,
  type Scope,
} from "../roles-rules";
import { DeleteRoleDialog, ResetRoleDialog } from "./role-dialogs";
import { RolePermissions } from "./role-permissions";
import { useSupportBlock } from "./support-mode";

type Open = "reset" | "delete" | null;

/**
 * The editor of a role, a full page: name, description, level, and the permissions by module. A new role and one of the
 * company's own can change their level; a template (the first save makes this company's copy) and a copy keep the level
 * of their template. The save bar stays at the bottom, also on a phone.
 */
export function RoleEditor({
  role,
  groups,
  levels,
}: {
  /** `null`: a new role. */
  role: CompanyRole | null;
  groups: readonly PermissionGroup[];
  levels: { min: number; max: number };
}) {
  const t = useTranslations("organizations.roles.editor");
  const errors = useErrorText();
  const router = useRouter();
  const initial: Grant[] = role?.permissions ?? [];
  const listed = new Set(groups.flatMap((group) => group.items.map((item) => item.key)));
  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [level, setLevel] = useState(role?.level ?? Math.min(levels.max, Math.max(levels.min, 20)));
  const [chosen, setChosen] = useState<ReadonlyMap<string, Scope>>(() => grantMap(initial));
  const [failure, setFailure] = useState<ErrorView | undefined>(undefined);
  const [open, setOpen] = useState<Open>(null);
  const [dialogError, setDialogError] = useState<string | undefined>(undefined);
  const [pending, startTransition] = useTransition();
  const supportBlock = useSupportBlock("organization.role_manage");

  const kind = role?.kind ?? "own";
  const levelFree = kind === "own";
  const issue = (field: string) => failure?.issues?.find((item) => item.field === field);
  const nameIssue = issue("name");
  const levelIssue = issue("level");
  const descriptionIssue = issue("description");
  const notice =
    failure !== undefined &&
    nameIssue === undefined &&
    levelIssue === undefined &&
    descriptionIssue === undefined
      ? errors.text(failure)
      : undefined;

  const change = (key: string, scope: Scope | null) => {
    const next = new Map(chosen);
    if (scope === null) next.delete(key);
    else next.set(key, scope);
    setChosen(next);
  };
  const close = () => {
    setOpen(null);
    setDialogError(undefined);
  };
  const done = (message: string) => {
    toast({ title: message, tone: "success" });
    router.push("/org/roles");
  };

  const save = () => {
    setFailure(undefined);
    startTransition(async () => {
      const result = await saveRoleAction({
        code: role?.code ?? null,
        name,
        description,
        level: levelFree ? level : null,
        permissions: grantsToSend(chosen, initial, listed),
      });
      if (result.ok === true) done(role === null ? t("created") : t("saved"));
      else setFailure(result.view ?? { kind: "unavailable" });
    });
  };
  const reset = () => {
    if (role === null) return;
    startTransition(async () => {
      const result = await resetRoleAction(role.code);
      if (result.ok === true) done(t("resetDone"));
      else setDialogError(errors.text(result.view));
    });
  };
  const remove = (typed: string) => {
    if (role === null) return;
    startTransition(async () => {
      const result = await deleteRoleAction(role.code, typed);
      if (result.ok === true) {
        done(t("deleteDone"));
        return;
      }
      // The people who still hold it are counted by the web's own text, in numbers the person understands
      setDialogError(
        result.view?.reason === "role_in_use"
          ? t("inUse", { count: role.membersCount })
          : errors.text(result.view),
      );
    });
  };

  return (
    <div className="flex flex-col gap-5" data-testid="role-editor">
      {kind === "template" ? (
        <InlineAlert tone="info">
          <span data-testid="template-notice">{t("templateNotice")}</span>
        </InlineAlert>
      ) : null}
      {notice === undefined ? null : <InlineAlert tone="danger">{notice}</InlineAlert>}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)]">
        <Card>
          <CardContent className="flex flex-col gap-4">
            <Field
              label={t("name")}
              required
              error={nameIssue === undefined ? undefined : errors.issueText(nameIssue, t("name"))}
            >
              {(control) => (
                <Input
                  {...control}
                  name="name"
                  value={name}
                  maxLength={ROLE_NAME_MAX}
                  autoComplete="off"
                  onChange={(event) => {
                    setName(event.target.value);
                  }}
                />
              )}
            </Field>
            <Field
              label={t("description")}
              error={
                descriptionIssue === undefined
                  ? undefined
                  : errors.issueText(descriptionIssue, t("description"))
              }
            >
              {(control) => (
                <Textarea
                  {...control}
                  name="description"
                  rows={3}
                  value={description}
                  maxLength={ROLE_DESCRIPTION_MAX}
                  onChange={(event) => {
                    setDescription(event.target.value);
                  }}
                />
              )}
            </Field>
            {levelFree ? (
              <Field
                label={t("level")}
                hint={t("levelHint", { min: levels.min, max: levels.max })}
                error={
                  levelIssue === undefined ? undefined : errors.issueText(levelIssue, t("level"))
                }
              >
                {(control) => (
                  <div className="flex items-center gap-3">
                    <input
                      {...control}
                      type="range"
                      name="level"
                      min={levels.min}
                      max={levels.max}
                      value={level}
                      aria-valuetext={String(level)}
                      className="h-11 min-w-0 flex-1 accent-[var(--accent)]"
                      onChange={(event) => {
                        setLevel(Number(event.target.value));
                      }}
                    />
                    <output
                      className="w-10 text-end text-base font-semibold tabular-nums"
                      data-testid="level-value"
                    >
                      {level}
                    </output>
                  </div>
                )}
              </Field>
            ) : (
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-semibold">{t("level")}</span>
                <InlineAlert tone="info">
                  <span data-testid="level-fixed">
                    {t("levelFixed", { level: role?.level ?? 0 })}
                  </span>
                </InlineAlert>
              </div>
            )}
            {role !== null && kind === "customized" ? (
              <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
                <span className="min-w-0 flex-1 text-[13px] text-muted" data-testid="based-on">
                  {t("basedOn", {
                    name: humanizeCode(role.basedOn ?? role.code),
                    count: role.membersCount,
                  })}
                </span>
                <Button
                  variant="secondary"
                  disabled={supportBlock !== null}
                  title={supportBlock ?? undefined}
                  onClick={() => {
                    setOpen("reset");
                  }}
                >
                  {t("reset")}
                </Button>
              </div>
            ) : null}
            {role !== null && kind === "own" ? (
              <div className="flex flex-col gap-2 border-t border-border pt-4">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="min-w-0 flex-1 text-[13px] text-muted">
                    {role.membersCount === 0
                      ? t("nobodyHasIt")
                      : t("peopleHaveIt", { count: role.membersCount })}
                  </span>
                  <Button
                    variant="danger"
                    disabled={role.membersCount > 0 || supportBlock !== null}
                    title={supportBlock ?? undefined}
                    onClick={() => {
                      setOpen("delete");
                    }}
                  >
                    {t("delete")}
                  </Button>
                </div>
                {role.membersCount > 0 ? (
                  <p className="text-[13px] text-muted" data-testid="delete-blocked">
                    {t("inUse", { count: role.membersCount })}
                  </p>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
        <RolePermissions groups={groups} chosen={chosen} onChange={change} />
      </div>
      <div className="sticky bottom-3 z-20 flex justify-end gap-3 rounded-lg border border-border bg-surface p-3 shadow-card max-md:bottom-20">
        <Button asChild variant="secondary">
          <Link href="/org/roles">{t("cancel")}</Link>
        </Button>
        <Button
          variant="primary"
          loading={pending && open === null}
          disabled={supportBlock !== null}
          title={supportBlock ?? undefined}
          onClick={save}
        >
          {role === null ? t("create") : t("save")}
        </Button>
      </div>
      <ResetRoleDialog
        open={open === "reset"}
        onOpenChange={(next) => {
          if (!next) close();
        }}
        roleName={role?.name ?? ""}
        pending={pending}
        error={dialogError}
        onConfirm={reset}
      />
      <DeleteRoleDialog
        open={open === "delete"}
        onOpenChange={(next) => {
          if (!next) close();
        }}
        roleName={role?.name ?? ""}
        pending={pending}
        error={dialogError}
        onConfirm={remove}
      />
    </div>
  );
}
