import { Building2 } from "lucide-react";
import Link from "@/components/ui/link";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { Button, EmptyState } from "@/components/ui";
import { safeReturnTo } from "@/lib/security/return-to";
import { openInCompanyAction } from "@/features/auth";
import { listOrganizations, requireContext } from "@/features/auth/server";
import { OpenInCompany } from "./components/open-in-company";

const COMPANY_ID = /^[\w-]{1,64}$/;

const one = (value: string | string[] | undefined): string =>
  typeof value === "string" ? value : "";

/**
 * `/open?company=<id>&to=<page>`: the links of the emails and the notices. A page belongs to one company, and the person
 * may be working in another one: already in it, the page opens; in another one, this page says so and a button enters
 * it. Following a link never changes the company by itself (it would move the other tabs too), and `to` is only a page of
 * this web.
 */
export async function OpenPage({
  company,
  to,
}: {
  company: string | string[] | undefined;
  to: string | string[] | undefined;
}) {
  const { session, context } = await requireContext();
  const page = safeReturnTo(one(to));
  const id = one(company);
  if (context.tenancy === "single" || !COMPANY_ID.test(id) || context.organization?.id === id)
    return redirect(page);
  const [t, list] = await Promise.all([
    getTranslations("organizations.open"),
    listOrganizations(session),
  ]);
  const found = list.ok ? list.value.find((item) => item.id === id) : undefined;
  return (
    <EmptyState
      icon={Building2}
      heading="h1"
      title={found === undefined ? t("titleOther") : t("title", { name: found.name })}
      description={t("body", { current: context.organization?.name ?? "" })}
      action={
        <div className="flex flex-col items-center gap-3">
          <OpenInCompany
            companyId={id}
            name={found?.name ?? null}
            to={page}
            enter={openInCompanyAction}
          />
          <Button asChild variant="ghost">
            <Link href="/app">{t("stay")}</Link>
          </Button>
        </div>
      }
    />
  );
}
