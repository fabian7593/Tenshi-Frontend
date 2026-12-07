"use client";

import { Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Badge, Button, ConfirmDialog, InlineAlert, toast } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { archivePriceAction } from "../actions/plans";
import { formatMoney } from "../money";
import { shapeOf, type PlanView, type PriceView } from "../plan-rules";
import { PriceDialog } from "./price-dialog";

/** What the dialog is doing: nothing, adding a price, or changing the one it holds. */
type Dialog = { kind: "new" } | { kind: "edit"; price: PriceView } | null;

/**
 * The prices of a plan that exists. A price that someone uses never changes: the screen says so before anything is
 * tried, and "Archive" stops selling it while the people who have it keep it.
 */
export function PricesSection({
  plan,
  currency,
  can,
}: {
  plan: PlanView;
  currency: string;
  can: { create: boolean; update: boolean };
}) {
  const t = useTranslations("billing.prices");
  const card = useTranslations("billing.card");
  const errors = useErrorText();
  const locale = useLocale();
  const router = useRouter();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [archiving, setArchiving] = useState<PriceView | null>(null);
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [pending, startTransition] = useTransition();
  const hasSubscribers = plan.activeSubscribers + plan.trialSubscribers > 0;
  const archived = plan.status === "archived";

  const summary = (price: PriceView): string => {
    const shape = shapeOf(price);
    const amount = formatMoney(price.amount, price.currency, locale);
    if (shape.kind === "every")
      return `${amount} ${card(`every.${shape.interval}`, { count: shape.count })}`;
    if (shape.kind === "prepaid")
      return `${amount} ${card(`prepaid.${shape.interval}`, { count: shape.count * shape.periods })}`;
    return `${amount} ${card("once")}`;
  };

  const archive = () => {
    if (archiving === null) return;
    startTransition(async () => {
      const result = await archivePriceAction(archiving.id);
      if (result.ok === true) {
        toast({ title: t("archived"), tone: "success" });
        setArchiving(null);
        setFailure(undefined);
        router.refresh();
      } else setFailure(errors.text(result.view));
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <InlineAlert tone="info">
        <span data-testid="prices-rule">{t("rule")}</span>
      </InlineAlert>
      {archived ? <InlineAlert tone="warning">{t("archivedPlan")}</InlineAlert> : null}
      {plan.prices.length === 0 ? <p className="text-sm text-muted">{t("empty")}</p> : null}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {plan.prices.map((price) => (
          <li
            key={price.id}
            data-testid="price-row"
            data-status={price.status}
            className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-surface px-4 py-3"
          >
            <div className="flex min-w-[12rem] flex-1 flex-col gap-0.5">
              <span className="font-semibold">{summary(price)}</span>
              <span className="text-[13px] text-muted">
                {t(`types.${price.type}`)}
                {price.trialDays > 0 ? ` · ${t("trialDays", { days: price.trialDays })}` : ""}
              </span>
            </div>
            <Badge tone={price.status === "active" ? "success" : "neutral"}>
              {t(`status.${price.status}`)}
            </Badge>
            {price.status === "active" && can.update ? (
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setDialog({ kind: "edit", price });
                  }}
                >
                  {t("edit")}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setFailure(undefined);
                    setArchiving(price);
                  }}
                >
                  {t("archive")}
                </Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {can.create && !archived ? (
        <div>
          <Button
            variant="secondary"
            onClick={() => {
              setDialog({ kind: "new" });
            }}
          >
            <Plus aria-hidden="true" />
            {t("add")}
          </Button>
        </div>
      ) : null}
      {dialog === null ? null : (
        <PriceDialog
          key={dialog.kind === "edit" ? dialog.price.id : "new"}
          open
          onOpenChange={(open) => {
            if (!open) setDialog(null);
          }}
          planId={plan.id}
          currency={currency}
          price={dialog.kind === "edit" ? dialog.price : null}
          hasSubscribers={hasSubscribers}
          onSaved={() => {
            setDialog(null);
            toast({ title: t("saved"), tone: "success" });
            router.refresh();
          }}
        />
      )}
      <ConfirmDialog
        open={archiving !== null}
        onOpenChange={(open) => {
          if (!open) setArchiving(null);
        }}
        title={t("archiveTitle")}
        description={t("archiveBody")}
        confirmLabel={t("archiveConfirm")}
        cancelLabel={t("cancel")}
        confirmVariant="danger"
        pending={pending}
        error={failure}
        onConfirm={archive}
      />
    </div>
  );
}
