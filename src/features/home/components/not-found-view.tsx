import { SearchX } from "lucide-react";
import Link from "@/components/ui/link";
import { getTranslations } from "next-intl/server";
import { Button, ErrorState } from "@/components/ui";

/**
 * The "page not found" state. Inside the shell the page already has its `<main>`; on its own (outside the shell) the
 * state brings one, so every page has exactly one main landmark.
 */
export async function NotFoundView({ standalone }: { standalone: boolean }) {
  const t = await getTranslations();
  const state = (
    <ErrorState
      icon={SearchX}
      heading="h1"
      title={t("errors.notFoundTitle")}
      description={t("errors.notFoundBody")}
      action={
        <Button asChild variant="primary">
          <Link href="/">{t("common.goHome")}</Link>
        </Button>
      }
    />
  );
  return standalone ? (
    <main className="grid min-h-dvh place-items-center p-4">{state}</main>
  ) : (
    state
  );
}
