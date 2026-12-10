"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui";
import type { SeatUse } from "../seat-rules";
import type { SubscriptionPriceView } from "../subscription-rules";
import { SeatsDialog } from "./seats-dialog";

/**
 * The seats of a plan paid per person, in the tab of the plan: "4 of 5 in use", and the button that changes them. A
 * prepaid price has no button: its seats are chosen again when the next period is bought.
 */
export function SeatsLine({
  use,
  price,
  canManage,
  payable,
}: {
  use: SeatUse;
  price: SubscriptionPriceView;
  canManage: boolean;
  payable: boolean;
}) {
  const t = useTranslations("billing.seats");
  const [open, setOpen] = useState(false);
  const seats = use.quantity ?? use.limit ?? 0;
  return (
    <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <span className="font-semibold" data-testid="seats-used">
        {t("used", { used: use.used, seats })}
      </span>
      {canManage && price.recurring ? (
        <Button
          size="sm"
          variant="secondary"
          data-testid="seats-change"
          onClick={() => {
            setOpen(true);
          }}
        >
          {t("change")}
        </Button>
      ) : null}
      {canManage && !price.recurring ? (
        <span className="text-[13px] text-muted">{t("fixed")}</span>
      ) : null}
      {open ? (
        <SeatsDialog
          use={use}
          price={price}
          payable={payable}
          onClose={() => {
            setOpen(false);
          }}
        />
      ) : null}
    </span>
  );
}
