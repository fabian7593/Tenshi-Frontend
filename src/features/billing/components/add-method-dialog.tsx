"use client";

import { Loader2, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Stripe, StripeElements, StripePaymentElement } from "@stripe/stripe-js";
import { Button, Dialog, InlineAlert, Select } from "@/components/ui";
import { confirmAddMethodAction, startAddMethodAction } from "../actions/payment-methods";
import type { AddStart } from "../dal/payment-methods";
import { loadStripeSdk, type StripeLoader } from "./provider-sdk";

export const METHODS_PAGE = "/billing/payment-methods";

/** Where a provider that opens its own page brings the person back: this page, which then confirms the method. */
export const returnAddress = (id: number): string => `${METHODS_PAGE}?added=${String(id)}`;

type Step =
  | { kind: "choose" }
  | { kind: "starting" }
  | { kind: "open"; start: AddStart }
  | { kind: "failed" };

/**
 * The card is typed in the element of the provider (Stripe's Payment Element in setup mode: a card, or Apple Pay and
 * Google Pay where the device has them), never in this web. Saving charges nothing; the bank may ask to approve it.
 */
function StripeSetup({
  start,
  onSaved,
  load = loadStripeSdk,
}: {
  start: AddStart;
  onSaved: () => void;
  load?: StripeLoader;
}) {
  const t = useTranslations("billing.methods.add");
  const holder = useRef<HTMLDivElement>(null);
  const [stripe, setStripe] = useState<Stripe | null>(null);
  const [elements, setElements] = useState<StripeElements | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "saving" | "failed" | "unavailable">(
    "loading",
  );

  useEffect(() => {
    const key = start.publishableKey;
    const secret = start.clientSecret;
    if (key === null || secret === null) return;
    let element: StripePaymentElement | null = null;
    const run = new AbortController();
    void (async () => {
      try {
        const sdk = await load(key);
        if (run.signal.aborted) return;
        if (sdk === null || holder.current === null) {
          setState("unavailable");
          return;
        }
        const made = sdk.elements({ clientSecret: secret });
        element = made.create("payment", { wallets: { applePay: "auto", googlePay: "auto" } });
        element.mount(holder.current);
        setStripe(sdk);
        setElements(made);
        setState("ready");
      } catch {
        if (!run.signal.aborted) setState("unavailable");
      }
    })();
    return () => {
      run.abort();
      element?.destroy();
    };
  }, [start.clientSecret, start.publishableKey, load]);

  const save = async () => {
    if (stripe === null || elements === null || state === "saving") return;
    setState("saving");
    try {
      const result = await stripe.confirmSetup({
        elements,
        confirmParams: { return_url: `${window.location.origin}${returnAddress(start.id)}` },
        redirect: "if_required",
      });
      if (result.error !== undefined) {
        setState("failed");
        return;
      }
      onSaved();
    } catch {
      setState("failed");
    }
  };

  if (state === "unavailable") return <InlineAlert tone="warning">{t("unavailable")}</InlineAlert>;
  return (
    <div className="flex flex-col gap-4" data-testid="method-element">
      <p className="m-0 inline-flex items-center gap-2 text-sm text-muted">
        <ShieldCheck aria-hidden="true" className="size-4 shrink-0" />
        {t("secure")}
      </p>
      {state === "loading" ? (
        <p className="m-0 inline-flex items-center gap-2 text-sm text-muted" role="status">
          <Loader2 aria-hidden="true" className="size-4 animate-spin" />
          {t("loading")}
        </p>
      ) : null}
      <div ref={holder} aria-label={t("elementLabel")} />
      {state === "failed" ? (
        <InlineAlert tone="danger">
          <p className="m-0" role="alert">
            {t("declined")}
          </p>
        </InlineAlert>
      ) : null}
      <Button
        variant="primary"
        loading={state === "saving"}
        disabled={state === "loading"}
        onClick={() => void save()}
        data-testid="method-save"
      >
        {t("save")}
      </Button>
    </div>
  );
}

/** The test provider's page inside a frame: when it says it ended, the method is confirmed with the backend. */
function TestFrame({ url, onSaved }: { url: string; onSaved: () => void }) {
  const t = useTranslations("billing.methods.add");
  useEffect(() => {
    let origin: string | null = null;
    try {
      origin = new URL(url).origin;
    } catch {
      origin = null;
    }
    const listen = (event: MessageEvent) => {
      if (origin === null || event.origin !== origin) return;
      onSaved();
    };
    window.addEventListener("message", listen);
    return () => {
      window.removeEventListener("message", listen);
    };
  }, [url, onSaved]);
  return (
    <iframe
      title={t("frameTitle")}
      src={url}
      className="h-[22rem] w-full rounded-md border border-border bg-surface"
      referrerPolicy="no-referrer"
      sandbox="allow-scripts allow-forms allow-same-origin"
      data-testid="method-frame"
    />
  );
}

/** "Add a payment method": the provider (when there is more than one), then its element, page or test frame. */
export function AddMethodDialog({
  providers,
  open,
  onOpenChange,
  onSaved,
}: {
  providers: readonly string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Saved in place; [already] when the provider answered a card that was saved before. */
  onSaved?: (already: boolean) => void;
}) {
  const t = useTranslations("billing.methods.add");
  const names = useTranslations("billing.checkout.providers");
  const router = useRouter();
  const [provider, setProvider] = useState(providers[0] ?? "");
  const [step, setStep] = useState<Step>({ kind: "choose" });
  const [confirming, setConfirming] = useState(false);
  const label = (code: string) => (names.has(code) ? names(code) : code);

  const reset = (next: boolean) => {
    if (!next) setStep({ kind: "choose" });
    onOpenChange(next);
  };

  const begin = async () => {
    setStep({ kind: "starting" });
    const answer = await startAddMethodAction(provider);
    if (!answer.ok) {
      setStep({ kind: "failed" });
      return;
    }
    const start = answer.value;
    // A provider that opens its own page: the person leaves, and this page confirms on the way back
    if (start.clientSecret === null && start.iframeUrl === null && start.url !== null) {
      window.location.assign(start.url);
      return;
    }
    setStep({ kind: "open", start });
  };

  const saved = async (id: number) => {
    if (confirming) return;
    setConfirming(true);
    // An element saved it in place (Stripe reads its SetupIntent): there is no way back to pass on
    const answer = await confirmAddMethodAction(id, {});
    setConfirming(false);
    if (!answer.ok) {
      setStep({ kind: "failed" });
      return;
    }
    reset(false);
    onSaved?.(answer.value.id !== id);
    router.refresh();
  };

  return (
    <Dialog open={open} onOpenChange={reset} title={t("title")} description={t("description")}>
      <div className="flex flex-col gap-4" data-testid="add-method">
        {step.kind === "choose" || step.kind === "starting" || step.kind === "failed" ? (
          <>
            {providers.length > 1 ? (
              <Select
                label={t("provider")}
                value={provider}
                onValueChange={setProvider}
                options={providers.map((code) => ({ value: code, label: label(code) }))}
              />
            ) : null}
            {step.kind === "failed" ? (
              <InlineAlert tone="danger">
                <p className="m-0" role="alert">
                  {t("failed")}
                </p>
              </InlineAlert>
            ) : null}
            <Button
              variant="primary"
              loading={step.kind === "starting"}
              onClick={() => void begin()}
              data-testid="method-start"
            >
              {t("continue")}
            </Button>
          </>
        ) : step.start.clientSecret !== null && step.start.publishableKey !== null ? (
          <StripeSetup start={step.start} onSaved={() => void saved(step.start.id)} />
        ) : step.start.iframeUrl !== null ? (
          <TestFrame url={step.start.iframeUrl} onSaved={() => void saved(step.start.id)} />
        ) : (
          <InlineAlert tone="warning">{t("unavailable")}</InlineAlert>
        )}
        {confirming ? (
          <p className="m-0 inline-flex items-center gap-2 text-sm text-muted" role="status">
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
            {t("confirming")}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}
