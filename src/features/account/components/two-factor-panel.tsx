"use client";

import { submitKeeping } from "@/components/ui";
import { ShieldCheck, ShieldOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useHelp } from "@/lib/i18n/use-help";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { Badge, Button, Dialog, Field, InlineAlert, Input, PasswordInput } from "@/components/ui";
import { disableTwoFactorAction } from "../actions/security";
import type { TwoFactorStatus } from "../dal/security";
import type { AccountState } from "../schemas";
import { FormStatus } from "./form-status";
import { SectionCard } from "./section-card";
import { TwoFactorSetup } from "./two-factor-setup";

/** Turning 2FA off asks for the password and a valid code. */
function DisableDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("account.twoFactor");
  const help = useHelp("account.help");
  const fields = useTranslations("auth.fields");
  const [state, action, pending] = useActionState<AccountState, FormData>(
    disableTwoFactorAction,
    {},
  );
  const missing = state.fields?.password;
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("disableTitle")}
      description={t("disableBody")}
    >
      <form onSubmit={submitKeeping(action)} className="flex flex-col gap-4">
        <FormStatus state={state} />
        <Field
          label={t("password")}
          {...help("currentPassword", t("password"))}
          error={missing === undefined ? undefined : fields(missing)}
          required
        >
          {(control) => (
            <PasswordInput {...control} name="password" autoComplete="current-password" />
          )}
        </Field>
        <Field
          label={t("codeLabel")}
          {...help("code", t("codeLabel"))}
          required
          error={state.fields?.code === undefined ? undefined : fields(state.fields.code)}
        >
          {(control) => (
            <Input {...control} name="code" inputMode="numeric" autoComplete="one-time-code" />
          )}
        </Field>
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              onOpenChange(false);
            }}
          >
            {t("cancel")}
          </Button>
          <Button type="submit" variant="danger" loading={pending}>
            {t("disableConfirm")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Two-factor authentication: its state, the setup wizard and the way to turn it off. */
export function TwoFactorPanel({ status }: { status: TwoFactorStatus }) {
  const t = useTranslations("account.twoFactor");
  const router = useRouter();
  const [setting, setSetting] = useState(false);
  const [disabling, setDisabling] = useState(false);
  const Icon = status.enabled ? ShieldCheck : ShieldOff;
  return (
    <SectionCard title={t("title")} description={t("description")}>
      <div className="flex flex-wrap items-center gap-3">
        <Icon
          className={status.enabled ? "size-5 text-success" : "size-5 text-muted"}
          aria-hidden="true"
        />
        <Badge tone={status.enabled ? "success" : "neutral"}>
          {status.enabled ? t("statusOn") : t("statusOff")}
        </Badge>
        {status.enabled ? (
          <span className="text-sm text-muted">
            {t("recoveryLeft", { count: status.recoveryCodesLeft })}
          </span>
        ) : null}
      </div>
      {status.requiredByRole && !status.enabled ? (
        <InlineAlert tone="warning">{t("requiredByRole")}</InlineAlert>
      ) : null}
      {setting ? (
        <TwoFactorSetup
          onCancel={() => {
            setSetting(false);
          }}
          onDone={() => {
            setSetting(false);
            router.refresh();
          }}
        />
      ) : status.enabled ? (
        <>
          <Button
            variant="secondary"
            className="self-start"
            onClick={() => {
              setDisabling(true);
            }}
          >
            {t("turnOff")}
          </Button>
          <DisableDialog open={disabling} onOpenChange={setDisabling} />
        </>
      ) : (
        <Button
          variant="primary"
          className="self-start"
          onClick={() => {
            setSetting(true);
          }}
        >
          {t("turnOn")}
        </Button>
      )}
    </SectionCard>
  );
}
