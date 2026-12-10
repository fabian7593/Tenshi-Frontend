import { Globe } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ErrorState } from "@/components/ui";

/** A neutral page: it wears nobody's brand, names nobody and says nothing about why. */
export default async function SiteNotReadyView() {
  const t = await getTranslations("errors");
  return (
    <main className="grid min-h-dvh place-items-center p-4" data-testid="site-not-ready">
      <ErrorState
        icon={Globe}
        heading="h1"
        title={t("siteNotReadyTitle")}
        description={t("siteNotReadyBody")}
      />
    </main>
  );
}
