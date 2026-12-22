"use client";

import { useFormatter, useTranslations } from "next-intl";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import {
  healthOf,
  hostOf,
  problemOf,
  TEST_EVENT,
  type CatalogEvent,
  type DeliveryView,
  type DestinationView,
} from "./rules";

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

/** What is wrong with an address the backend refused (`data.problem` of invalid_url): each one says what to do. */
const URL_PROBLEMS = [
  "scheme",
  "https_only",
  "credentials",
  "too_long",
  "not_found",
  "private",
] as const;
const urlProblemOf = (view: ErrorView): (typeof URL_PROBLEMS)[number] | null => {
  const problem = view.facts?.problem;
  return typeof problem === "string" && (URL_PROBLEMS as readonly string[]).includes(problem)
    ? (problem as (typeof URL_PROBLEMS)[number])
    : null;
};

/** How the webhooks are said: errors, states, results and moments, in the language of the person. */
export function useWebhookText(events: readonly CatalogEvent[] = []) {
  const t = useTranslations("webhooks");
  const format = useFormatter();
  const errors = useErrorText();

  const errorText = (view: ErrorView): string => {
    const problem = view.reason === "invalid_url" ? urlProblemOf(view) : null;
    if (problem !== null) return t(`errors.url.${problem}`);
    return isReason(view.reason) ? t(`errors.${view.reason}`) : errors.text(view);
  };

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
      : t(`state.${healthOf(destination)}`);

  /** The title of an event as the catalog writes it; a test is "Test"; an unknown one keeps its name. */
  const eventTitle = (name: string): string =>
    name === TEST_EVENT
      ? t("deliveries.testEvent")
      : (events.find((event) => event.name === name)?.title ?? name);

  /** Why a delivery to [url] did not arrive and what to do about it, in words. */
  const problem = (delivery: DeliveryView, url: string): { what: string; todo: string } => {
    const kind = problemOf(delivery);
    return {
      what: t(`problem.${kind}.what`, { host: hostOf(url) }),
      todo: t(`problem.${kind}.todo`),
    };
  };

  return { errorText, moment, state, eventTitle, problem };
}
