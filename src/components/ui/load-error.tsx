"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { Button } from "./button";
import { ErrorState } from "./error-state";

/** A page block that could not load: what happened and "Try again", which asks the server for it again. */
export function LoadError({ reference }: { reference?: string }) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <ErrorState
      title={t("errors.loadFailedTitle")}
      description={t("errors.loadFailedBody")}
      reference={reference}
      referenceLabel={t("errors.reference")}
      action={
        <Button
          variant="primary"
          loading={pending}
          onClick={() => {
            startTransition(() => {
              router.refresh();
            });
          }}
        >
          {t("common.tryAgain")}
        </Button>
      }
    />
  );
}
