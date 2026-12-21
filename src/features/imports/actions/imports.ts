"use server";

import { getLocale } from "next-intl/server";
import { z } from "zod";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { readSession } from "@/lib/session/server";
import {
  getImport,
  previewImport,
  startImport,
  type ImportProgress,
  type PreviewView,
} from "../dal/imports";
import { IMPORTER_NAME } from "../rules";

/** What an action answers: its value, or why not. */
export type Answer<T> = { ok: true; value: T } | { ok?: false; view: ErrorView };

const REFUSED = { view: { kind: "refused" } } as const;

const bodySchema = z
  .object({
    importer: z.string().regex(IMPORTER_NAME),
    upload_id: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
    columns: z.record(z.string().min(1).max(100), z.string().max(200)),
  })
  .strict();

/** The rows that would fail and why (nothing is saved). [body]: the importer, the upload and the matched columns. */
export async function previewImportAction(body: unknown): Promise<Answer<PreviewView>> {
  const parsed = bodySchema.safeParse(body);
  const session = await readSession();
  if (!parsed.success || session === null) return REFUSED;
  const result = await previewImport(session, parsed.data, await getLocale());
  return result.ok ? result : { view: errorViewOf(result.error) };
}

/** Starts the import in the background; it shows in My tasks too. */
export async function startImportAction(body: unknown): Promise<Answer<ImportProgress>> {
  const parsed = bodySchema.safeParse(body);
  const session = await readSession();
  if (!parsed.success || session === null) return REFUSED;
  const result = await startImport(session, parsed.data);
  return result.ok ? result : { view: errorViewOf(result.error) };
}

/** How far an import of the person is. */
export async function importProgressAction(id: unknown): Promise<Answer<ImportProgress>> {
  const session = await readSession();
  if (session === null || typeof id !== "number" || !Number.isSafeInteger(id) || id < 1)
    return REFUSED;
  const result = await getImport(session, id);
  return result.ok ? result : { view: errorViewOf(result.error) };
}
