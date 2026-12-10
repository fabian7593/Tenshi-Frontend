"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Badge, Button, ConfirmDialog, InfoTip, toast } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { pauseClientAction } from "../actions/clients";
import type { PausedReason } from "../schemas";

/** The "Paused" badge of a client space, with a note on why and who resumes it. */
export function PausedBadge({ reason }: { reason: PausedReason | null }) {
  const t = useTranslations("agency.pause");
  return (
    <span className="inline-flex items-center gap-1" data-testid="client-paused">
      <Badge tone="neutral">{t("badge")}</Badge>
      <InfoTip
        label={t("about")}
        help={reason === "plan_limit" ? t("helpPlan") : t("helpManual")}
      />
    </span>
  );
}

/**
 * Pause or resume a client space, from its row or its page. Pausing asks first (a short confirmation: nobody enters
 * until it is resumed, nothing is deleted); resuming needs a free client space in the plan. Without one
 * (`402 client_workspaces_limit`) the one plan sheet of the app offers to change the plan (to who may), as when a client is
 * created; the help of the "Paused" badge already says it can be resumed when there is room.
 */
export function usePauseClient() {
  const t = useTranslations("agency.pause");
  const errors = useErrorText();
  const [asking, setAsking] = useState<{ id: string; name: string } | null>(null);
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [pending, startTransition] = useTransition();

  const run = (id: string, name: string, pause: boolean) => {
    setFailure(undefined);
    startTransition(async () => {
      const result = await pauseClientAction(id, pause);
      if (result.ok === true) {
        setAsking(null);
        toast({ title: pause ? t("paused", { name }) : t("resumed", { name }), tone: "success" });
        return;
      }
      if (pause) setFailure(errors.text(result.view));
      // Without room the plan sheet of the app already speaks (as when a client is created): one message, never two
      else if (result.view?.reason !== "client_workspaces_limit")
        toast({ title: errors.text(result.view), tone: "danger" });
    });
  };

  const dialogs = (
    <ConfirmDialog
      open={asking !== null}
      onOpenChange={(open) => {
        if (!open) {
          setAsking(null);
          setFailure(undefined);
        }
      }}
      title={t("confirmTitle", { name: asking?.name ?? "" })}
      description={t("confirmBody")}
      confirmLabel={t("pause")}
      cancelLabel={t("cancel")}
      confirmVariant="primary"
      pending={pending}
      error={failure}
      onConfirm={() => {
        if (asking !== null) run(asking.id, asking.name, true);
      }}
    />
  );

  return {
    pending,
    dialogs,
    askPause: (id: string, name: string) => {
      setFailure(undefined);
      setAsking({ id, name });
    },
    resume: (id: string, name: string) => {
      run(id, name, false);
    },
  };
}

/** The buttons of the page of one space: "Pause" (with its confirmation) or "Resume". */
export function PauseButton({ id, name, paused }: { id: string; name: string; paused: boolean }) {
  const t = useTranslations("agency.pause");
  const control = usePauseClient();
  return (
    <>
      <Button
        variant="secondary"
        loading={control.pending}
        data-testid={paused ? "client-resume" : "client-pause"}
        onClick={() => {
          if (paused) control.resume(id, name);
          else control.askPause(id, name);
        }}
      >
        {paused ? t("resume") : t("pause")}
      </Button>
      {control.dialogs}
    </>
  );
}
