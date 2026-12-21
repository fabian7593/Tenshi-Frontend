import type { TableSpec } from "@/lib/table";

/** The logs: always the newest first (the backend has no other order); `q` searches the message. */
export const LOGS_TABLE: TableSpec = {
  sorts: [],
  filters: ["level", "from", "to", "person"],
};

export const LOG_LEVELS = ["error", "warning", "info"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];
