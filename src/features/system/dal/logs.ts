import "server-only";
import { z } from "zod";
import { listEnvelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import { LOG_LEVELS, type LogLevel } from "../schemas";

const text = z.string().nullish();
const logWire = z.object({
  id: z.number(),
  created_date: z.string(),
  level: z.enum(LOG_LEVELS),
  message: z.string(),
  person: z.object({ id: z.string(), name: z.string(), email: z.string() }).nullish(),
  details: z
    .object({
      method: text,
      class: text,
      action: text,
      type: text,
      status: z.number().nullish(),
      ip_address: text,
      environment: text,
      platform: text,
      device: text,
      data: text,
    })
    .partial()
    .nullish(),
});

/** One line of the log as the screen shows it: in words, with the technical details apart. */
export interface LogRow {
  id: string;
  at: string;
  level: LogLevel;
  message: string;
  person: { name: string; email: string } | null;
  /** Label key (`system.logs.details.*`) and value; only the ones that have a value. */
  details: { key: string; value: string }[];
}

const DETAIL_KEYS = [
  ["method", "method"],
  ["class", "class"],
  ["action", "action"],
  ["type", "type"],
  ["status", "status"],
  ["ip_address", "ip"],
  ["environment", "environment"],
  ["platform", "platform"],
  ["device", "device"],
  ["data", "data"],
] as const;

/** `GET /logs` with the list conventions and the filters `from`, `to`, `level`, `q` and `person`. */
export async function listLogs(
  session: SessionData,
  query: Record<string, string | number>,
): Promise<Result<{ rows: LogRow[]; total: number }, ApiError>> {
  const result = await tenshi().request({
    path: "/logs",
    accessToken: session.at,
    query,
    schema: listEnvelope(logWire),
  });
  if (!result.ok) return result;
  const rows = result.value.data.map((row) => ({
    id: String(row.id),
    at: row.created_date,
    level: row.level,
    message: row.message,
    person:
      row.person === null || row.person === undefined
        ? null
        : { name: row.person.name, email: row.person.email },
    details: DETAIL_KEYS.flatMap(([wire, key]) => {
      const value = row.details?.[wire];
      return value === null || value === undefined || value === ""
        ? []
        : [{ key, value: String(value) }];
    }),
  }));
  return { ok: true, value: { rows, total: result.value.pagination?.total ?? rows.length } };
}
