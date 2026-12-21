import "server-only";
import { readSession } from "@/lib/session/server";
import { getImportErrors } from "./dal/imports";

const status = (code: number): Response => new Response(null, { status: code });

const safeName = (disposition: string | null): string => {
  const name = /filename="([^"\\/:*?<>|]{1,150})"/.exec(disposition ?? "")?.[1];
  return name ?? "import-errors.csv";
};

/**
 * `GET /imports/{id}/errors`: the rows with errors of an import of the person, as the CSV file the backend makes (the
 * rows as they were, with a last column that says what is wrong). The backend only answers the person's own imports.
 */
export async function handleImportErrors(rawId: string): Promise<Response> {
  const session = await readSession();
  if (session === null) return status(401);
  const id = Number(rawId);
  if (!/^[1-9]\d{0,14}$/.test(rawId) || !Number.isSafeInteger(id)) return status(404);
  const result = await getImportErrors(session, id);
  if (!result.ok) {
    // Not the person's import, or not there: the same answer, so nobody learns which imports exist
    if (result.error.kind === "http")
      return status([403, 404].includes(result.error.status) ? 404 : 502);
    return status(503);
  }
  return new Response(new Uint8Array(result.value.bytes), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${safeName(result.value.disposition)}"`,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
