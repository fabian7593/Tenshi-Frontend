"use client";

import { Download, Trash2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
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
import Link from "@/components/ui/link";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { useFileAddress } from "@/lib/drawn-for/use-file-address";
import { useHelp } from "@/lib/i18n/use-help";
import { deleteAccountAction, setConsentAction } from "../actions/privacy";
import { LEGAL_KINDS, type LegalKind, type LegalLink } from "@/features/legal";
import type { Consent } from "../dal/privacy";
import type { AccountState } from "../schemas";
import { SectionCard } from "./section-card";

/**
 * A text the person accepted to have the account: when, and where to read it. It is not a switch: taking it back would
 * only close the app until it is accepted again; who no longer agrees deletes the account, right below.
 */
function AcceptedText({
  kind,
  when,
  link,
}: {
  kind: LegalKind;
  when: string | null;
  link: LegalLink;
}) {
  const t = useTranslations("account.privacy.consents");
  const format = useFormatter();
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-surface-2 p-4">
      <div className="flex flex-col">
        <span className="font-semibold">{t(`${kind}.title`)}</span>
        <span className="text-[13px] text-muted">
          {when === null
            ? t("accepted")
            : t("acceptedOn", { date: format.dateTime(new Date(when), { dateStyle: "long" }) })}
        </span>
      </div>
      <a
        href={link.href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t("readText", { text: t(`${kind}.title`) })}
        className="inline-flex min-h-11 items-center text-sm font-medium"
      >
        {t("read")}
      </a>
    </li>
  );
}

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
  const help = useHelp("account.help");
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
          <Field label={t("password")} {...help("deletePassword", t("password"))}>
            {(control) => (
              <PasswordInput {...control} name="password" autoComplete="current-password" />
            )}
          </Field>
          {twoFactor ? (
            <Field label={t("code")} {...help("deleteCode", t("code"))} hint={t("codeHint")}>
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
  links,
  news = false,
  email,
  twoFactor,
}: {
  consents: readonly Consent[];
  /** Where each legal text is read. */
  links: Record<LegalKind, LegalLink>;
  /** The news have their switch in Preferences: one place for them, so here is only the way there. */
  news?: boolean;
  email: string;
  twoFactor: boolean;
}) {
  const t = useTranslations("account.privacy");
  const fileOf = useFileAddress();
  const accepted = LEGAL_KINDS.flatMap((kind) => {
    const found = consents.find((item) => item.type === kind && item.active);
    return found === undefined ? [] : [{ kind, when: found.grantedAt }];
  });
  const marketing = consents.some((item) => item.type === "marketing" && item.active);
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
          {accepted.map((item) => (
            <AcceptedText
              key={item.kind}
              kind={item.kind}
              when={item.when}
              link={links[item.kind]}
            />
          ))}
          {news ? (
            <li className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-surface-2 p-4">
              <div className="flex flex-col">
                <span className="font-semibold">{t("consents.marketing.title")}</span>
                <span className="text-[13px] text-muted">{t("consents.newsElsewhere")}</span>
              </div>
              <Link href="/account/preferences" className="text-sm font-medium">
                {t("consents.newsGo")}
              </Link>
            </li>
          ) : (
            <ConsentRow type="marketing" active={marketing} />
          )}
        </ul>
      </SectionCard>
      <SectionCard title={t("delete.sectionTitle")} description={t("delete.sectionBody")}>
        <InlineAlert tone="warning">{t("delete.warning")}</InlineAlert>
        <DeleteAccount email={email} twoFactor={twoFactor} />
      </SectionCard>
    </div>
  );
}
