import { endOfDayIn, startOfDayIn } from "@/lib/i18n/day";
import type { TableSpec } from "@/lib/table";

/** The logs: always the newest first (the backend has no other order); `q` searches the message. */
export const LOGS_TABLE: TableSpec = {
  sorts: [],
  filters: ["level", "from", "to", "person", "routine"],
};

/** The days of the filters as the moments they begin and end in the time zone of the app, for the backend. */
export function logsQuery(
  query: Record<string, string | number>,
  zone: string,
): Record<string, string | number> {
  const { from, to, ...rest } = query;
  const start = typeof from === "string" ? startOfDayIn(from.slice(0, 10), zone) : null;
  const end = typeof to === "string" ? endOfDayIn(to.slice(0, 10), zone) : null;
  return {
    ...rest,
    ...(start === null ? {} : { from: start }),
    ...(end === null ? {} : { to: end }),
  };
}

export const LOG_LEVELS = ["error", "warning", "info"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];
