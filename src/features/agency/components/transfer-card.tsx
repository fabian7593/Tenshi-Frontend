"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Field,
  Input,
  toast,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { transferClientAction } from "../actions/clients";

/**
 * Handing a space over to its client. The person is first invited into the space (the card says so), then the email is
 * typed here and the name of the space is typed to confirm. The backend decides who may be the new owner
 * (`not_a_member`, `agency_member`) and its answer is shown in words under the email. Nobody enters a `paused` space, so
 * there the steps say to resume it first when the person still has to be invited.
 */
export function TransferCard({
  clientId,
  clientName,
  paused = false,
}: {
  clientId: string;
  clientName: string;
  paused?: boolean;
}) {
  const t = useTranslations("agency.transfer");
  const errors = useErrorText();
  const [email, setEmail] = useState("");
  const [open, setOpen] = useState(false);
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [pending, startTransition] = useTransition();
  const confirm = (typed: string) => {
    startTransition(async () => {
      const result = await transferClientAction(clientId, email, typed);
      if (result.ok === true) {
        setOpen(false);
        setFailure(undefined);
        toast({ title: t("done", { name: clientName }), tone: "success" });
      } else {
        setFailure(errors.text(result.view));
        setOpen(false);
      }
    });
  };
  return (
    <Card data-testid="transfer-card">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <p className="m-0 text-sm text-muted">{t("body")}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="m-0 text-sm">{paused ? t("stepsPaused") : t("steps")}</p>
        <Field label={t("email")} hint={t("emailHint")} error={failure}>
          {(control) => (
            <Input
              {...control}
              type="email"
              name="email"
              value={email}
              autoComplete="off"
              onChange={(event) => {
                setEmail(event.target.value);
                setFailure(undefined);
              }}
            />
          )}
        </Field>
        <Button
          type="button"
          variant="danger"
          className="self-start"
          disabled={email.trim() === ""}
          onClick={() => {
            setOpen(true);
          }}
        >
          {t("open")}
        </Button>
      </CardContent>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t("dialogTitle", { name: clientName })}
        description={t("explain", { name: clientName })}
        confirmLabel={t("confirm")}
        cancelLabel={t("cancel")}
        confirmText={clientName}
        pending={pending}
        onConfirm={confirm}
      />
    </Card>
  );
}
