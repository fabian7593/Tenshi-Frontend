"use client";

import { useTranslations } from "next-intl";
import type { DeliveryView } from "../rules";

/** What was sent and what the other tool answered, folded: only for who needs to look into it. */
export function DeliveryDetails({ delivery }: { delivery: DeliveryView }) {
  const t = useTranslations("webhooks.deliveries");
  return (
    <details className="text-[13px]">
      <summary className="cursor-pointer font-medium text-muted">{t("technical")}</summary>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        <dt className="text-muted">{t("code")}</dt>
        <dd className="m-0">{delivery.responseCode ?? "—"}</dd>
        <dt className="text-muted">{t("duration")}</dt>
        <dd className="m-0">
          {delivery.durationMs === null ? "—" : t("durationValue", { ms: delivery.durationMs })}
        </dd>
        <dt className="text-muted">{t("eventId")}</dt>
        <dd className="m-0 font-mono [overflow-wrap:anywhere]">{delivery.eventId}</dd>
      </dl>
      {/* The answer first: it is what the person who keeps the other tool asks for */}
      {delivery.responseBody === null || delivery.responseBody === "" ? null : (
        <>
          <p className="mb-1 mt-2 text-muted">{t("answer")}</p>
          <pre className="m-0 max-h-32 overflow-auto rounded-sm bg-surface-2 p-2 font-mono text-xs [overflow-wrap:anywhere] whitespace-pre-wrap">
            {delivery.responseBody}
          </pre>
        </>
      )}
      <p className="mb-1 mt-2 text-muted">{t("sent")}</p>
      <pre className="m-0 max-h-48 overflow-auto rounded-sm bg-surface-2 p-2 font-mono text-xs">
        {delivery.payload}
      </pre>
    </details>
  );
}
