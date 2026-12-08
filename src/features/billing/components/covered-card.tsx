import { ShieldCheck } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui";

/**
 * A space whose subscription is paid by an agency says so and offers nothing to pay. The agency is named only for the
 * people of the agency (`agencyName`): the people of the client read a text that names no one.
 */
export async function CoveredCard({ agencyName }: { agencyName: string | null }) {
  const t = await getTranslations("agency.covered");
  return (
    <Card data-testid="covered-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="size-5 shrink-0 text-success" aria-hidden="true" />
          {agencyName === null ? t("generic") : t("title", { agency: agencyName })}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="m-0 text-sm text-muted">
          {agencyName === null ? t("genericBody") : t("body", { agency: agencyName })}
        </p>
      </CardContent>
    </Card>
  );
}
