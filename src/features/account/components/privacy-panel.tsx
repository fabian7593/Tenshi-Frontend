"use client";

import { Download, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState, useState, useTransition } from "react";
import {
  Button,
  ConfirmDialog,
  Field,
  InlineAlert,
  Input,
  PasswordInput,
  Switch,
  toast,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { useFileAddress } from "@/lib/drawn-for/use-file-address";
import { deleteAccountAction, setConsentAction } from "../actions/privacy";
import type { Consent } from "../dal/privacy";
import { CONSENT_TYPES, type AccountState } from "../schemas";
import { SectionCard } from "./section-card";

function ConsentRow({ type, active }: { type: string; active: boolean }) {
  const t = useTranslations("account.privacy.consents");
  const status = useTranslations("account.status");
  const errors = useErrorText();
  const [pending, startTransition] = useTransition();
  return (
    <li className="flex items-center justify-between gap-4 rounded-md border border-border bg-surface-2 p-4">
      <div className="flex flex-col">
        <span className="font-semibold">{t(`${type}.title`)}</span>
        <span className="text-[13px] text-muted">{t(`${type}.body`)}</span>
      </div>
      <Switch
        label={t(`${type}.title`)}
        checked={active}
        disabled={pending}
        onCheckedChange={(granted) => {
          startTransition(async () => {
            const result = await setConsentAction({ type, granted });
            if (result.ok !== true)
              toast({
                title:
                  result.backend === undefined
                    ? status(result.error ?? "unavailable")
                    : errors.text(result.backend),
                tone: "danger",
              });
          });
        }}
      />
    </li>
  );
}

/** Asks for the typed email, and the password (or the 2FA code), before the account is deleted for good. */
function DeleteAccount({ email, twoFactor }: { email: string; twoFactor: boolean }) {
  const t = useTranslations("account.privacy.delete");
  const errors = useErrorText();
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<AccountState, FormData>(deleteAccountAction, {});
  const [, startTransition] = useTransition();
  const submit = (typed: string) => {
    const form = document.getElementById("delete-account-form");
    if (!(form instanceof HTMLFormElement)) return;
    const data = new FormData(form);
    data.set("confirmation", typed);
    startTransition(() => {
      action(data);
    });
  };
  return (
    <>
      <Button
        variant="danger"
        className="self-start"
        onClick={() => {
          setOpen(true);
        }}
      >
        <Trash2 aria-hidden="true" />
        {t("action")}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t("title")}
        description={t("body")}
        confirmLabel={t("confirm")}
        cancelLabel={t("cancel")}
        confirmText={email}
        pending={pending}
        error={
          state.error === undefined
            ? undefined
            : state.backend === undefined
              ? t("failed")
              : errors.text(state.backend)
        }
        onConfirm={submit}
      >
        <form id="delete-account-form" className="flex flex-col gap-4">
          <Field label={t("password")}>
            {(control) => (
              <PasswordInput {...control} name="password" autoComplete="current-password" />
            )}
          </Field>
          {twoFactor ? (
            <Field label={t("code")} hint={t("codeHint")}>
              {(control) => (
                <Input {...control} name="code" inputMode="numeric" autoComplete="one-time-code" />
              )}
            </Field>
          ) : null}
        </form>
      </ConfirmDialog>
    </>
  );
}
/** Privacy: export, consents and deleting the account. */
export function PrivacyPanel({
  consents,
  email,
  twoFactor,
}: {
  consents: readonly Consent[];
  email: string;
  twoFactor: boolean;
}) {
  const t = useTranslations("account.privacy");
  const fileOf = useFileAddress();
  const active = new Map(consents.map((item) => [item.type, item.active]));
  return (
    <div className="flex flex-col gap-5">
      <SectionCard title={t("export.title")} description={t("export.body")}>
        <Button asChild variant="secondary" className="self-start">
          <a href={fileOf("/account/privacy/export")}>
            <Download aria-hidden="true" />
            {t("export.action")}
          </a>
        </Button>
      </SectionCard>
      <SectionCard title={t("consents.title")} description={t("consents.body")}>
        <ul aria-label={t("consents.title")} className="m-0 flex list-none flex-col gap-3 p-0">
          {CONSENT_TYPES.map((type) => (
            <ConsentRow key={type} type={type} active={active.get(type) === true} />
          ))}
        </ul>
      </SectionCard>
      <SectionCard title={t("delete.sectionTitle")} description={t("delete.sectionBody")}>
        <InlineAlert tone="warning">{t("delete.warning")}</InlineAlert>
        <DeleteAccount email={email} twoFactor={twoFactor} />
      </SectionCard>
    </div>
  );
}
