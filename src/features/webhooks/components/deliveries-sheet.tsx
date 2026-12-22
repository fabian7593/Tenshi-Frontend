"use client";

import { RotateCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { Badge, Button, InlineAlert, Sheet, Skeleton, toast } from "@/components/ui";
import { deliveriesAction, sendAgainAction } from "../actions/webhooks";
import {
  destinationName,
  maySendAgain,
  type CatalogEvent,
  type DeliveryView,
  type DestinationView,
} from "../rules";
import { useWebhookText } from "../use-webhook-text";
import { DeliveryDetails } from "./delivery-details";

const TONES = {
  succeeded: "success",
  pending: "neutral",
  retrying: "warning",
  failed: "danger",
  canceled: "neutral",
} as const;

function Problem({ what, todo }: { what: string; todo: string }) {
  return (
    <div className="flex flex-col gap-1 text-sm" data-testid="webhook-delivery-reason">
      <p className="m-0 [overflow-wrap:anywhere]">{what}</p>
      <p className="m-0 text-muted">{todo}</p>
    </div>
  );
}

/**
 * The deliveries of a destination, the newest first: when, which event, the result in words and "Send again". What
 * was sent and answered stays folded under "Technical details".
 */
export function DeliveriesSheet({
  destination,
  events,
  platform,
  onClose,
}: {
  destination: DestinationView;
  events: readonly CatalogEvent[];
  platform: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("webhooks.deliveries");
  const results = useTranslations("webhooks.result");
  const text = useWebhookText(events);
  const [rows, setRows] = useState<DeliveryView[] | null | "error">(null);
  const [pending, start] = useTransition();

  const id = destination.id;
  const load = () =>
    deliveriesAction(platform, id).then(
      (answer) => {
        setRows(answer.ok === true ? answer.value : "error");
      },
      () => {
        setRows("error");
      },
    );
  useEffect(() => {
    // Loaded when it opens; "Send again" loads it again
    void deliveriesAction(platform, id).then(
      (answer) => {
        setRows(answer.ok === true ? answer.value : "error");
      },
      () => {
        setRows("error");
      },
    );
  }, [platform, id]);

  const again = (delivery: DeliveryView) => {
    start(async () => {
      const answer = await sendAgainAction(platform, delivery.id);
      if (answer.ok === true) {
        toast({ tone: "success", title: t("queued") });
        await load();
      } else toast({ tone: "danger", title: text.errorText(answer.view) });
    });
  };

  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t("title", { name: destinationName(destination) })}
      description={t("description")}
    >
      <div className="flex flex-col gap-3" data-testid="webhook-deliveries">
        {destination.active ? null : <InlineAlert tone="info">{t("pausedHint")}</InlineAlert>}
        {rows === null ? (
          <Skeleton className="h-24 w-full" />
        ) : rows === "error" ? (
          <InlineAlert tone="danger">{t("loadError")}</InlineAlert>
        ) : rows.length === 0 ? (
          <p className="m-0 text-sm text-muted">{t("empty")}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {rows.map((delivery) => (
              <li
                key={delivery.id}
                className="flex flex-col gap-2 rounded-md border border-border p-3"
                data-testid={`webhook-delivery-${delivery.id}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold [overflow-wrap:anywhere]">
                    {text.eventTitle(delivery.event)}
                  </span>
                  <Badge tone={TONES[delivery.status]}>{results(delivery.status)}</Badge>
                </div>
                <p className="m-0 text-[13px] text-muted">
                  {text.moment(delivery.createdAt)}
                  {" · "}
                  {t("attempts", { count: delivery.attempts })}
                </p>
                {delivery.status === "failed" ||
                delivery.status === "canceled" ||
                (delivery.status === "retrying" && delivery.reason !== null) ? (
                  <Problem {...text.problem(delivery, destination.url)} />
                ) : null}
                {maySendAgain(delivery, destination) ? (
                  <Button
                    size="sm"
                    className="self-start"
                    disabled={pending}
                    onClick={() => {
                      again(delivery);
                    }}
                    aria-label={t("againLabel", {
                      event: text.eventTitle(delivery.event),
                      date: text.moment(delivery.createdAt),
                    })}
                  >
                    <RotateCw aria-hidden />
                    {t("again")}
                  </Button>
                ) : null}
                <DeliveryDetails delivery={delivery} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}
