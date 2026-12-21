import { Plus, ShieldCheck } from "lucide-react";
import Link from "@/components/ui/link";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Button, EmptyState, ErrorState, LoadError, PageHeader } from "@/components/ui";
import { NoAccess, pageCrumbs } from "@/features/home";
import { RoleEditor } from "./components/role-editor";
import { RolesLadder, type LadderRow } from "./components/roles-ladder";
import { getCompanyRole, listCompanyRoles, listGrantable } from "./dal/roles";
import { OrgFrame, openOrgPage } from "./org-pages";
import {
  canCreateRole,
  canEditRole,
  groupPermissions,
  isOwnRole,
  ladderOf,
  levelRange,
  readCode,
} from "./roles-rules";

/**
 * `/org/roles`: the roles of the company as a ladder, highest level first, with "New role". For whoever holds
 * `organization.role_manage`, in an app where each company edits its roles. The list holds only what the person may
 * see: the roles below their level and their own.
 */
export async function RolesPage() {
  const { access } = await openOrgPage("/org/roles", true);
  if (access === null) return <NoAccess />;
  const { session, context } = access;
  const [list, t] = await Promise.all([
    listCompanyRoles(session),
    getTranslations("organizations.roles"),
  ]);
  const roles = list.ok ? ladderOf(list.value) : [];
  const rows: LadderRow[] = roles.map((role) => ({
    role,
    isYours: isOwnRole(role, context),
    canEdit: canEditRole(role, context),
  }));
  const people = roles.reduce((sum, role) => sum + role.membersCount, 0);
  return (
    <OrgFrame href="/org/roles" context={context}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {list.ok ? t("summaryLine", { roles: roles.length, people }) : ""}
        </p>
        {canCreateRole(context.role.level) ? (
          <Button asChild variant="primary">
            <Link href="/org/roles/new">
              <Plus aria-hidden="true" />
              {t("new")}
            </Link>
          </Button>
        ) : null}
      </div>
      {!list.ok ? (
        <LoadError />
      ) : rows.length === 0 ? (
        <EmptyState icon={ShieldCheck} title={t("empty.title")} description={t("empty.body")} />
      ) : (
        <RolesLadder rows={rows} />
      )}
      {list.ok ? <p className="text-[13px] text-muted">{t("hint")}</p> : null}
    </OrgFrame>
  );
}

/**
 * `/org/roles/new` and `/org/roles/[code]`: the editor as a full page. A role the person may not see (at their level or
 * above) answers `404` in the backend and here; their own role and the ones that are fixed have no editor.
 */
export async function RoleEditorPage({ code }: { code: string | null }) {
  const { access } = await openOrgPage("/org/roles", true);
  if (access === null) return <NoAccess />;
  const { session, context } = access;
  const known = code === null ? null : readCode(code);
  if (code !== null && known === null) notFound();
  const [detail, catalog, list, locale, t] = await Promise.all([
    known === null ? null : getCompanyRole(session, known),
    listGrantable(session),
    listCompanyRoles(session),
    getLocale(),
    getTranslations("organizations.roles"),
  ]);
  if (detail !== null && !detail.ok) {
    if (detail.error.kind === "http" && detail.error.status === 404) notFound();
    return <LoadError />;
  }
  const role = detail === null ? null : detail.value;
  if (role !== null && !canEditRole(role, context)) notFound();
  if (role === null && !canCreateRole(context.role.level)) notFound();
  const title = role === null ? t("editor.newTitle") : role.name;
  return (
    <>
      <PageHeader
        title={title}
        description={
          role === null
            ? t("editor.newBody", { company: context.organization?.name ?? "" })
            : t(`editor.kind.${role.kind}`, { company: context.organization?.name ?? "" })
        }
        crumbs={await pageCrumbs("/org/roles", role === null ? t("editor.newTitle") : role.name)}
      />
      {catalog.ok && list.ok ? (
        <RoleEditor
          role={role}
          roles={list.value}
          groups={groupPermissions(catalog.value, locale)}
          levels={levelRange(context.role.level)}
        />
      ) : (
        <ErrorState
          title={t("editor.catalogFailedTitle")}
          description={t("editor.catalogFailedBody")}
        />
      )}
    </>
  );
}
