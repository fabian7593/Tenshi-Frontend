"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button, Dialog, InlineAlert } from "@/components/ui";
import type { ApiIssue } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { archivePriceAction, savePriceAction } from "../actions/plans";
import { decimalSeparator } from "../money";
import { EMPTY_PRICE, priceDraftOf, type PriceDraft } from "../plan-draft";
import type { PriceView } from "../plan-rules";
import type { SeatPricing } from "./charge-field";
import { PriceFields } from "./price-fields";

/**
 * Adds a price to a plan, or changes one nobody used. A price that is already in use is never edited (the backend
 * answers it with `price_in_use`): the dialog says so, and offers to archive it so a new one can be made beside it.
 */
export function PriceDialog({
  open,
  onOpenChange,
  planId,
  currency,
  price,
  hasSubscribers,
  seats,
  agency,
  people,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  planId: number;
  currency: string;
  /** `null`: a new price. */
  price: PriceView | null;
  /** Someone has this plan: a price they pay cannot be edited. */
  hasSubscribers: boolean;
  seats: SeatPricing;
  agency: boolean;
  people: number | null;
  onSaved: () => void;
}) {
  const t = useTranslations("billing.price");
  const errors = useErrorText();
  const locale = useLocale();
  const [draft, setDraft] = useState<PriceDraft>(
    price === null ? EMPTY_PRICE : priceDraftOf(price, decimalSeparator(locale)),
  );
  const [issues, setIssues] = useState<readonly ApiIssue[]>([]);
  const [notice, setNotice] = useState<string | undefined>(undefined);
  const [inUse, setInUse] = useState(false);
  const [pending, startTransition] = useTransition();

  const save = () => {
    setNotice(undefined);
    startTransition(async () => {
      const result = await savePriceAction(planId, price?.id ?? null, draft, currency);
      if (result.ok === true) {
        onSaved();
        return;
      }
      const view = result.view ?? { kind: "unavailable" as const };
      setIssues(view.issues ?? []);
      setInUse(view.reason === "price_in_use");
      // The "in use" case has its own warning above the fields: it is not said twice
      if (view.reason !== "price_in_use" && (view.issues === undefined || view.issues.length === 0))
        setNotice(errors.text(view));
    });
  };
  const archive = () => {
    if (price === null) return;
    startTransition(async () => {
      const result = await archivePriceAction(price.id);
      if (result.ok === true) onSaved();
      else setNotice(errors.text(result.view));
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={price === null ? t("newTitle") : t("editTitle")}
      description={price === null ? t("newBody") : t("editBody")}
      className="max-w-lg overflow-y-auto"
      footer={
        <>
          <Button
            variant="secondary"
            onClick={() => {
              onOpenChange(false);
            }}
          >
            {t("cancel")}
          </Button>
          {inUse ? (
            <Button variant="danger" loading={pending} onClick={archive}>
              {t("archiveInstead")}
            </Button>
          ) : (
            <Button variant="primary" loading={pending} onClick={save}>
              {price === null ? t("add") : t("save")}
            </Button>
          )}
        </>
      }
    >
      {price !== null && hasSubscribers && !inUse ? (
        <InlineAlert tone="info">{t("subscribersNote")}</InlineAlert>
      ) : null}
      {inUse ? (
        <InlineAlert tone="warning">
          <span data-testid="price-in-use">{t("inUse")}</span>
        </InlineAlert>
      ) : null}
      {notice === undefined ? null : <InlineAlert tone="danger">{notice}</InlineAlert>}
      <PriceFields
        draft={draft}
        onChange={(next) => {
          setDraft(next);
          setInUse(false);
        }}
        issues={issues}
        currency={currency}
        seats={seats}
        agency={agency}
        people={people}
        idPrefix="dialog-price"
      />
    </Dialog>
  );
}
