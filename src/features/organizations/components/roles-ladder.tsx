import Link from "@/components/ui/link";
import { useFormatter, useTranslations } from "next-intl";
import { Badge, Button } from "@/components/ui";
import { namesBelow } from "../role-level";
import type { CompanyRole } from "../roles-rules";

/** One row of the ladder as the server worked it out: the role and what the person may do with it. */
export interface LadderRow {
  role: CompanyRole;
  /** The role of the person who looks: read-only and marked "You". */
  isYours: boolean;
  canEdit: boolean;
}

/** The type of a role as a person reads it: the template, the company's copy of one ("based on X"), or its own. */
function KindBadge({ role }: { role: CompanyRole }) {
  const t = useTranslations("organizations.roles.kind");
  if (role.kind === "template") return <Badge tone="neutral">{t("template")}</Badge>;
  if (role.kind === "own") return <Badge tone="violet">{t("own")}</Badge>;
  return (
    <span className="flex flex-col items-start gap-1">
      <Badge tone="accent">{t("customized")}</Badge>
      <span className="text-xs text-muted">
        {t("basedOn", { name: role.basedOnName ?? role.name })}
      </span>
    </span>
  );
}

/**
 * The roles of the company, the highest first: role, the roles below it (what its level means, in names), type, people
 * and permissions. Only the roles the company has appear (nothing is assumed), and nothing above the person is drawn
 * (the backend does not send it). On a phone each row is a card; next to the menu of a laptop (below 1280 px) people
 * and permissions go under the name, so the button of the last column is never cut.
 */
export function RolesLadder({ rows }: { rows: readonly LadderRow[] }) {
  const t = useTranslations("organizations.roles");
  const format = useFormatter();
  const roles = rows.map((row) => row.role);
  const over = (role: CompanyRole) => {
    const below = namesBelow(roles, role.level);
    return below.length === 0 ? t("overNobody") : format.list(below);
  };
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-surface max-lg:border-0 max-lg:bg-transparent">
      <table className="w-full border-collapse text-sm max-lg:block" data-testid="roles-table">
        <caption className="sr-only">{t("tableLabel")}</caption>
        <thead className="max-lg:sr-only">
          <tr className="border-b border-border bg-surface-2 text-start text-xs uppercase tracking-wide text-muted">
            <th scope="col" className="px-4 py-3 text-start font-semibold">
              {t("columns.role")}
            </th>
            <th scope="col" className="px-4 py-3 text-start font-semibold">
              {t("columns.over")}
            </th>
            <th scope="col" className="px-4 py-3 text-start font-semibold">
              {t("columns.type")}
            </th>
            <th scope="col" className="px-4 py-3 text-start font-semibold max-xl:hidden">
              {t("columns.people")}
            </th>
            <th scope="col" className="px-4 py-3 text-start font-semibold max-xl:hidden">
              {t("columns.permissions")}
            </th>
            <th scope="col" className="px-4 py-3 text-end font-semibold">
              <span className="sr-only">{t("columns.actions")}</span>
            </th>
          </tr>
        </thead>
        <tbody className="max-lg:flex max-lg:flex-col max-lg:gap-3">
          {rows.map(({ role, isYours, canEdit }) => (
            <tr
              key={role.code}
              data-testid={`role-row-${role.code}`}
              className="border-b border-border last:border-b-0 max-lg:flex max-lg:flex-col max-lg:gap-2 max-lg:rounded-lg max-lg:border max-lg:bg-surface max-lg:p-4"
            >
              <th scope="row" className="px-4 py-3.5 text-start font-normal max-lg:p-0">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate font-semibold">{role.name}</span>
                  {isYours ? <Badge tone="accent">{t("you")}</Badge> : null}
                </span>
                {role.description === null || role.description === "" ? null : (
                  <span className="mt-0.5 block text-[13px] text-muted">{role.description}</span>
                )}
                <span className="mt-1 block text-[13px] text-muted lg:hidden">
                  {t("columns.over")}: {over(role)}
                </span>
                <span className="mt-1 block text-[13px] text-muted xl:hidden">
                  {t("summary", {
                    people: role.membersCount,
                    permissions: role.permissionCount,
                  })}
                </span>
              </th>
              <td className="px-4 py-3.5 text-muted max-lg:hidden">{over(role)}</td>
              <td className="px-4 py-3.5 max-lg:p-0">
                <KindBadge role={role} />
              </td>
              <td className="whitespace-nowrap px-4 py-3.5 text-muted max-xl:hidden">
                {t("people", { count: role.membersCount })}
              </td>
              <td className="px-4 py-3.5 text-muted max-xl:hidden">{role.permissionCount}</td>
              <td className="whitespace-nowrap px-4 py-3.5 text-end max-lg:p-0 max-lg:text-start">
                {isYours ? (
                  <span className="text-[13px] text-muted">{t("yourRole")}</span>
                ) : canEdit ? (
                  <Button asChild size="sm" variant="secondary">
                    <Link
                      href={`/org/roles/${encodeURIComponent(role.code)}`}
                      aria-label={t("editRole", { name: role.name })}
                    >
                      {t("edit")}
                    </Link>
                  </Button>
                ) : (
                  <span className="text-[13px] text-muted">{t("fixed")}</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
