import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Fold, InlineAlert, LoadError, PageHeader } from "@/components/ui";
import { can, type SessionContext } from "@/lib/session";
import type { SessionData } from "@/lib/session/payload";
import { parseTableState, toBackendQuery, type SearchParams } from "@/lib/table";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { getRole, listMembers, listPermissionCatalog, listRoles } from "./dal/roles";
import { PermissionsEditor } from "./components/permissions-editor";
import { RoleForm } from "./components/role-form";
import { RoleMembers } from "./components/role-members";
import { RolesTable } from "./components/roles-table";
import { positionsOf, withCurrent, type Position } from "./level-rules";
import { ROLES_TABLE, ROLE_CODE } from "./schemas";

/** With companies, their admin and owner are roles of the people inside: they say nothing about the platform. */
const ofCompanies = (context: SessionContext, systemKey: string | null): boolean =>
  context.tenancy === "multi" && (systemKey === "admin" || systemKey === "owner");

/** Where a role can go among the others the person sees (never the role itself). */
async function placesFor(
  session: SessionData,
  context: SessionContext,
  role?: { code: string; level: number },
): Promise<Position[]> {
  const all = await listRoles(session, { size: 200 });
  if (!all.ok) return [];
  const others = all.value.rows.filter(
    (row) => row.code !== role?.code && !ofCompanies(context, row.systemKey),
  );
  return withCurrent(positionsOf(others, context.role.level), role?.level);
}

/** `/platform/roles`: the roles with the standard table. */
export async function RolesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const access = await openPage("/platform/roles");
  if (access === null) return <NoAccess />;
  const t = await getTranslations("roles");
  const state = parseTableState(await searchParams, ROLES_TABLE);
  const list = await listRoles(access.session, toBackendQuery(state));
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs("/platform/roles")}
      />
      <RolesTable
        rows={list.ok ? list.value.rows : []}
        total={list.ok ? list.value.total : 0}
        state={state}
        canManage={can(access.context, "role.manage")}
        companies={access.context.tenancy === "multi"}
        error={!list.ok}
      />
    </>
  );
}

/** `/platform/roles/new`. */
export async function NewRolePage() {
  const access = await openPage("/platform/roles");
  if (access === null || !can(access.context, "role.manage")) return <NoAccess />;
  const { session, context } = access;
  const [t, positions] = await Promise.all([getTranslations("roles"), placesFor(session, context)]);
  return (
    <>
      <PageHeader
        title={t("new")}
        description={t("newDescription")}
        crumbs={await pageCrumbs("/platform/roles", t("new"))}
      />
      <div className="max-w-3xl">
        <RoleForm
          canManage
          positions={positions}
          superAdmin={context.role.systemKey === "super_admin"}
          companies={context.tenancy === "multi"}
        />
      </div>
    </>
  );
}

/** `/platform/roles/[code]`: details, permissions by module and who has the role. */
export async function RoleDetailPage({
  code,
  created = false,
}: {
  code: string;
  /** Just made: the page says so and what comes next. */
  created?: boolean;
}) {
  const access = await openPage("/platform/roles");
  if (access === null) return <NoAccess />;
  if (!ROLE_CODE.test(code)) notFound();
  const { session, context } = access;
  const found = await getRole(session, code);
  if (!found.ok) {
    if (found.error.kind === "http" && (found.error.status === 404 || found.error.status === 400))
      notFound();
    return <LoadError />;
  }
  const manage = can(context, "role.manage");
  const superAdmin = context.role.systemKey === "super_admin";
  const companies = context.tenancy === "multi";
  const [t, positions, catalog, members] = await Promise.all([
    getTranslations("roles"),
    placesFor(session, context, found.value.role),
    listPermissionCatalog(session),
    can(context, "user.get_all") ? listMembers(session, code) : Promise.resolve(null),
  ]);
  const { role, grants } = found.value;
  const editable = manage && role.systemKey !== "super_admin";
  return (
    <>
      <PageHeader
        title={role.name}
        crumbs={await pageCrumbs("/platform/roles", role.name)}
        description={role.description === "" ? undefined : role.description}
      />
      <div className="flex max-w-4xl flex-col gap-5">
        {created ? <InlineAlert tone="success">{t("created")}</InlineAlert> : null}
        {ofCompanies(context, role.systemKey) ? (
          <InlineAlert tone="info">{t("companyRole")}</InlineAlert>
        ) : null}
        <RoleForm
          role={role}
          canManage={manage}
          positions={positions}
          superAdmin={superAdmin}
          companies={companies}
        />
        {role.systemKey === "super_admin" ? (
          <InlineAlert tone="info">{t("permissions.everything")}</InlineAlert>
        ) : catalog.ok ? (
          <PermissionsEditor
            roleCode={role.code}
            catalog={catalog.value}
            initial={grants}
            modules={[...context.modules].map((name) => name.toLowerCase())}
            editable={editable}
            held={superAdmin ? null : Object.fromEntries(context.permissions)}
            companies={companies}
            first={
              companies && (role.isOrgAssignable || ofCompanies(context, role.systemKey))
                ? "organization"
                : "platform"
            }
          />
        ) : (
          <LoadError />
        )}
        {members?.ok === true ? (
          <RoleMembers code={role.code} rows={members.value.rows} total={members.value.total} />
        ) : null}
        <Fold title={t("technical")}>
          <p className="m-0 text-sm text-muted">
            {t("technicalCode")} <code className="font-mono">{role.code}</code>
          </p>
        </Fold>
      </div>
    </>
  );
}
