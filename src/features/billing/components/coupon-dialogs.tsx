"use client";

import { useTranslations } from "next-intl";
import { ConfirmDialog, toast } from "@/components/ui";
import { archiveCouponAction, deleteCouponAction } from "../actions/coupons-admin";
import type { CouponView } from "../coupon-admin-rules";
import type { CouponAdminState } from "../platform-state";
import { useMoneyAction } from "./use-money-action";

/** Which confirmation is open on a coupon. */
export interface CouponDialog {
  kind: "archive" | "delete";
  coupon: CouponView;
}

/**
 * The two confirmations on a coupon. Archiving is what a used coupon gets: it can no longer be redeemed and what it
 * already discounted stays true. Deleting exists only for a coupon nobody redeemed; the backend refuses any other.
 * `afterDone` runs once the backend answered (the editor goes back to the list).
 */
export function CouponDialogs({
  dialog,
  onClose,
  afterDone,
}: {
  dialog: CouponDialog | null;
  onClose: () => void;
  afterDone?: () => void;
}) {
  if (dialog === null) return null;
  return <Confirm dialog={dialog} onClose={onClose} afterDone={afterDone} />;
}

function Confirm({
  dialog,
  onClose,
  afterDone,
}: {
  dialog: CouponDialog;
  onClose: () => void;
  afterDone?: (() => void) | undefined;
}) {
  const t = useTranslations("billing.platformCoupons");
  const key = dialog.kind === "archive" ? "archiveDialog" : "deleteDialog";
  const { run, pending, failure } = useMoneyAction<CouponAdminState>(() => {
    toast({ title: t(`${key}.done`, { code: dialog.coupon.code }), tone: "success" });
    onClose();
    afterDone?.();
  });
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t(`${key}.title`)}
      description={t(`${key}.body`, { code: dialog.coupon.code })}
      confirmLabel={t(`${key}.confirm`)}
      cancelLabel={t(`${key}.cancel`)}
      confirmVariant={dialog.kind === "delete" ? "danger" : "primary"}
      pending={pending}
      error={failure}
      onConfirm={() => {
        run(() =>
          dialog.kind === "archive"
            ? archiveCouponAction(dialog.coupon.id)
            : deleteCouponAction(dialog.coupon.id),
        );
      }}
    />
  );
}
