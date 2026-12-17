import Link from "@/components/ui/link";
import { getTranslations } from "next-intl/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui";

/** Who has the role: the first people and the total, with a link to the users table filtered by this role. */
export async function RoleMembers({
  code,
  rows,
  total,
}: {
  code: string;
  rows: readonly { id: string; name: string; email: string }[];
  total: number;
}) {
  const t = await getTranslations("roles.members");
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("title", { count: total })}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {rows.length === 0 ? <p className="text-sm text-muted">{t("none")}</p> : null}
        <ul aria-label={t("list")} className="m-0 flex list-none flex-col gap-2 p-0">
          {rows.map((row) => (
            <li key={row.id}>
              <Link href={`/platform/users/${row.id}`} className="font-medium">
                {row.name === "" ? row.email : row.name}
              </Link>
              <span className="ms-2 text-[13px] text-muted">{row.email}</span>
            </li>
          ))}
        </ul>
        {total > rows.length ? (
          <Link
            href={`/platform/users?role_code=${encodeURIComponent(code)}`}
            className="text-sm font-medium"
          >
            {t("seeAll")}
          </Link>
        ) : null}
      </CardContent>
    </Card>
  );
}
