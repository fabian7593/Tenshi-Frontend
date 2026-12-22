import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Button, InlineAlert, LoadError, PageHeader } from "@/components/ui";
import Link from "@/components/ui/link";
import { can } from "@/lib/session";
import { parseTableState, toBackendQuery, type SearchParams } from "@/lib/table";
import { loadLocales, loadPasswordPolicy } from "@/features/auth/server";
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
  // Without the permission to give roles the list says which ones may be given all the same (GET /roles)
  const [t, roles, locale, locales] = await Promise.all([
    getTranslations("users"),
    listRoleOptions(access.session),
    getLocale(),
    loadLocales(),
  ]);
  return (
    <>
      <PageHeader
        title={t("new")}
        description={t("newDescription")}
        crumbs={await pageCrumbs("/platform/users", t("new"))}
      />
      {!roles.ok ? (
        <LoadError />
      ) : roles.value.some((role) => role.canGive) ? (
        <div className="flex max-w-3xl flex-col gap-5">
          {roles.value.some((role) => role.isDefault && !role.canGive) ? (
            <InlineAlert tone="info">
              {t("cannotGiveDefault", {
                role: roles.value.find((role) => role.isDefault)?.name ?? "",
              })}
            </InlineAlert>
          ) : null}
          <UserForm
            roles={roles.value.filter((role) => role.canGive)}
            policy={await loadPasswordPolicy()}
            language={{ preset: locale, options: locales }}
          />
        </div>
      ) : (
        <InlineAlert tone="warning">{t("noRoleToGive")}</InlineAlert>
      )}
    </>
  );
}

/** `/platform/users/[id]`: edit, role and sessions of one user. */
export async function UserDetailPage({
  id,
  created = false,
}: {
  id: string;
  /** Just made: the page says so, and that the person got an email. */
  created?: boolean;
}) {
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
  const canSessions = can(context, "session.read");
  const [roles, sessions] = await Promise.all([
    listRoleOptions(session),
    canSessions ? listUserSessions(session, id) : Promise.resolve(null),
  ]);
  const userName = user.value.fullName === "" ? user.value.email : user.value.fullName;
  const givable: readonly RoleOption[] = roles.ok ? roles.value.filter((role) => role.canGive) : [];
  const self = context.user.id === id;
  const { canManage, roleCode, roleName } = user.value;
  return (
    <>
      <PageHeader
        title={userName}
        crumbs={await pageCrumbs("/platform/users", userName)}
        description={t("detailDescription", { email: user.value.email })}
      />
      <div className="flex max-w-3xl flex-col gap-5">
        {created ? (
          <InlineAlert tone="success">{t("created", { email: user.value.email })}</InlineAlert>
        ) : null}
        {self ? (
          <InlineAlert tone="info">
            <span className="flex flex-col items-start gap-2">
              {t("yourself")}
              <Button asChild size="sm">
                <Link href="/account">{t("yourAccount")}</Link>
              </Button>
            </span>
          </InlineAlert>
        ) : canManage || !can(context, "user.update") ? null : (
          <InlineAlert tone="info">{t("above")}</InlineAlert>
        )}
        <UserForm
          user={user.value}
          roles={givable}
          canEdit={canManage && can(context, "user.update")}
        />
        <UserRoleCard
          userId={id}
          current={roleCode}
          currentName={roleName === "" ? t("noRole") : roleName}
          roles={givable}
          canChange={canManage && can(context, "role.assign") && givable.length > 0}
        />
        {context.tenancy === "single" ? (
          <CreditsAdjustSection session={session} context={context} ownerType="user" ownerId={id} />
        ) : null}
        {sessions?.ok === true ? (
          <UserSessionsCard
            userId={id}
            sessions={sessions.value}
            canRevoke={canManage && can(context, "session.revoke")}
          />
        ) : null}
      </div>
    </>
  );
}
