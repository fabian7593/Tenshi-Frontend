import "server-only";
import { z } from "zod";
import { languageHeader } from "@/lib/i18n/backend-language";
import { envelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";

const storageWire = z.object({
  provider: z.string(),
  used_bytes: z.number(),
  files: z.number(),
  in_progress: z.object({ count: z.number(), bytes: z.number() }),
  top_owners: z.array(
    z.object({
      id: z.string(),
      name: z.string().nullish(),
      used_bytes: z.number(),
      files: z.number(),
    }),
  ),
  limits: z.object({
    default_max_file_mb: z.number(),
    chunk_size_mb: z.number(),
    resumable_threshold_mb: z.number(),
    expiration_hours: z.number(),
    import_max_errors: z.number(),
    import_preview_rows: z.number(),
  }),
  plans: z.array(
    z.object({ code: z.string(), name: z.string(), max_file_mb: z.number().nullable() }),
  ),
});

export type StorageView = z.output<typeof storageWire>;

/** `GET /uploads/storage`: the space the files of the platform use and their limits (the super admin). */
export async function loadStorage(session: SessionData): Promise<Result<StorageView, ApiError>> {
  const result = await tenshi().request({
    path: "/uploads/storage",
    accessToken: session.at,
    headers: await languageHeader(),
    schema: envelope(storageWire),
  });
  return result.ok ? { ok: true, value: result.value.data } : result;
}
