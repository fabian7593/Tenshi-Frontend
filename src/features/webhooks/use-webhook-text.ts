"use client";

import { useFormatter, useTranslations } from "next-intl";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { TEST_EVENT, type CatalogEvent, type DeliveryView, type DestinationView } from "./rules";

/** The refusals of the webhooks that the screen says in its own words (`data.reason` of the backend). */
const REASONS = [
  "not_in_plan",
  "paused",
  "limit_reached",
  "invalid_url",
  "invalid_events",
] as const;
const isReason = (reason: string | undefined): reason is (typeof REASONS)[number] =>
  (REASONS as readonly string[]).includes(reason ?? "");

/** How the webhooks are said: errors, states, results and moments, in the language of the person. */
export function useWebhookText(events: readonly CatalogEvent[] = []) {
  const t = useTranslations("webhooks");
  const format = useFormatter();
  const errors = useErrorText();

  const errorText = (view: ErrorView): string =>
    isReason(view.reason) ? t(`errors.${view.reason}`) : errors.text(view);

  const moment = (iso: string): string => {
    const date = new Date(iso);
    return Number.isNaN(date.getTime())
      ? ""
      : format.dateTime(date, { dateStyle: "medium", timeStyle: "short" });
  };

  /** The state of a destination, with the date it began to fail. */
  const state = (destination: DestinationView): string =>
    destination.state === "failing"
      ? t("state.failing", { date: moment(destination.failingSince ?? destination.createdAt) })
      : t(`state.${destination.state}`);

  /** The title of an event as the catalog writes it; a test is "Test"; an unknown one keeps its name. */
  const eventTitle = (name: string): string =>
    name === TEST_EVENT
      ? t("deliveries.testEvent")
      : (events.find((event) => event.name === name)?.title ?? name);

  /** Why a delivery did not arrive, in words. */
  const reasonText = (delivery: DeliveryView): string =>
    t(`reason.${delivery.reason ?? "unknown"}`);

  /** The result of a delivery, in words. */
  const result = (delivery: DeliveryView): string =>
    delivery.status === "failed" || delivery.status === "canceled"
      ? `${t(`result.${delivery.status}`)}: ${reasonText(delivery)}`
      : t(`result.${delivery.status}`);

  return { errorText, moment, state, eventTitle, reasonText, result };
}
