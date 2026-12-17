"use client";

import { useFormatter, useTranslations } from "next-intl";
import type { ErrorView } from "@/lib/api-error";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { daysShape, zoneName, type When } from "./rules";

/** Monday 1 January 2024, in UTC: the day 1 of a schedule. */
const MONDAY = Date.UTC(2024, 0, 1);
const DAY_MS = 86_400_000;

/** How a schedule is said: its days, its hour and its dates, always on the clock of the place it was written for. */
export function useScheduleText() {
  const t = useTranslations("schedules.when");
  const format = useFormatter();
  const dayName = (day: number, width: "long" | "short" = "long") =>
    format.dateTime(new Date(MONDAY + (day - 1) * DAY_MS), { weekday: width, timeZone: "UTC" });
  const days = (when: Pick<When, "frequency" | "days">) => {
    const shape = daysShape(when);
    if (shape === "weekly")
      return t("weekly", {
        days: format.list([...when.days].sort((a, b) => a - b).map((day) => dayName(day))),
      });
    return t(shape, { day: when.days[0] ?? 1 });
  };
  const hour = (time: string) =>
    format.dateTime(new Date(`2024-01-01T${time}:00Z`), { timeStyle: "short", timeZone: "UTC" });
  return {
    dayName,
    /** "Every Monday and Friday · 6:00 PM". */
    when: (when: When) => `${days(when)} · ${hour(when.time)}`,
    zone: (zone: string) => t("zone", { zone: zoneName(zone) }),
    moment: (iso: string, timeZone: string) =>
      format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short", timeZone }),
  };
}

/** What went wrong, in the words of the schedules when they have them. */
export function useScheduleError(): (view: ErrorView) => string {
  const t = useTranslations("schedules.errors");
  const errors = useErrorText();
  return (view) => {
    if (view.reason === "too_many_schedules")
      return t("tooMany", { max: Number(view.facts?.max ?? 0) });
    if (view.reason === "too_many_tasks")
      return t("tooManyTasks", { max: Number(view.facts?.max ?? 0) });
    if (view.reason === "schedule_open") return t("open");
    if (view.kind === "notFound") return t("gone");
    return errors.text(view);
  };
}
