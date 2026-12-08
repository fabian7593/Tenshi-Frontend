"use client";

import { Loader2, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Stripe, StripeElements, StripePaymentElement } from "@stripe/stripe-js";
import { Button, InlineAlert } from "@/components/ui";
import { frameMessageIsOurs, frameOriginOf, returnPathOf } from "../frame-rules";
import type { CheckoutOutcome } from "../payment-rules";
import { loadStripeSdk, type StripeLoader } from "./provider-sdk";

type Embedded = Extract<CheckoutOutcome, { kind: "embedded" }>;
type Authenticate = Extract<CheckoutOutcome, { kind: "authenticate" }>;

/** The color scheme the provider draws its element in: the theme of the page, read when the element opens. */
function schemeNow(): "night" | "stripe" {
  if (typeof document === "undefined") return "stripe";
  const theme = document.documentElement.getAttribute("data-theme");
  if (theme === "dark") return "night";
  if (theme === "light") return "stripe";
  return typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "night"
    : "stripe";
}

/**
 * The card inside the element of the provider (Stripe Payment Element). The card number is typed in a frame of Stripe: it
 * never touches this web or the backend (the standard way to keep the PCI scope at SAQ A). After the payment the person
 * goes to the page every checkout comes back to, which asks the backend how it ended: this panel never says "paid".
 */
export function StripeElementPanel({
  outcome,
  onOther,
  load = loadStripeSdk,
}: {
  outcome: Embedded;
  /** Pay another way: the payment that waits is canceled and the form comes back. */
  onOther: () => void;
  load?: StripeLoader;
}) {
  const t = useTranslations("billing.checkout.panel");
  const router = useRouter();
  const holder = useRef<HTMLDivElement>(null);
  const [stripe, setStripe] = useState<Stripe | null>(null);
  const [elements, setElements] = useState<StripeElements | null>(null);
  // Without the public key or the secret there is nothing to open: it says so at once, with no SDK loaded
  const missing = outcome.publishableKey === null || outcome.clientSecret === null;
  const [state, setState] = useState<"loading" | "ready" | "paying" | "unavailable" | "failed">(
    missing ? "unavailable" : "loading",
  );

  useEffect(() => {
    const key = outcome.publishableKey;
    const secret = outcome.clientSecret;
    if (key === null || secret === null) return;
    let element: StripePaymentElement | null = null;
    // The cleanup aborts it while the load is awaited
    const run = new AbortController();
    // A function: the flag changes while an `await` is pending, which a plain read would not show to the type checker
    const gone = (): boolean => run.signal.aborted;
    void (async () => {
      try {
        const sdk = await load(key);
        if (gone()) return;
        if (sdk === null || holder.current === null) {
          setState("unavailable");
          return;
        }
        const made = sdk.elements({
          clientSecret: secret,
          appearance: { theme: schemeNow() },
        });
        element = made.create("payment");
        element.mount(holder.current);
        setStripe(sdk);
        setElements(made);
        setState("ready");
      } catch {
        if (!gone()) setState("unavailable");
      }
    })();
    return () => {
      run.abort();
      element?.destroy();
    };
  }, [outcome.clientSecret, outcome.publishableKey, load]);

  const pay = async () => {
    if (stripe === null || elements === null || state === "paying") return;
    setState("paying");
    try {
      const result = await stripe.confirmPayment({
        elements,
        confirmParams: {
          return_url: `${window.location.origin}${returnPathOf(outcome.payment.reference)}`,
        },
        redirect: "if_required",
      });
      if (result.error !== undefined) {
        setState("failed");
        return;
      }
      router.push(returnPathOf(outcome.payment.reference));
    } catch {
      setState("failed");
    }
  };

  if (state === "unavailable")
    return (
      <div className="flex flex-col gap-3" data-testid="panel-unavailable">
        <InlineAlert tone="warning">{t("unavailable")}</InlineAlert>
        <Button variant="secondary" onClick={onOther}>
          {t("other")}
        </Button>
      </div>
    );
  return (
    <div className="flex flex-col gap-4" data-testid="panel-element">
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
          <p className="m-0" role="alert" data-testid="panel-failed">
            {t("failed")}
          </p>
        </InlineAlert>
      ) : null}
      <Button
        variant="primary"
        size="lg"
        className="w-full"
        loading={state === "paying"}
        disabled={state === "loading"}
        onClick={() => void pay()}
        data-testid="panel-pay"
      >
        {t("pay")}
      </Button>
      <Button variant="ghost" size="sm" onClick={onOther} disabled={state === "paying"}>
        {t("other")}
      </Button>
    </div>
  );
}

/**
 * 3-D Secure with the SDK of the provider (`handleNextAction` with the `client_secret`): the bank asks the person in its
 * own frame. When it ends, the person goes to the page every checkout comes back to, which asks the backend.
 */
export function StripeAuthenticatePanel({
  outcome,
  onOther,
  load = loadStripeSdk,
}: {
  outcome: Authenticate;
  onOther: () => void;
  load?: StripeLoader;
}) {
  const t = useTranslations("billing.checkout.panel");
  const router = useRouter();
  const [state, setState] = useState<"working" | "failed" | "unavailable">(
    outcome.publishableKey === null ? "unavailable" : "working",
  );
  const [round, setRound] = useState(0);

  useEffect(() => {
    const key = outcome.publishableKey;
    if (key === null) return;
    const run = new AbortController();
    // A function: the flag changes while an `await` is pending, which a plain read would not show to the type checker
    const gone = (): boolean => run.signal.aborted;
    void (async () => {
      try {
        const sdk = await load(key);
        if (gone()) return;
        if (sdk === null) {
          setState("unavailable");
          return;
        }
        const result = await sdk.handleNextAction({ clientSecret: outcome.clientSecret });
        if (gone()) return;
        if (result.error) setState("failed");
        else router.push(returnPathOf(outcome.payment.reference));
      } catch {
        if (!gone()) setState("failed");
      }
    })();
    return () => {
      run.abort();
    };
  }, [
    outcome.clientSecret,
    outcome.publishableKey,
    outcome.payment.reference,
    load,
    router,
    round,
  ]);

  return (
    <div className="flex flex-col gap-3" data-testid="panel-authenticate">
      {state === "working" ? (
        <p className="m-0 inline-flex items-center gap-2" role="status">
          <Loader2 aria-hidden="true" className="size-4 animate-spin" />
          {t("authenticating")}
        </p>
      ) : (
        <InlineAlert tone={state === "failed" ? "danger" : "warning"}>
          <p className="m-0" role="alert">
            {state === "failed" ? t("authFailed") : t("unavailable")}
          </p>
        </InlineAlert>
      )}
      {state === "failed" ? (
        <Button
          variant="primary"
          onClick={() => {
            setState("working");
            setRound((value) => value + 1);
          }}
        >
          {t("retry")}
        </Button>
      ) : null}
      <Button variant="ghost" size="sm" onClick={onOther}>
        {t("other")}
      </Button>
    </div>
  );
}

/**
 * The embedded page of the TEST provider: a page of the backend in an iframe. It tells this page what the person pressed
 * with `postMessage`; the message is accepted only from the origin of the frame and only when it speaks of this payment,
 * and it is never taken as the result: the person goes to the page every checkout comes back to, which asks the backend.
 */
export function TestFramePanel({ outcome, onOther }: { outcome: Embedded; onOther: () => void }) {
  const t = useTranslations("billing.checkout.panel");
  const router = useRouter();
  const url = outcome.iframeUrl;
  const origin = frameOriginOf(url);

  useEffect(() => {
    if (url === null) return;
    const listen = (event: MessageEvent) => {
      if (!frameMessageIsOurs({ origin: event.origin, data: event.data }, url)) return;
      router.push(returnPathOf(outcome.payment.reference));
    };
    window.addEventListener("message", listen);
    return () => {
      window.removeEventListener("message", listen);
    };
  }, [url, outcome.payment.reference, router]);

  if (url === null || origin === null)
    return (
      <div className="flex flex-col gap-3" data-testid="panel-unavailable">
        <InlineAlert tone="warning">{t("unavailable")}</InlineAlert>
        <Button variant="secondary" onClick={onOther}>
          {t("other")}
        </Button>
      </div>
    );
  return (
    <div className="flex flex-col gap-3" data-testid="panel-frame">
      <iframe
        title={t("frameTitle")}
        src={url}
        className="h-[26rem] w-full rounded-md border border-border bg-surface"
        referrerPolicy="no-referrer"
        sandbox="allow-scripts allow-forms allow-same-origin"
        data-testid="test-frame"
      />
      <Button variant="ghost" size="sm" onClick={onOther}>
        {t("other")}
      </Button>
    </div>
  );
}
