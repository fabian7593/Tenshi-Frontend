"use client";

import { Copy, Download } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState, useState, useTransition } from "react";
import { Button, Checkbox, InlineAlert, OtpInput, Stepper, toast } from "@/components/ui";
import { confirmTwoFactorAction, startTwoFactorAction } from "../actions/security";
import type { AccountState } from "../schemas";
import { FormStatus } from "./form-status";

type Setup = NonNullable<AccountState["setup"]>;

/** Wizard of three steps: scan the QR (or type the key), confirm with a code, save the recovery codes. */
export function TwoFactorSetup({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const t = useTranslations("account.twoFactor");
  const [setup, setSetup] = useState<Setup | null>(null);
  const [failure, setFailure] = useState<AccountState>({});
  const [starting, startTransition] = useTransition();
  const [state, confirm, confirming] = useActionState<AccountState, FormData>(
    confirmTwoFactorAction,
    {},
  );
  const [saved, setSaved] = useState(false);
  const codes = state.recoveryCodes;
  const step = codes !== undefined ? 2 : setup !== null ? 1 : 0;

  const begin = () => {
    startTransition(async () => {
      const result = await startTwoFactorAction();
      if (result.setup === undefined) setFailure(result);
      else setSetup(result.setup);
    });
  };
  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    toast({ title: t("copied"), tone: "success" });
  };
  const download = (list: readonly string[]) => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([list.join("\n") + "\n"], { type: "text/plain" }));
    link.download = "recovery-codes.txt";
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <div className="flex flex-col gap-5">
      <Stepper
        label={t("stepsLabel")}
        current={step}
        steps={[
          { id: "scan", label: t("steps.scan") },
          { id: "confirm", label: t("steps.confirm") },
          { id: "save", label: t("steps.save") },
        ]}
      />
      {step === 0 ? (
        <div className="flex flex-col items-start gap-4">
          <FormStatus state={failure} />
          <p className="text-sm text-muted">{t("startBody")}</p>
          <div className="flex gap-2">
            <Button variant="primary" loading={starting} onClick={begin}>
              {t("start")}
            </Button>
            <Button variant="ghost" onClick={onCancel}>
              {t("cancel")}
            </Button>
          </div>
        </div>
      ) : null}
      {step === 1 && setup !== null ? (
        <form action={confirm} className="flex flex-col gap-5">
          <p className="text-sm text-muted">{t("scanBody")}</p>
          <div className="flex flex-wrap items-start gap-5">
            {/* A data URL made by the server: the optimizer of next/image has nothing to do here */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={setup.qr}
              alt={t("qrAlt")}
              width={224}
              height={224}
              className="rounded-md border border-border bg-white"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <span className="text-[13px] font-semibold text-muted">{t("manualKey")}</span>
              <code className="break-all rounded-md bg-surface-2 px-3 py-2 font-mono text-sm">
                {setup.secret}
              </code>
              <Button
                variant="secondary"
                size="sm"
                className="self-start"
                onClick={() => {
                  void copy(setup.secret);
                }}
              >
                <Copy aria-hidden="true" />
                {t("copy")}
              </Button>
            </div>
          </div>
          <FormStatus state={state} />
          <div className="flex flex-col gap-2">
            <span className="text-sm font-semibold">{t("codeLabel")}</span>
            <OtpInput
              name="code"
              label={t("codeLabel")}
              invalid={state.error !== undefined || state.fields !== undefined}
              focusOnMount
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" variant="primary" loading={confirming}>
              {t("confirm")}
            </Button>
            <Button variant="ghost" onClick={onCancel}>
              {t("cancel")}
            </Button>
          </div>
        </form>
      ) : null}
      {step === 2 && codes !== undefined ? (
        <div className="flex flex-col gap-4">
          <InlineAlert tone="warning">{t("saveBody")}</InlineAlert>
          <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 font-mono text-sm sm:grid-cols-2">
            {codes.map((code) => (
              <li key={code} className="rounded-md bg-surface-2 px-3 py-2">
                {code}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                void copy(codes.join("\n"));
              }}
            >
              <Copy aria-hidden="true" />
              {t("copyAll")}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                download(codes);
              }}
            >
              <Download aria-hidden="true" />
              {t("download")}
            </Button>
          </div>
          <Checkbox
            label={t("savedCheck")}
            checked={saved}
            onChange={(event) => {
              setSaved(event.target.checked);
            }}
          />
          <Button variant="primary" disabled={!saved} onClick={onDone} className="self-start">
            {t("done")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
