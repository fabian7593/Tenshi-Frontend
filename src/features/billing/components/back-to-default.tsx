"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ConfirmDialog, toast } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { cancelSubscriptionAction } from "../actions/subscription";
import type { PlanOver } from "../plan-fit-rules";
import { PausePreviewNote } from "./pause-preview";

/**
 * "Back to Free": the card of the default plan while a subscription runs. Going back is a cancel at the end of the period
 * already paid, so it is never blocked; the dialog says when it happens and, with the fit of the default plan, what will
 * be paused that day (nothing is deleted, and it comes back by itself on a bigger plan).
 */
export function BackToDefaultDialog({
  defaultName,
  currentName,
  on,
  over,
  onClose,
}: {
  /** The name of the default plan ("Free"). */
  defaultName: string;
  /** The plan the account pays now. */
  currentName: string;
  /** When the paid period ends (ISO): the day the account moves. */
  on: string;
  over: readonly PlanOver[];
  onClose: () => void;
}) {
  const t = useTranslations("billing.backTo");
  const format = useFormatter();
  const router = useRouter();
  const errors = useErrorText();
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [pending, startTransition] = useTransition();
  const date = format.dateTime(new Date(on), { dateStyle: "long" });

  const confirm = () => {
    setFailure(undefined);
    startTransition(async () => {
      const result = await cancelSubscriptionAction("", "");
      if (result.ok === true) {
        toast({ title: t("done", { name: defaultName, date }), tone: "success" });
        onClose();
        router.refresh();
      } else setFailure(errors.text(result.view));
    });
  };

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("title", { name: defaultName })}
      description={t("when", { current: currentName, name: defaultName, date })}
      confirmLabel={t("confirm", { name: defaultName })}
      cancelLabel={t("keep", { current: currentName })}
      confirmVariant="primary"
      pending={pending}
      error={failure}
      onConfirm={confirm}
    >
      <PausePreviewNote planName={defaultName} over={over} />
    </ConfirmDialog>
  );
}
