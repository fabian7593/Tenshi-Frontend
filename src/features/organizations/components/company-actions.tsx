"use client";

import { LifeBuoy, Pause, Pencil, Play } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button, ConfirmDialog, Dialog } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { useFieldHelp } from "@/lib/i18n/use-field-help";
import type { CompanyActions } from "../console-rules";
import type { CompanyState } from "../schemas";
import { CompanyNameForm } from "./company-name-form";
import { ReasonDialog } from "./reason-dialog";

type Form = (previous: CompanyState, formData: FormData) => Promise<CompanyState>;

export interface CompanyActionHandlers {
  rename: Form;
  suspend: Form;
  reactivate: () => Promise<CompanyState>;
  support: Form;
}

type Open = "rename" | "suspend" | "reactivate" | "support" | null;

/**
 * The buttons of the detail page of a company and the dialog each one opens: one action at a time, each with only
 * what it needs. `actions` says which buttons exist for this status and these permissions (the backend asks again).
 */
export function CompanyActionBar({
  name,
  actions,
  supportMode,
  supportMinutes,
  handlers,
}: {
  name: string;
  actions: CompanyActions;
  /** What a visit may do in this app (`support_access`): the dialog says it before the person enters. */
  supportMode: "read" | "write";
  /** How long the visit lasts (`support_session_minutes`), said in the dialog. */
  supportMinutes: number;
  handlers: CompanyActionHandlers;
}) {
  const t = useTranslations("organizations.console");
  const errors = useErrorText();
  const help = useFieldHelp("organizations.help");
  const [open, setOpen] = useState<Open>(null);
  const [pending, startTransition] = useTransition();
  const [failure, setFailure] = useState<CompanyState["view"]>(undefined);
  const close = () => {
    setOpen(null);
    setFailure(undefined);
  };
  const reactivate = () => {
    startTransition(async () => {
      const result = await handlers.reactivate();
      if (result.ok === true) close();
      else setFailure(result.view);
    });
  };
  return (
    <>
      {actions.support ? (
        <Button
          variant={actions.reactivate ? "secondary" : "primary"}
          onClick={() => {
            setOpen("support");
          }}
        >
          <LifeBuoy aria-hidden="true" />
          {t("actions.support")}
        </Button>
      ) : null}
      {actions.rename ? (
        <Button
          variant="secondary"
          onClick={() => {
            setOpen("rename");
          }}
        >
          <Pencil aria-hidden="true" />
          {t("actions.rename")}
        </Button>
      ) : null}
      {actions.suspend ? (
        <Button
          variant="secondary"
          onClick={() => {
            setOpen("suspend");
          }}
        >
          <Pause aria-hidden="true" />
          {t("actions.suspend")}
        </Button>
      ) : null}
      {actions.reactivate ? (
        <Button
          variant="primary"
          onClick={() => {
            setOpen("reactivate");
          }}
        >
          <Play aria-hidden="true" />
          {t("actions.reactivate")}
        </Button>
      ) : null}

      {actions.rename ? (
        <Dialog
          open={open === "rename"}
          onOpenChange={(next) => {
            if (!next) close();
          }}
          title={t("rename.title", { name })}
          description={t("rename.body")}
        >
          <CompanyNameForm
            action={handlers.rename}
            initialName={name}
            submitLabel={t("rename.save")}
            onSaved={close}
          />
        </Dialog>
      ) : null}

      {actions.suspend ? (
        <ReasonDialog
          open={open === "suspend"}
          onOpenChange={(next) => {
            if (!next) close();
          }}
          title={t("suspend.title", { name })}
          description={t("suspend.effects")}
          label={t("reasonLabel")}
          hint={t("suspend.hint")}
          help={help("suspendReason", t("reasonLabel"))}
          submitLabel={t("suspend.confirm")}
          submitVariant="danger"
          action={handlers.suspend}
        />
      ) : null}

      {actions.reactivate ? (
        <ConfirmDialog
          open={open === "reactivate"}
          onOpenChange={(next) => {
            if (!next) close();
          }}
          title={t("reactivate.title", { name })}
          description={t("reactivate.body")}
          confirmLabel={t("reactivate.confirm")}
          confirmVariant="primary"
          cancelLabel={t("reasonDialog.cancel")}
          pending={pending}
          error={failure === undefined ? undefined : errors.text(failure)}
          onConfirm={reactivate}
        />
      ) : null}

      {actions.support ? (
        <ReasonDialog
          open={open === "support"}
          onOpenChange={(next) => {
            if (!next) close();
          }}
          title={t("support.title", { name })}
          description={t(`support.mode.${supportMode}`)}
          summary={t("support.rules", { minutes: supportMinutes })}
          label={t("support.reasonLabel")}
          hint={t("support.hint")}
          help={help("supportReason", t("support.reasonLabel"))}
          submitLabel={t("support.confirm")}
          action={handlers.support}
        />
      ) : null}
    </>
  );
}
