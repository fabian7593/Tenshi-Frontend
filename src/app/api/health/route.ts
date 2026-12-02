export const dynamic = "force-dynamic";

/** Liveness for the container health check. It answers nothing about the backend or the configuration. */
export function GET() {
  return Response.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
}
