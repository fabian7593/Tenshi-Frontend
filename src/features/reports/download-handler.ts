import "server-only";
import { z } from "zod";
import { errorViewOf } from "@/lib/api-error";
import { readSession } from "@/lib/session/server";
import { loadSessionContext } from "@/features/auth/server";
import { guardSameSite } from "@/features/site/server";
import { mayUseReports } from "./access";
import { exportReport } from "./dal/reports";
import { periodSchema, widgetSchema } from "./query-schema";
import { EXPORT_FORMATS } from "./rules";

/**
 * `POST /reports/download`: a dashboard or a chart as a file (Excel, PDF, PowerPoint, CSV). The backend runs the queries
 * again with the permissions of this person and draws the file; the token never reaches the browser and nothing is kept.
 */
const BODY_MAX = 256 * 1024;

const bodySchema = z
  .object({
    format: z.enum(EXPORT_FORMATS),
    title: z.string().trim().min(1).max(120),
    items: z
      .array(widgetSchema.omit({ size: true }))
      .min(1)
      .max(100),
    period: periodSchema,
  })
  .strict();

const status = (code: number): Response => new Response(null, { status: code });

export async function handleReportDownload(request: Request): Promise<Response> {
  const refused = await guardSameSite(request);
  if (refused !== null) return refused;
  const session = await readSession();
  if (session === null) return status(401);
  const context = await loadSessionContext(session);
  if (!context.ok) return status(503);
  if (!mayUseReports(context.value)) return status(403);
  const text = await request.text();
  if (text.length > BODY_MAX) return status(413);
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return status(400);
  }
  const body = bodySchema.safeParse(raw);
  if (!body.success) return status(400);
  const file = await exportReport(session, body.data);
  if (!file.ok) {
    const code = file.error.kind === "http" ? file.error.status : 503;
    return Response.json({ view: errorViewOf(file.error) }, { status: code });
  }
  return new Response(new Uint8Array(file.value.bytes), {
    headers: {
      "content-type": file.value.contentType,
      "content-disposition":
        file.value.disposition ?? `attachment; filename="report.${body.data.format}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
