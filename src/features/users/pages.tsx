import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { LoadError, PageHeader } from "@/components/ui";
import { can } from "@/lib/session";
import { parseTableState, toBackendQuery, type SearchParams } from "@/lib/table";
import { loadPasswordPolicy } from "@/features/auth/server";
import { CreditsAdjustSection } from "@/features/credits";
import { NoAccess, openPage, pageCrumbs } from "@/features/home";
import { ImportAction } from "@/features/imports/server";
import {
  getUser,
  listRoleOptions,
  listUserSessions,
  listUsers,
  type RoleOption,
} from "./dal/users";
import { UserForm } from "./components/user-form";
import { UserRoleCard } from "./components/user-role-card";
import { UserSessionsCard } from "./components/user-sessions-card";
import { UsersTable } from "./components/users-table";
import { USERS_TABLE, idSchema } from "./schemas";

/** `/platform/users`: the table, with everything in the URL. */
export async function UsersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const access = await openPage("/platform/users");
  if (access === null) return <NoAccess />;
  const { session, context } = access;
  const t = await getTranslations("users");
  const state = parseTableState(await searchParams, USERS_TABLE);
  const [list, roles] = await Promise.all([
    listUsers(session, toBackendQuery(state)),
    listRoleOptions(session),
  ]);
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("description")}
        crumbs={await pageCrumbs("/platform/users")}
        actions={<ImportAction importer="users" />}
      />
      <UsersTable
        rows={list.ok ? list.value.rows : []}
        total={list.ok ? list.value.total : 0}
        state={state}
        roles={roles.ok ? roles.value : []}
        error={!list.ok}
        can={{
          create: can(context, "user.create"),
          update: can(context, "user.update"),
          delete: can(context, "user.delete"),
        }}
      />
    </>
  );
}

/** `/platform/users/new`. */
export async function NewUserPage() {
  const access = await openPage("/platform/users");
  if (access === null || !can(access.context, "user.create")) return <NoAccess />;
  const [t, roles] = await Promise.all([getTranslations("users"), listRoleOptions(access.session)]);
  return (
    <>
      <PageHeader
        title={t("new")}
        description={t("newDescription")}
        crumbs={await pageCrumbs("/platform/users", t("new"))}
      />
      {roles.ok ? (
        <UserForm roles={roles.value} policy={await loadPasswordPolicy()} />
      ) : (
        <LoadError />
      )}
    </>
  );
}

/** `/platform/users/[id]`: edit, role and sessions of one user. */
export async function UserDetailPage({ id }: { id: string }) {
  const access = await openPage("/platform/users");
  if (access === null) return <NoAccess />;
  if (!idSchema.safeParse(id).success) notFound();
  const { session, context } = access;
  const user = await getUser(session, id);
  if (!user.ok) {
    if (user.error.kind === "http" && (user.error.status === 404 || user.error.status === 400))
      notFound();
    return <LoadError />;
  }
  const t = await getTranslations("users");
  const canRole = can(context, "role.assign");
  const canSessions = can(context, "session.read");
  const [roles, sessions] = await Promise.all([
    listRoleOptions(session),
    canSessions ? listUserSessions(session, id) : Promise.resolve(null),
  ]);
  const userName = user.value.fullName === "" ? user.value.email : user.value.fullName;
  const roleList: readonly RoleOption[] = roles.ok ? roles.value : [];
  return (
    <>
      <PageHeader
        title={userName}
        crumbs={await pageCrumbs("/platform/users", userName)}
        description={t("detailDescription", { email: user.value.email })}
      />
      <div className="flex max-w-3xl flex-col gap-5">
        <UserForm user={user.value} roles={roleList} canEdit={can(context, "user.update")} />
        {canRole && roleList.length > 0 ? (
          <UserRoleCard userId={id} current={user.value.roleCode} roles={roleList} />
        ) : null}
        {context.tenancy === "single" ? (
          <CreditsAdjustSection session={session} context={context} ownerType="user" ownerId={id} />
        ) : null}
        {sessions?.ok === true ? (
          <UserSessionsCard
            userId={id}
            sessions={sessions.value}
            canRevoke={can(context, "session.revoke")}
          />
        ) : null}
      </div>
    </>
  );
}
