import "server-only";
import { loadSessionContext } from "@/features/auth/server";
import { can, hasModule } from "@/lib/session";
import { readSession } from "@/lib/session/server";
import { getMetrics } from "./dal/metrics";
import { backendQueryOf, parseMetricsQuery, toCsv } from "./rules";

/**
 * `GET /platform/metrics/csv`: the panel as a CSV file, made on the server from the same call the page makes (so the token
 * never reaches the browser). The person is checked here (`subscription.metrics_read`, module billing) and the backend judges
 * again: a company role gets 403 from it. Nothing is kept: the answer is `no-store`.
 */
const status = (code: number): Response => new Response(null, { status: code });

/** Put before the text so spreadsheet programs read the file as UTF-8. */
const BYTE_ORDER_MARK = String.fromCharCode(0xfeff);

export async function handleMetricsCsv(url: URL): Promise<Response> {
  const session = await readSession();
  if (session === null) return status(401);
  const context = await loadSessionContext(session);
  if (!context.ok) return status(503);
  if (!hasModule(context.value, "billing") || !can(context.value, "subscription.metrics_read"))
    return status(403);
  const query = parseMetricsQuery(Object.fromEntries(url.searchParams), new Date());
  const result = await getMetrics(session, backendQueryOf(query));
  if (!result.ok) {
    if (result.error.kind === "http") return status(result.error.status === 403 ? 403 : 502);
    return status(503);
  }
  return new Response(BYTE_ORDER_MARK + toCsv(result.value), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="metrics-${query.from}_${query.to}.csv"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
