"use client";

import { useTranslations } from "next-intl";
import { InlineAlert } from "@/components/ui";
import { useWebhookText } from "../use-webhook-text";
import type { TestState } from "./use-test";

/** What happened with a test, in words: it arrived, it did not and why, or it is still on its way. */
export function TestResult({ state }: { state: TestState }) {
  const t = useTranslations("webhooks.test");
  const text = useWebhookText();
  if (state.phase === "idle") return null;
  if (state.phase === "sending")
    return (
      <p className="m-0 text-sm text-muted" role="status" data-testid="webhook-test-result">
        {t("sending")}
      </p>
    );
  if (state.phase === "error")
    return (
      <div data-testid="webhook-test-result">
        <InlineAlert tone="danger">{text.errorText(state.view)}</InlineAlert>
      </div>
    );
  if (state.phase === "waiting")
    return (
      <div data-testid="webhook-test-result">
        <InlineAlert tone="info">{t("waiting")}</InlineAlert>
      </div>
    );
  const arrived = state.delivery.status === "succeeded";
  return (
    <div data-testid="webhook-test-result">
      <InlineAlert tone={arrived ? "success" : "danger"}>
        {arrived ? t("arrived") : t("notArrived", { reason: text.reasonText(state.delivery) })}
      </InlineAlert>
    </div>
  );
}
