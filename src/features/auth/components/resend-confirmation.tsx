"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button, InlineAlert } from "@/components/ui";
import { resendConfirmationAction, type ResendState } from "../actions/resend";

/** The "Resend the confirmation email" button. The notice after it is the same for every account. */
export function ResendConfirmation({ email }: { email: string }) {
  const t = useTranslations("auth");
  const [state, setState] = useState<ResendState>({});
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex flex-col gap-3">
      <Button
        type="button"
        variant="secondary"
        loading={pending}
        onClick={() => {
          startTransition(async () => {
            setState(await resendConfirmationAction(email));
          });
        }}
      >
        {t("resend.button")}
      </Button>
      {state.sent === true ? (
        <InlineAlert tone="success">{t("resend.sent")}</InlineAlert>
      ) : state.error === undefined ? null : (
        <InlineAlert tone="danger">{t(`errors.${state.error}`)}</InlineAlert>
      )}
    </div>
  );
}
