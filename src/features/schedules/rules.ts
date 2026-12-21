/**
 * Step 6b, what runs by itself (backend 3.1.26): a task of the AI or a dashboard, every day, some days of the week or a
 * day of the month, at an hour on the clock of a place. Pure; the backend checks everything again and decides.
 */

import type { BoardPeriod } from "@/features/reports";

export const FREQUENCIES = ["daily", "weekly", "monthly"] as const;
export type Frequency = (typeof FREQUENCIES)[number];

/** What this web knows how to write. Another kind of the app is listed, run, turned off and deleted, never changed here. */
export const KINDS = ["task", "dashboard"] as const;
export type Kind = (typeof KINDS)[number];

export const RUN_STATUSES = ["queued", "running", "done", "waiting", "failed", "skipped"] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

/** Why one time did not end well; one the web does not know is said as `failed`. */
export const RUN_REASONS = [
  "cap",
  "no_credits",
  "rules",
  "no_sources",
  "not_available",
  "values",
  "no_access",
  "open",
  "late",
  "failed",
] as const;
export type RunReason = (typeof RUN_REASONS)[number];

export const FILES = ["xlsx", "pdf", "pptx"] as const;
export type FileFormat = (typeof FILES)[number];

/** One time of a schedule. */
export interface RunView {
  id: string;
  status: RunStatus;
  reason: RunReason | null;
  /** The page of this web with the result. */
  link: string | null;
  credits: number;
  byHand: boolean;
  at: string;
}

export interface When {
  frequency: Frequency;
  /** weekly: 1 (Monday) to 7 (Sunday); monthly: one day of the month. */
  days: readonly number[];
  /** "18:00", on the clock of `timeZone`. */
  time: string;
  timeZone: string;
}

/** What a schedule opens: the blanks and the level of a task, or the period and the file of a dashboard. */
export interface TargetOptions {
  values: Readonly<Record<string, string>>;
  tier: string | null;
  period: string | null;
  from: string | null;
  to: string | null;
  file: FileFormat | null;
}

export interface ScheduleView extends When {
  id: string;
  kind: string;
  targetId: string;
  title: string;
  options: TargetOptions;
  maxCredits: number | null;
  email: boolean;
  active: boolean;
  /** Why the app turned it off by itself. */
  offReason: "failures" | "no_access" | null;
  nextRunAt: string | null;
  last: RunView | null;
}

/** `GET /schedules`. */
export interface SchedulesView {
  schedules: readonly ScheduleView[];
  kinds: readonly { kind: string; spends: boolean; files: readonly FileFormat[] }[];
  limits: { mine: number; defaultCredits: number; maxCredits: number };
}

/** The target of what the person writes in the window itself: it is kept as one of their tasks when it is saved. */
export const WRITE = "write";

/** What was written in the window: what to do and what it may use (null: what the company lets). */
export interface Written {
  text: string;
  uses: Partial<Record<"sources" | "general" | "web" | "app", boolean>> | null;
}

/** What the form holds while it is written. */
export interface ScheduleDraft {
  /** "task:write-email", "dashboard:7", WRITE, or "" before choosing. */
  target: string;
  /** With WRITE: what to do, in the words of the person. */
  written: string;
  values: Readonly<Record<string, string>>;
  tier: string | null;
  /** null: as each chart says. */
  period: BoardPeriod | null;
  file: FileFormat | null;
  frequency: Frequency;
  weekDays: readonly number[];
  monthDay: number;
  time: string;
  timeZone: string;
  /** null: the one of the app. */
  credits: number | null;
  email: boolean;
}

/** The body of `POST /schedules` and `PUT /schedules/:id`. */
export interface ScheduleBody {
  kind: Kind;
  target_id: string;
  options: Record<string, unknown>;
  frequency: Frequency;
  days: number[];
  time: string;
  time_zone: string;
  max_credits: number | null;
  email: boolean;
}

export const SCHEDULE_ID = /^[1-9]\d{0,9}$/;
const TARGET = /^(task|dashboard):([a-z0-9][a-z0-9-]{0,119})$/;
const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
/** Monday to Friday. */
const WORK_DAYS = "1,2,3,4,5";
export const WEEK = [1, 2, 3, 4, 5, 6, 7] as const;

export function targetOf(target: string): { kind: Kind; id: string } | null {
  const [, kind, id] = TARGET.exec(target) ?? [];
  const known = KINDS.find((name) => name === kind);
  return known === undefined || id === undefined ? null : { kind: known, id };
}

export const isRunning = (run: RunView | null): boolean =>
  run !== null && (run.status === "queued" || run.status === "running");

/** A new one: every day at eight, on the clock of who writes it. */
export const blankDraft = (
  timeZone: string,
  credits: number,
  target = "",
  period: BoardPeriod | null = null,
): ScheduleDraft => ({
  target,
  written: "",
  values: {},
  tier: null,
  period,
  file: null,
  frequency: "daily",
  weekDays: [1],
  monthDay: 1,
  time: "08:00",
  timeZone,
  credits: credits > 0 ? credits : null,
  email: true,
});

export const draftOf = (schedule: ScheduleView, period: BoardPeriod | null): ScheduleDraft => ({
  target: `${schedule.kind}:${schedule.targetId}`,
  written: "",
  values: schedule.options.values,
  tier: schedule.options.tier,
  period,
  file: schedule.options.file,
  frequency: schedule.frequency,
  weekDays: schedule.frequency === "weekly" ? schedule.days : [1],
  monthDay: schedule.frequency === "monthly" ? (schedule.days[0] ?? 1) : 1,
  time: schedule.time,
  timeZone: schedule.timeZone,
  credits: schedule.maxCredits,
  email: schedule.email,
});

/** The address that opens the window with something already chosen: the button of a task and the one of a dashboard. */
export const scheduleHref = (kind: Kind, id: string, search = ""): string =>
  `/schedules?new=${kind}:${encodeURIComponent(id)}${search === "" ? "" : `&${search.replace(/^\?/, "")}`}`;

export type DraftProblem = "target" | "written" | "blanks" | "days" | "time" | "credits" | "period";

/** The days that are sent: none for every day, the chosen ones of the week, or the day of the month. */
const daysOf = (draft: ScheduleDraft): number[] =>
  draft.frequency === "daily"
    ? []
    : draft.frequency === "weekly"
      ? [...draft.weekDays].sort((a, b) => a - b)
      : [draft.monthDay];

/** When it would run as it is written now, to say it in words; null while a day or the hour is missing. */
export function whenOf(draft: ScheduleDraft): When | null {
  const days = daysOf(draft);
  if (!TIME.test(draft.time) || (draft.frequency === "weekly" && days.length === 0)) return null;
  return { frequency: draft.frequency, days, time: draft.time, timeZone: draft.timeZone };
}

/** The longest title a task takes from its own text. */
const TITLE_MAX = 60;

/** The title of what was written: its first line, cut at a word. */
export function titleFrom(text: string): string {
  const line = Array.from((text.trim().split("\n")[0] ?? "").trim().replace(/\s+/g, " "));
  if (line.length <= TITLE_MAX) return line.join("");
  const cut = line.slice(0, TITLE_MAX - 1).join("");
  const space = cut.lastIndexOf(" ");
  return `${(space > TITLE_MAX / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** What is sent, or what is missing. The blanks of a task are read by the rules of the tasks, before this. */
export function readDraft(
  draft: ScheduleDraft,
  max: number,
): { ok: true; body: ScheduleBody } | { ok: false; problems: DraftProblem[] } {
  const writing = draft.target === WRITE;
  const target = writing ? { kind: "task" as const, id: WRITE } : targetOf(draft.target);
  const custom = draft.period?.period === "custom" ? draft.period : null;
  const problems: DraftProblem[] = [];
  if (target === null) problems.push("target");
  if (writing && draft.written.trim() === "") problems.push("written");
  if (draft.frequency === "weekly" && draft.weekDays.length === 0) problems.push("days");
  if (!TIME.test(draft.time)) problems.push("time");
  if (
    target?.kind === "task" &&
    draft.credits !== null &&
    (!Number.isInteger(draft.credits) || draft.credits < 1 || draft.credits > max)
  )
    problems.push("credits");
  if (
    target?.kind === "dashboard" &&
    custom !== null &&
    ((custom.from === null && custom.to === null) ||
      (custom.from !== null && custom.to !== null && custom.from > custom.to))
  )
    problems.push("period");
  if (problems.length > 0 || target === null) return { ok: false, problems };
  return {
    ok: true,
    body: {
      kind: target.kind,
      target_id: target.id,
      options:
        target.kind === "task"
          ? {
              values: writing ? {} : draft.values,
              ...(draft.tier === null ? {} : { tier: draft.tier }),
            }
          : {
              ...(draft.period === null
                ? {}
                : {
                    period: draft.period.period,
                    ...(custom?.from == null ? {} : { from: custom.from }),
                    ...(custom?.to == null ? {} : { to: custom.to }),
                  }),
              ...(draft.file === null ? {} : { file: draft.file }),
            },
      frequency: draft.frequency,
      days: daysOf(draft),
      time: draft.time,
      time_zone: draft.timeZone,
      max_credits: target.kind === "task" ? draft.credits : null,
      email: draft.email,
    },
  };
}

/** How the days are said: every day, Monday to Friday, some days or a day of the month (the last one for 29 to 31). */
export function daysShape({
  frequency,
  days,
}: Pick<When, "frequency" | "days">): "daily" | "workdays" | "weekly" | "monthly" | "monthEnd" {
  if (frequency === "daily" || (frequency === "weekly" && days.length === 7)) return "daily";
  if (frequency === "monthly") return (days[0] ?? 1) > 28 ? "monthEnd" : "monthly";
  return [...days].sort((a, b) => a - b).join(",") === WORK_DAYS ? "workdays" : "weekly";
}

/** A page of this same web, or null: a link of the backend never takes the person to another site. */
export const pageLink = (link: string | null | undefined): string | null =>
  link != null && /^\/(?!\/)[^\s\\]*$/.test(link) ? link : null;

/**
 * "Costa Rica (GMT-6)": the city of a time zone and its hour against GMT today, as a person reads it; never its
 * identifier ("America/Costa_Rica").
 */
export const zoneName = (zone: string): string => {
  const city = (zone.split("/").pop() ?? zone).replaceAll("_", " ");
  try {
    const offset = new Intl.DateTimeFormat("en", { timeZone: zone, timeZoneName: "shortOffset" })
      .formatToParts(new Date())
      .find((part) => part.type === "timeZoneName")?.value;
    return offset === undefined || zone === "UTC" ? city : `${city} (${offset})`;
  } catch {
    return city;
  }
};
