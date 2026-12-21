import { Building2, UserRound } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Button, ErrorState, WholePageLink } from "@/components/ui";
import { loadSaas } from "@/features/auth/server";

/**
 * The proxy shows this page in place of a file (a receipt, an export) asked for by a page of another company or account:
 * the person changed it in another tab (`lib/proxy/door.ts`).
 */
export default async function FileOfAnotherCompany() {
  const t = await getTranslations();
  // Without companies there is only the account to change
  const { companies } = await loadSaas();
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <ErrorState
        icon={companies ? Building2 : UserRound}
        heading="h1"
        title={t(companies ? "errors.changedTitle" : "errors.changedAccountTitle")}
        description={t(companies ? "errors.changedBody" : "errors.changedAccountBody")}
        action={
          <Button asChild variant="primary">
            <WholePageLink href="/app">{t("common.goHome")}</WholePageLink>
          </Button>
        }
      />
    </main>
  );
}
