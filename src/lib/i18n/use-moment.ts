"use client";

import { useFormatter } from "next-intl";
import { useBrowserZone } from "./browser-zone";

/**
 * Writes when something happened, on the clock of the person: "21 Dec 2026, 1:08 PM" is their 1:08 PM, and the evening is
 * still today. The dates of the billing (a period, a payment) keep the zone of the app: `useFormatter`.
 */
export function useMoment(): (
  at: Date | string,
  options: { dateStyle?: "medium" | "long"; timeStyle?: "short" | "medium" },
) => string {
  const format = useFormatter();
  const zone = useBrowserZone();
  return (at, options) =>
    format.dateTime(new Date(at), {
      ...options,
      ...(zone === undefined ? {} : { timeZone: zone }),
    });
}
