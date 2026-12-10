"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button, Card, CardContent, CardHeader, CardTitle, ConfirmDialog } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { closeClientAction } from "../actions/clients";

/**
 * Closing a paused client space from the agency: nobody can enter a paused space, so the agency closes it from outside.
 * Nothing is deleted; the name of the space is typed to confirm.
 */
export function CloseClientCard({
  clientId,
  clientName,
}: {
  clientId: string;
  clientName: string;
}) {
  const t = useTranslations("agency.closeClient");
  const errors = useErrorText();
  const [open, setOpen] = useState(false);
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [pending, startTransition] = useTransition();
  const confirm = (typed: string) => {
    setFailure(undefined);
    startTransition(async () => {
      const result = await closeClientAction(clientId, typed);
      if (result.view !== undefined) setFailure(errors.text(result.view));
    });
  };
  return (
    <Card data-testid="close-client-card">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <p className="m-0 text-sm text-muted">{t("body")}</p>
      </CardHeader>
      <CardContent>
        <Button
          type="button"
          variant="danger"
          onClick={() => {
            setOpen(true);
          }}
        >
          {t("open")}
        </Button>
      </CardContent>
      <ConfirmDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setFailure(undefined);
        }}
        title={t("dialogTitle", { name: clientName })}
        description={t("explain", { name: clientName })}
        confirmLabel={t("confirm")}
        cancelLabel={t("cancel")}
        confirmText={clientName}
        pending={pending}
        error={failure}
        onConfirm={confirm}
      />
    </Card>
  );
}
