"use client";

import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { Banner, Button, toast } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { leaveClientAction } from "../actions/clients";

/**
 * The fixed strip of a person of the agency who is working inside a client space: "You are in {client}, of {agency}"
 * and the way back. It is drawn only for them (the layout asks `agencyStrip`); the people of the client never get it.
 */
export function AgencyStrip({
  clientName,
  agencyId,
  agencyName,
}: {
  clientName: string;
  agencyId: string;
  agencyName: string;
}) {
  const t = useTranslations("agency.strip");
  const errors = useErrorText();
  const [pending, startTransition] = useTransition();
  return (
    <div data-testid="agency-strip">
      <Banner tone="info">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span>{t("text", { client: clientName, agency: agencyName })}</span>
          <Button
            size="sm"
            variant="secondary"
            className="ms-auto"
            loading={pending}
            onClick={() => {
              startTransition(async () => {
                const result = await leaveClientAction(agencyId);
                if (result.view !== undefined)
                  toast({ title: errors.text(result.view), tone: "danger" });
              });
            }}
          >
            {t("back")}
          </Button>
        </span>
      </Banner>
    </div>
  );
}
