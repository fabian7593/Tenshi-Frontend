import { z } from "zod";

/** `status` of the envelope of every Tenshi answer. */
export const apiStatusSchema = z.object({
  id: z.number(),
  message: z.string(),
  http_code: z.number(),
});

/** Wraps the schema of `data` in the envelope `{ status, data, info }` of Tenshi. */
export function envelope<T extends z.ZodType>(data: T) {
  return z.object({
    status: apiStatusSchema,
    data,
    info: z.string().nullish(),
  });
}

/** `pagination` of a list answer (Tenshi 2.1 list conventions). */
export const paginationSchema = z.object({
  total: z.number(),
  page: z.number(),
  size: z.number(),
  total_pages: z.number(),
});

/** Envelope of a list: `data` is the rows and `pagination` has the `total`. */
export function listEnvelope<T extends z.ZodType>(row: T) {
  return envelope(z.array(row)).extend({ pagination: paginationSchema.nullish() });
}

/** Reads `status.message` of an error body, when it has the shape of the envelope. */
export function messageOf(body: unknown): string | null {
  const parsed = z.object({ status: z.object({ message: z.string() }) }).safeParse(body);
  return parsed.success ? parsed.data.status.message : null;
}
