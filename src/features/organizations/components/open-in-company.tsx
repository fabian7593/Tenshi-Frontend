"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button, InlineAlert } from "@/components/ui";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { openInCompanyAction } from "@/features/auth";

/** Enters the company of a link and opens its page; when it cannot, it says why and nothing changes. */
export function OpenInCompany({
  companyId,
  name,
  to,
  enter,
}: {
  companyId: string;
  /** null: not one of the list of the person (a client space of their agency, or one they are not in any more). */
  name: string | null;
  to: string;
  /** The action of the sign-in feature, given by the page: this runs in the browser. */
  enter: typeof openInCompanyAction;
}) {
  const t = useTranslations("organizations.open");
  const errors = useErrorText();
  const [failure, setFailure] = useState<ErrorView | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      {failure === null ? null : (
        <InlineAlert tone="danger">
          {failure.kind === "forbidden" || failure.kind === "notFound"
            ? t("notYours")
            : errors.text(failure)}
        </InlineAlert>
      )}
      <Button
        variant="primary"
        loading={pending}
        onClick={() => {
          setFailure(null);
          start(async () => {
            const answer = await enter(companyId, to);
            setFailure(answer.view);
          });
        }}
        data-testid="open-in-company"
      >
        {name === null ? t("enterOther") : t("enter", { name })}
      </Button>
    </>
  );
}
