import { Building2 } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Button, ErrorState, WholePageLink } from "@/components/ui";

/**
 * The proxy shows this page in place of a file (a receipt, an export) asked for by a page of another company or account:
 * the person changed it in another tab (`lib/proxy/door.ts`).
 */
export default async function FileOfAnotherCompany() {
  const t = await getTranslations();
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <ErrorState
        icon={Building2}
        heading="h1"
        title={t("errors.changedTitle")}
        description={t("errors.changedBody")}
        action={
          <Button asChild variant="primary">
            <WholePageLink href="/app">{t("common.goHome")}</WholePageLink>
          </Button>
        }
      />
    </main>
  );
}
