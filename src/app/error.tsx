"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { startTransition } from "react";
import { Button, ErrorState } from "@/components/ui";

/** Any failure while rendering a page (for example a backend that does not answer): a way out, never a blank page. */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations();
  const router = useRouter();
  return (
    <main className="grid min-h-[60dvh] place-items-center p-4">
      <ErrorState
        heading="h1"
        title={t("errors.loadFailedTitle")}
        description={t("errors.loadFailedBody")}
        reference={error.digest}
        referenceLabel={t("errors.reference")}
        action={
          <Button
            variant="primary"
            onClick={() => {
              // Ask the server for the page again, then draw it: `reset` alone only repeats the old answer
              startTransition(() => {
                router.refresh();
                reset();
              });
            }}
          >
            {t("common.tryAgain")}
          </Button>
        }
      />
    </main>
  );
}
