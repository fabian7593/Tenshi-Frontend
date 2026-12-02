import "server-only";
import { readSession } from "@/lib/session/server";
import { exportData } from "./dal/privacy";

/**
 * `GET /account/privacy/export`: the data the backend keeps about the user, as a JSON download. It goes through the
 * web so the token never reaches the browser; the answer is never cached.
 */
export async function handleExport(): Promise<Response> {
  const session = await readSession();
  if (session === null) return new Response(null, { status: 401 });
  const result = await exportData(session);
  if (!result.ok) return new Response(null, { status: result.error.kind === "http" ? 502 : 503 });
  const day = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(result.value, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="personal-data-${day}.json"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
