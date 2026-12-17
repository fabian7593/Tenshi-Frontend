import { Compass, ShieldOff } from "lucide-react";
import Link from "@/components/ui/link";
import { getTranslations } from "next-intl/server";
import { Button, EmptyState, ErrorState, PageHeader } from "@/components/ui";
import { FIRST_STEPS, type FirstStep } from "../first-step";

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

/** Start page of an area: it says the first thing to do, with its button (`firstStepOf`). */
export async function AreaHome({
  area,
  name,
  first,
}: {
  area: string;
  name: string;
  first: FirstStep;
}) {
  const t = await getTranslations("home");
  return (
    <>
      <PageHeader
        title={t(`areas.${area}.title`)}
        description={area === "app" ? t("greeting", { name }) : t(`areas.${area}.description`)}
      />
      <EmptyState
        icon={Compass}
        title={t(`first.${first}.title`)}
        description={t(`first.${first}.body`)}
        className="md:mt-1"
        action={
          <Button asChild variant="primary">
            <Link href={FIRST_STEPS[first]} data-testid="first-step">
              {t(`first.${first}.action`)}
            </Link>
          </Button>
        }
      />
    </>
  );
}
