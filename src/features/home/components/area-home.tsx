import { Compass, ShieldOff } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Button, EmptyState, ErrorState, PageHeader } from "@/components/ui";

/** The area exists but this person's role does not include it (the menu should not have shown it). */
export async function NoAccess() {
  const t = await getTranslations();
  return (
    <ErrorState
      icon={ShieldOff}
      heading="h1"
      title={t("errors.noAccessTitle")}
      description={t("errors.noAccessBody")}
      action={
        <Button asChild variant="primary">
          <Link href="/">{t("common.goHome")}</Link>
        </Button>
      }
    />
  );
}

/** Start page of an area: an elegant empty state until the modules bring their screens. */
export async function AreaHome({ area, name }: { area: string; name: string }) {
  const t = await getTranslations("home");
  return (
    <>
      <PageHeader
        title={t(`areas.${area}.title`)}
        description={area === "app" ? t("greeting", { name }) : t(`areas.${area}.description`)}
      />
      <EmptyState
        icon={Compass}
        title={t("empty.title")}
        description={t("empty.description")}
        className="md:mt-1"
      />
    </>
  );
}
