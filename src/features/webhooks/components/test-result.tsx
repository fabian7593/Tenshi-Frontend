"use client";

import { CheckCircle2, XCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { InlineAlert } from "@/components/ui";
import { hostOf, type DestinationView, type WebhooksView } from "../rules";
import { useWebhookText } from "../use-webhook-text";
import { DeliveryDetails } from "./delivery-details";
import type { TestState } from "./use-test";

/**
 * What happened with a test, for somebody who never saw a webhook: whether it arrived, what the other tool answered,
 * what to do about it, and what would happen with a real notice. The numbers are folded.
 */
export function TestResult({
  state,
  destination,
  limits,
}: {
  state: TestState;
  destination: Pick<DestinationView, "url" | "active">;
  limits: WebhooksView["limits"];
}) {
  const t = useTranslations("webhooks.test");
  const text = useWebhookText();
  const host = hostOf(destination.url);
  if (state.phase === "idle") return null;
  if (state.phase === "sending")
    return (
      <p className="m-0 text-sm text-muted" role="status" data-testid="webhook-test-result">
        {t("sending", { host })}
      </p>
    );
  if (state.phase === "error" || state.phase === "waiting")
    return (
      <div data-testid="webhook-test-result">
        <InlineAlert tone={state.phase === "error" ? "danger" : "info"}>
          {state.phase === "error" ? text.errorText(state.view) : t("waiting")}
        </InlineAlert>
      </div>
    );
  const { delivery } = state;
  const arrived = delivery.status === "succeeded";
  const problem = arrived ? null : text.problem(delivery, destination.url);
  const Icon = arrived ? CheckCircle2 : XCircle;
  return (
    <div
      className="flex w-full flex-col gap-3 text-sm"
      role={arrived ? "status" : "alert"}
      data-testid="webhook-test-result"
    >
      <p
        className={`m-0 flex items-center gap-2 text-base font-semibold ${arrived ? "text-success" : "text-danger"}`}
      >
        <Icon className="size-5 shrink-0" aria-hidden="true" />
        {arrived ? t("okTitle") : t("failTitle")}
      </p>
      {problem === null ? (
        <p className="m-0 [overflow-wrap:anywhere]">
          {destination.active ? t("okBody", { host }) : t("okPaused", { host })}
        </p>
      ) : (
        <>
          <p className="m-0 [overflow-wrap:anywhere]">{problem.what}</p>
          <p className="m-0">
            <strong className="font-semibold">{t("todo")}:</strong> {problem.todo}
          </p>
          <p className="m-0 text-muted">
            {t("next", { attempts: limits.maxAttempts })}
            {limits.pauseAfter > 0 ? ` ${t("nextPause", { count: limits.pauseAfter })}` : null}
          </p>
        </>
      )}
      <DeliveryDetails delivery={delivery} />
    </div>
  );
}
