"use client";

import { MailCheck, MailX } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button, EmptyState, InlineAlert } from "@/components/ui";
import { setSubscriptionAction } from "../actions/subscription";

/** Unsubscribe from news emails, or subscribe again, from the link of an email (no sign-in). */
export function SubscriptionPanel({ token, subscribed }: { token: string; subscribed: boolean }) {
  const t = useTranslations("auth.subscription");
  const [on, setOn] = useState(subscribed);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <div className="mx-auto flex w-full max-w-[400px] flex-col gap-4">
      <EmptyState
        heading="h1"
        icon={on ? MailCheck : MailX}
        title={on ? t("onTitle") : t("offTitle")}
        description={on ? t("onBody") : t("offBody")}
        action={
          <Button
            variant={on ? "secondary" : "primary"}
            loading={pending}
            onClick={() => {
              startTransition(async () => {
                const result = await setSubscriptionAction(token, !on);
                setFailed(!result.ok);
                if (result.ok) setOn(result.subscribed ?? !on);
              });
            }}
          >
            {on ? t("unsubscribe") : t("resubscribe")}
          </Button>
        }
      />
      {failed ? <InlineAlert tone="danger">{t("failed")}</InlineAlert> : null}
    </div>
  );
}
