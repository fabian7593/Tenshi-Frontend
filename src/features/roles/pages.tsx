import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { LoadError, PageHeader } from "@/components/ui";
import { can } from "@/lib/session";
import { parseTableState, toBackendQuery, type SearchParams } from "@/lib/table";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { getRole, listMembers, listPermissionCatalog, listRoles } from "./dal/roles";
import { PermissionsEditor } from "./components/permissions-editor";
import { RoleForm } from "./components/role-form";
import { RoleMembers } from "./components/role-members";
import { RolesTable } from "./components/roles-table";
import { ROLES_TABLE, ROLE_CODE } from "./schemas";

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
        error={!list.ok}
      />
    </>
  );
}

/** `/platform/roles/new`. */
export async function NewRolePage() {
  const access = await openPage("/platform/roles");
  if (access === null || !can(access.context, "role.manage")) return <NoAccess />;
  const t = await getTranslations("roles");
  return (
    <>
      <PageHeader
        title={t("new")}
        description={t("newDescription")}
        crumbs={await pageCrumbs("/platform/roles", t("new"))}
      />
      <div className="max-w-3xl">
        <RoleForm canManage />
      </div>
    </>
  );
}

/** `/platform/roles/[code]`: details, permissions by module and who has the role. */
export async function RoleDetailPage({ code }: { code: string }) {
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
  const [catalog, members] = await Promise.all([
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
        <RoleForm role={role} canManage={manage} />
        {catalog.ok ? (
          <PermissionsEditor
            roleCode={role.code}
            catalog={catalog.value}
            initial={grants}
            modules={[...context.modules].map((name) => name.toLowerCase())}
            editable={editable}
          />
        ) : (
          <LoadError />
        )}
        {members?.ok === true ? (
          <RoleMembers code={role.code} rows={members.value.rows} total={members.value.total} />
        ) : null}
      </div>
    </>
  );
}
