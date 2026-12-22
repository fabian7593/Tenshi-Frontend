import "server-only";
import { z } from "zod";
import { envelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";

/*
  The imports of a CSV file in four steps (spec 130, d6): the importer says its fields, the preview says which rows
  would fail and why before anything is saved, the import runs in the background, and the rows with errors come back
  as a file. The texts of the importer come in the language of the person (Accept-Language).
*/

const importerWire = z.object({
  name: z.string(),
  label: z.string(),
  delimiter: z.string().nullish(),
  columns: z.array(
    z.object({
      field: z.string(),
      header: z.string(),
      aliases: z.array(z.string()),
      label: z.string(),
      hint: z.string().nullable(),
      required: z.boolean(),
    }),
  ),
});

const previewWire = z.object({
  headers: z.array(z.string()),
  columns: z.array(
    z.object({
      field: z.string(),
      label: z.string(),
      required: z.boolean(),
      header: z.string().nullable(),
    }),
  ),
  missing: z.array(z.string()),
  rows_checked: z.number(),
  complete: z.boolean(),
  good_rows: z.number(),
  failed_rows: z.number(),
  problems: z.array(z.object({ line: z.number(), errors: z.array(z.string()) })),
});

const importWire = z.object({
  id: z.number(),
  status: z.string(),
  processed_rows: z.number().nullish(),
  imported_rows: z.number().nullish(),
  failed_rows: z.number().nullish(),
  error: z.string().nullish(),
});

export type ImporterView = z.output<typeof importerWire>;
export type PreviewView = z.output<typeof previewWire>;
export interface ImportProgress {
  id: number;
  status: "pending" | "running" | "completed" | "failed";
  rows: number;
  added: number;
  failed: number;
  /** Why the whole import failed (in words of the backend), or null. */
  error: string | null;
}

const progressOf = (row: z.output<typeof importWire>): ImportProgress => ({
  id: row.id,
  status:
    (["pending", "running", "completed", "failed"] as const).find(
      (value) => value === row.status,
    ) ?? "pending",
  rows: row.processed_rows ?? 0,
  added: row.imported_rows ?? 0,
  failed: row.failed_rows ?? 0,
  error: row.error ?? null,
});

const language = (locale: string) => ({ "accept-language": locale });

/** `GET /imports/importers/{name}`: what it fills and its columns; a 404 when this app has no such importer. */
export async function getImporter(
  session: SessionData,
  name: string,
  locale: string,
): Promise<Result<ImporterView, ApiError>> {
  const result = await tenshi().request({
    path: `/imports/importers/${encodeURIComponent(name)}`,
    accessToken: session.at,
    headers: language(locale),
    schema: envelope(importerWire),
  });
  return result.ok ? { ok: true, value: result.value.data } : result;
}

export interface ImportBody {
  importer: string;
  upload_id: string;
  columns: Record<string, string>;
}

/** `POST /imports/preview`: the rows that would fail and why, before anything is saved. */
export async function previewImport(
  session: SessionData,
  body: ImportBody,
  locale: string,
): Promise<Result<PreviewView, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/imports/preview",
    accessToken: session.at,
    headers: language(locale),
    body,
    schema: envelope(previewWire),
  });
  return result.ok ? { ok: true, value: result.value.data } : result;
}

/** `POST /imports`: the import starts in the background (a task of the person). */
export async function startImport(
  session: SessionData,
  body: ImportBody,
): Promise<Result<ImportProgress, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/imports",
    accessToken: session.at,
    body,
    schema: envelope(importWire),
  });
  return result.ok ? { ok: true, value: progressOf(result.value.data) } : result;
}

/** `GET /imports/{id}`: how far it is, and the counts. */
export async function getImport(
  session: SessionData,
  id: number,
): Promise<Result<ImportProgress, ApiError>> {
  const result = await tenshi().request({
    path: `/imports/${String(id)}`,
    accessToken: session.at,
    schema: envelope(importWire),
  });
  return result.ok ? { ok: true, value: progressOf(result.value.data) } : result;
}

/** `GET /imports/{id}/errors.csv`: the rows with errors as they were in the file, with what is wrong. */
export async function getImportErrors(
  session: SessionData,
  id: number,
): Promise<
  Result<{ bytes: Uint8Array; contentType: string; disposition: string | null }, ApiError>
> {
  const result = await tenshi().request({
    path: `/imports/${String(id)}/errors.csv`,
    accessToken: session.at,
    binary: true,
  });
  return result.ok
    ? {
        ok: true,
        value: result.value as {
          bytes: Uint8Array;
          contentType: string;
          disposition: string | null;
        },
      }
    : result;
}
